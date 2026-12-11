"""RFP section 13 "Required demonstration", run end to end on a demo data set.

The RFP asks a bidder to show: Vietnamese negation, mixed aspect sentiment, a forwarded complaint,
several cases from one customer, unknown dates, a missing channel, conflicting feedback, a priority
allegation, a restricted source and a deleted item; and that sentiment does not become NPS, a repeated
message does not become a new customer and an unsupported root cause remains a hypothesis.

``run_required_demo(store)`` loads data/demo/*.csv into ``store`` in the order a live demo would use
(survey last, so the missing channel is visible first) and checks every scenario against the real
store and API payloads. scripts/demo_rfp_required.py prints the result; tests run the same checks.
The demo records are constructed examples, not SongNhat data.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from .counting import count_units
from .web.adapters import build_overview_payload

DEMO_DIR = Path(__file__).resolve().parents[2] / "data" / "demo"
DEMO_FILES = (
    ("rfp_service_case_feedback.csv", "service_case_feedback"),
    ("rfp_curated_correspondence.csv", "curated_correspondence"),
    ("rfp_survey_response.csv", "survey_response"),
)


@dataclass
class DemoCheck:
    number: int
    title: str
    rfp: str
    where: str
    passed: bool = False
    detail: str = ""
    facts: dict = field(default_factory=dict)


SENTIMENT_VI = {"positive": "tích cực", "negative": "tiêu cực", "mixed": "hỗn hợp", "neutral": "trung tính"}


def _vi(label):
    return SENTIMENT_VI.get(label, label or "không có")


def _ingest(store, filename, schema):
    text = (DEMO_DIR / filename).read_text(encoding="utf-8-sig")
    return store.ingest_csv_text(text, schema, source_name=filename, actor="demo")


def _items_by_record(store, role="admin"):
    return {i["record_id"]: i for i in store.list_items(status="accepted", role=role)}


def run_required_demo(store) -> list[DemoCheck]:
    checks: list[DemoCheck] = []

    def add(number, title, rfp, where, passed, detail, **facts):
        checks.append(DemoCheck(number, title, rfp, where, bool(passed), detail, facts))

    # Two of the three sources first: the survey channel is still missing.
    _ingest(store, *DEMO_FILES[0])
    _ingest(store, *DEMO_FILES[1])
    before = build_overview_payload(store, "admin")
    missing_before = before.get("missing_sources") or []
    nps_before = (before.get("survey_nps") or {}).get("available")

    items = _items_by_record(store)

    # 1 Vietnamese negation
    s01 = items["DEMO-S01"]["aspect_sentiments"]
    add(1, "Phủ định tiếng Việt", "ANL 03", "Phản hồi khách hàng → DEMO-S01",
        s01.get("delivery_communication") == "neutral",
        f"\"Giao hàng không hề trễ\" → giao hàng: {_vi(s01.get('delivery_communication'))} (không bị tính là tiêu cực)",
        aspects=s01)

    # 2 Mixed aspect sentiment (Annex B example A)
    s02 = items["DEMO-S02"]["aspect_sentiments"]
    add(2, "Cảm xúc khác nhau theo từng khía cạnh", "ANL 03, Annex B ví dụ A", "Phản hồi khách hàng → DEMO-S02",
        s02.get("quotation_clarity") == "positive" and s02.get("response_time") == "negative",
        f"báo giá: {_vi(s02.get('quotation_clarity'))}, thời gian phản hồi: {_vi(s02.get('response_time'))} (không gộp thành một điểm)",
        aspects=s02)

    # 3 Forwarded complaint (Annex B example B)
    suggestions = store.suggest_duplicate_groups(role="admin")
    fwd = [g for g in suggestions if set(g["member_record_ids"]) == {"DEMO-M01", "DEMO-M02"}]
    later_separate = not any("DEMO-M03" in g["member_record_ids"] for g in suggestions)
    add(3, "Phản hồi bị chuyển tiếp", "DAT 05, Annex B ví dụ B", "Quản trị và kiểm toán → gợi ý gom nhóm",
        bool(fwd) and fwd[0]["suggested_type"] == "forwarded_duplicate" and later_separate,
        "DEMO-M02 (Fwd) chỉ được GỢI Ý gom với DEMO-M01, chờ người duyệt; sự cố sau DEMO-M03 vẫn là vụ việc riêng",
        suggestion=fwd[0] if fwd else None)

    # 4 Several cases from one customer
    kh103 = [i for i in items.values() if i["customer_key"] == "KH-103"]
    u103 = count_units(kh103)
    add(4, "Nhiều vụ việc từ một khách hàng", "DAT 04, DAT 06", "Phản hồi khách hàng → lọc KH-103",
        u103["cases"] == 2 and u103["known_customers"] == 1,
        f"KH-103: {u103['items']} phản hồi, {u103['cases']} vụ việc, {u103['known_customers']} khách hàng",
        units=u103)

    # 5 Unknown date
    s05 = items["DEMO-S05"]
    unknown_items = int((before.get("units") or {}).get("unknown_event_time_items") or 0)
    add(5, "Không rõ ngày", "DAT 07", "Tổng quan → mục không rõ ngày; DEMO-S05",
        not (s05.get("event_time") or "").strip() and unknown_items >= 1,
        f"DEMO-S05 giữ ngày trống (không gán ngày nhập), {unknown_items} mục bị loại khỏi xu hướng theo kỳ",
        unknown_items=unknown_items)

    # 6 Missing channel, then complete after the survey import
    _ingest(store, *DEMO_FILES[2])
    after = build_overview_payload(store, "admin")
    missing_after = after.get("missing_sources") or []
    add(6, "Thiếu một kênh dữ liệu", "DAT 02", "Tổng quan → độ phủ nguồn (trước/sau khi nạp khảo sát)",
        missing_before == ["survey_response"] and not nps_before and missing_after == [],
        f"Trước khi nạp khảo sát: thiếu {missing_before}, NPS không khả dụng; sau khi nạp: độ phủ đầy đủ",
        missing_before=missing_before, missing_after=missing_after)

    items = _items_by_record(store)

    # 7 Conflicting feedback in one case
    s06, s07 = items["DEMO-S06"], items["DEMO-S07"]
    add(7, "Phản hồi mâu thuẫn trong cùng vụ việc", "mục 3 (lịch sử cảm xúc)", "Phản hồi khách hàng → lọc VV-106",
        s06["case_key"] == s07["case_key"]
        and s06["aspect_sentiments"].get("service_coordination") == "positive"
        and s07["aspect_sentiments"].get("service_coordination") == "negative",
        "VV-106: lần 1 tích cực, lần 2 tiêu cực, cả hai được giữ nguyên theo từng mục")

    # 8 Priority allegation
    s08 = items["DEMO-S08"]
    flags = [f["rule_id"] for f in s08.get("priority_flags") or []]
    add(8, "Phản ánh cần ưu tiên", "ANL 05, Annex B ví dụ C", "Phản ánh cần ưu tiên → DEMO-S08",
        bool(flags), f"Bật cờ {', '.join(flags)} theo luật cố định; chờ nhân viên xem, không tự kết luận lỗi",
        flags=flags)

    # 9 Restricted source
    analyst_ids = {i["record_id"] for i in store.list_items(status="accepted", role="analyst")}
    reviewer_ids = {i["record_id"] for i in store.list_items(status="accepted", role="reviewer")}
    add(9, "Nguồn bị hạn chế", "SEC 01, SEC 04", "Đăng nhập Phân tích viên rồi Kiểm duyệt viên, tìm DEMO-S09",
        "DEMO-S09" not in analyst_ids and "DEMO-S09" in reviewer_ids,
        "DEMO-S09 (restricted) không hiện với Phân tích viên, chỉ Kiểm duyệt viên/Quản trị thấy")

    # 10 Deleted item, and a re-import does not bring it back
    store.apply_tombstones(["DEMO-S10"], reason="Khách yêu cầu xóa (demo)", actor="demo")
    _ingest(store, *DEMO_FILES[0])
    gone = "DEMO-S10" not in _items_by_record(store)
    add(10, "Bản ghi đã xóa", "DAT 02, DAT 08, SEC 06", "Quản trị và kiểm toán → nhật ký xóa; tìm DEMO-S10",
        gone, "DEMO-S10 bị xóa bằng tombstone; nạp lại cùng tệp CSV cũng không khôi phục")

    # 11 Sentiment does not become NPS (Annex B example D)
    summary = store.get_summary(role="admin", view_mode="internal")
    survey = {r: items[r] for r in ("DEMO-V01", "DEMO-V02", "DEMO-V03", "DEMO-V04") if r in items}
    expected_nps = round(100 * 2 / 3 - 100 * 1 / 3, 1)  # ratings 9, 10, 4; V01 has a comment but no rating
    add(11, "Cảm xúc không bị đổi thành NPS", "ANL 07, Annex B ví dụ D", "Tổng quan → NPS khảo sát",
        summary.get("nps") == expected_nps and len(survey) == 4,
        f"NPS = {summary.get('nps')} chỉ từ 3 điểm khảo sát (9, 10, 4); DEMO-V01 khen nhưng không chấm điểm nên không được tính",
        nps=summary.get("nps"), breakdown=summary.get("nps_breakdown"))

    # 12 A repeated message is not a new customer
    rep = [g for g in store.suggest_duplicate_groups(role="admin")
           if set(g["member_record_ids"]) == {"DEMO-S11", "DEMO-S12"}]
    u111 = count_units([i for i in items.values() if i["customer_key"] == "KH-111"])
    add(12, "Tin nhắn lặp lại không thành khách mới", "DAT 05, DAT 06", "Phản hồi khách hàng → lọc KH-111",
        bool(rep) and u111["known_customers"] == 1,
        f"KH-111 gửi 2 lần cùng nội dung → {u111['items']} mục nhưng vẫn {u111['known_customers']} khách hàng; được gợi ý gom 'repeated_copy'")

    # 13 An unsupported root cause stays a hypothesis
    report = store.create_report("Demo RFP mục 13", notes="Có thể do lỗi sản xuất lô động cơ MTR-100.", role="reviewer")
    structured = report.get("structured") or {}
    hyps = structured.get("analyst_hypotheses") or []
    facts_text = " ".join(str(f) for f in structured.get("observed_facts") or [])
    add(13, "Nguyên nhân chưa kiểm chứng vẫn là giả thuyết", "ANL 04, INS 01", "Báo cáo và xuất dữ liệu → báo cáo 'Demo RFP mục 13'",
        any(h.get("status") == "hypothesis_unverified" and "lỗi sản xuất" in h.get("text", "") for h in hyps)
        and "lỗi sản xuất" not in facts_text,
        "\"Có thể do lỗi sản xuất\" nằm ở mục Giả thuyết (chưa kiểm chứng), không nằm trong Dữ kiện quan sát",
        report_id=report.get("id"))

    return checks


def format_checks(checks: list[DemoCheck]) -> str:
    lines = []
    for c in checks:
        lines.append(f"{'ĐẠT ' if c.passed else 'LỖI '} {c.number:>2}. {c.title} [{c.rfp}]")
        lines.append(f"       {c.detail}")
        lines.append(f"       Xem ở: {c.where}")
    ok = sum(c.passed for c in checks)
    lines.append(f"\n{ok}/{len(checks)} tình huống đạt")
    return "\n".join(lines)
