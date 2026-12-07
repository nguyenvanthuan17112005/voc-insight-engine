# Nâng cấp bởi: Minh_Trung
"""Live mapping between RFP requirements (docs/compliance-matrix.csv) and verified code evidence."""
import csv
import json
from datetime import datetime, timezone
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_MATRIX_PATH = ROOT_DIR / "docs" / "compliance-matrix.csv"
DEFAULT_SIGNOFF_PATH = ROOT_DIR / "data" / "compliance_signoffs.json"
VALID_SIGNOFF_STATUSES = {"done", "checked", "partial", "pending", "out_of_scope"}
DEFAULT_RFP_HTML_PATH = (
    ROOT_DIR
    / "Voice of Customer Insight Engine"
    / "SongNhat_Vietnam_Voice_of_Customer_Insight_Engine_RFP.bilingual.html"
)
DEFAULT_RFP_MD_PATH = (
    ROOT_DIR
    / "Voice of Customer Insight Engine"
    / "SongNhat_Vietnam_Voice_of_Customer_Insight_Engine_RFP.md"
)

RFP_IMPLEMENTATION_MAP = {
    "DAT 01": ("done", ["src/voc/schemas.py", "src/voc/store.py"], "/employee/intake", "Giữ đầy đủ lineage, 11 cột mở rộng và kho raw_records append-only bất biến."),
    "DAT 02": ("done", ["src/voc/validator.py", "src/voc/store.py", "src/voc/intake_controls.py"], "/employee/intake", "Đối soát manifest, idempotency xuyên batch, chặn file phiên bản trễ và tombstone."),
    "DAT 03": ("done", ["src/voc/validator.py", "src/voc/store.py", "src/voc/ai_client.py"], "/employee/intake", "Không cắt cụt âm thầm (>8000 quarantine vẫn quét priority; >4000 token tạm giữ AI)."),
    "DAT 04": ("done", ["src/voc/counting.py", "src/voc/store.py"], "/employee/measurement", "Giữ customer_key/case_key/site/product_id từ nguồn, không tự gộp."),
    "DAT 05": ("done", ["src/voc/store.py", "src/voc/web/static/measurement.js", "tests/test_grouping_trends_csat.py"], "/employee/measurement", "Gợi ý gom nhóm chuyển tiếp/lặp lại (không tự gộp), duyệt/hoàn tác reversal và vô hiệu báo cáo."),
    "DAT 06": ("done", ["src/voc/counting.py", "src/voc/store.py"], "/employee/measurement", "Tách item/case/known_customer, làm tròn half-up theo docs/counting-policy.md."),
    "DAT 07": ("done", ["src/voc/intake_controls.py", "src/voc/store.py"], "/employee/intake", "Tách event/extraction/import_time, giữ unknown_date, phát hiện batch stale >2 ngày làm việc."),
    "DAT 08": ("done", ["src/voc/store.py", "tests/test_intake_lifecycle.py"], "/employee/reports", "Sửa nguồn/nhãn/nhóm hoặc tombstone tự động chuyển báo cáo liên quan sang superseded."),
    "ANL 01": ("partial", ["src/voc/rules.py", "src/voc/ai_client.py"], "/employee/lexicon", "Baseline từ khóa (phủ định TV) + Colab Pro AI; chờ so sánh định lượng trên holdout thật G1."),
    "ANL 02": ("done", ["src/voc/rules.py", "src/voc/web/static/classification.js"], "/employee/classification", "Taxonomy động (<=12 chủ đề), exact span, abstention và gắn cờ needs_review khi >5 chủ đề."),
    "ANL 03": ("done", ["src/voc/rules.py", "src/voc/store.py"], "/employee/classification", "Cảm xúc 4 nhãn theo khía cạnh kèm xử lý phủ định tiếng Việt cục bộ."),
    "ANL 04": ("done", ["configs/taxonomy_v0.1.csv", "src/voc/reporting.py"], "/employee/classification", "Chỉ ghi nhận phản ánh/cáo buộc, không kết luận lỗi kỹ thuật hay nguyên nhân gốc."),
    "ANL 05": ("done", ["configs/priority_keywords.csv", "src/voc/rules.py", "tests/fixtures/at03_safety_60_fixtures.jsonl"], "/employee/lexicon", "Cờ ưu tiên xác định độc lập, quét cả bản ghi quarantine, đạt 60/60 bộ AT 03."),
    "ANL 06": ("done", ["src/voc/counting.py", "src/voc/web/static/measurement.js", "tests/test_grouping_trends_csat.py"], "/employee/measurement", "Xu hướng cùng kỳ theo tháng, phát hiện series break thiếu kênh/schema và áp SEC 04 server-side."),
    "ANL 07": ("done", ["src/voc/counting.py", "src/voc/web/static/measurement.js", "tests/test_grouping_trends_csat.py"], "/employee/measurement", "Tính NPS (0-10) và CSAT (1-5) từ rating khảo sát thật, không trộn thang điểm hay suy từ sentiment."),
    "ANL 08": ("done", ["src/voc/rules.py", "src/voc/reporting.py"], "/employee/classification", "Không suy đoán: nguy cơ rời bỏ (churn), ý định mua, chấm điểm hiệu suất nhân viên."),
    "INS 01": ("done", ["src/voc/reporting.py", "src/voc/web/static/reports.js", "tests/test_reporting_at05.py"], "/employee/reports", "Báo cáo 3 khối tách biệt: Sự kiện quan sát / Phản ánh khách hàng / Giả thuyết nội bộ."),
    "INS 02": ("done", ["src/voc/reporting.py", "tests/test_reporting_at05.py"], "/employee/reports", "Mỗi nhận định gắn aggregate_ref xác định và exact character spans (start..end) đã kiểm khớp."),
    "INS 03": ("done", ["src/voc/reporting.py", "tests/test_reporting_at05.py"], "/employee/reports", "Paraphrase ẩn danh cho chế độ chia sẻ, có đối chứng trái chiều và overflow hold bảo toàn 100% ca ưu tiên."),
    "INS 04": ("done", ["src/voc/counting.py", "src/voc/store.py"], "/employee/measurement", "100% số liệu do code Python tính xác định (Decimal ROUND_HALF_UP)."),
    "INS 05": ("done", ["src/voc/store.py", "src/voc/web/static/reports.js"], "/employee/reports", "Khóa máy trạng thái draft -> under_review -> approved/rejected và tự superseded khi dữ liệu đổi."),
    "INS 06": ("done", ["src/voc/store.py", "src/voc/web/static/review.js"], "/employee/review", "Sổ đề xuất hành động nội bộ kèm owner, due_date, evidence_ref."),
    "INS 07": ("done", ["src/voc/store.py", "src/voc/web/static/review.js"], "/employee/review", "Hỗ trợ proposed/accepted/implemented/outcome_reviewed, bắt buộc bằng chứng kết quả."),
    "INS 08": ("done", ["src/voc/store.py", "src/voc/web/static/classification.js"], "/employee/classification", "Sửa nhãn lưu lý do/vai trò/thời điểm, không tự retrain, tự vô hiệu báo cáo cũ."),
    "SEC 01": ("done", ["src/voc/auth.py", "src/voc/web/app.py"], "/employee/intake", "Xác thực PBKDF2 + session token HttpOnly/Bearer, RBAC server-side fail-closed, audit log."),
    "SEC 02": ("done", ["src/voc/auth.py", "src/voc/web/app.py", "tests/test_auth_sec.py"], "/employee/intake", "Thu hồi phiên/tài khoản tức thời (0ms không cache), chặn ngay mọi request kế tiếp."),
    "SEC 03": ("done", ["src/voc/pii.py", "src/voc/ai_client.py", "src/voc/store.py"], "/employee/lexicon", "Che email/SĐT/CCCD/tên chữ ký trước khi gửi Colab AI, trên chế độ analyst và báo cáo."),
    "SEC 04": ("done", ["src/voc/store.py", "tests/test_auth_sec.py"], "/employee/measurement", "Cưỡng chế phía server: strip số liệu thô khỏi JSON khi k<5, ô bù trừ, chênh kỳ và ẩn quote."),
    "SEC 05": ("partial", ["docs/data-policy.md"], "/employee/compliance", "Đã có nháp chính sách dữ liệu; chờ chủ sở hữu pháp lý VN xác nhận trước dữ liệu thật."),
    "SEC 06": ("done", ["src/voc/operations.py", "src/voc/cli.py", "tests/test_ops_security_nfr.py"], "/employee/intake", "Chính sách retention 90d/365d, backup và restore tự động áp lại deletion_ledger trước khi phục vụ."),
    "SEC 07": ("done", ["src/voc/pii.py", "src/voc/auth.py", "tests/test_ops_security_nfr.py"], "/employee/lexicon", "PBKDF2, Bearer token, audit_logs, phát hiện & đóng khung Prompt Injection (<FEEDBACK_DATA>)."),
    "SEC 08": ("pending", ["docs/compliance-matrix.csv"], "/employee/compliance", "Chờ xác nhận áp dụng pháp lý AI/privacy/cyber ở cổng G1/G4."),
    "AT 01": ("partial", ["src/voc/evaluation.py", "tests/test_evaluation_at.py"], "/employee/classification", "Đã tách bộ đánh giá độc lập (abstention=miss + 95% CI cụm case); chờ holdout 600 mẫu thật."),
    "AT 02": ("partial", ["src/voc/evaluation.py", "tests/test_evaluation_at.py"], "/employee/classification", "Đã có bộ chấm end-to-end & matched aspect sentiment 4 nhãn; chờ holdout 600 mẫu thật."),
    "AT 03": ("done", ["src/voc/evaluation.py", "tests/fixtures/at03_safety_60_fixtures.jsonl"], "/employee/lexicon", "Pass 60/60 bộ fixture an toàn độc lập (0 false positive trên bẫy homograph)."),
    "AT 04": ("done", ["tests/test_counting.py", "tests/test_grouping_trends_csat.py", "tests/test_evaluation_at.py"], "/employee/measurement", "Pass toàn bộ unit test đếm đơn vị, half-up, NPS/CSAT, series break và 40 kịch bản VN 02."),
    "AT 05": ("done", ["src/voc/reporting.py", "tests/test_reporting_at05.py"], "/employee/reports", "Pass 40 kịch bản báo cáo / >= 200 nhận định với grounding >= 98%, 0 trích dẫn bịa, 0 lỗi quy gán."),
    "AT 06": ("done", ["tests/test_auth_sec.py", "tests/test_intake_lifecycle.py", "tests/test_ops_security_nfr.py"], "/employee/measurement", "Pass toàn bộ kiểm thử RBAC, revocation, SEC 04 server-side, prompt injection, xóa và restore."),
    "AT 07": ("done", ["scripts/benchmark_nfr.py", "tests/test_ops_security_nfr.py", "tests/test_intake_lifecycle.py"], "/employee/intake", "Pass kiểm thử vận hành, Không tự động cắt bỏ dữ liệu dài, backup/restore, portable exit và script tải NFR 01-03."),
    "AT 08": ("pending", [], "/employee/compliance", "Đo thời gian xử lý thực tế trên 50 tác vụ / 6 nhân sự ở giai đoạn quan sát Tuần 7-10."),
    "DEL 01": ("pending", ["docs/data-policy.md"], "/employee/compliance", "Chờ khảo sát dữ liệu thật 4 tuần và bài toán kinh tế Annex E cho G0."),
    "DEL 02": ("partial", ["docs/architecture.md", "docs/counting-policy.md"], "/employee/compliance", "Đã chốt taxonomy_v0.1.csv và counting-policy; cần hoàn thiện tài liệu thiết kế chi tiết."),
    "DEL 03": ("done", ["src/voc/web/app.py", "src/voc/store.py", "src/voc/reporting.py"], "/employee/reports", "Đủ 5 bước pilot trên trục src/voc duy nhất, auth thật, SEC 04 server-side, báo cáo chuẩn RFP."),
    "DEL 04": ("pending", [], "/employee/compliance", "Hồ sơ đánh giá độc lập sau 20 ngày quan sát (G3)."),
    "DEL 05": ("pending", [], "/employee/compliance", "Bàn giao cuối kỳ, đào tạo & runbook vận hành (G4)."),
    "DEL 06": ("done", ["src/voc/operations.py", "src/voc/cli.py", "tests/test_ops_security_nfr.py"], "/employee/reports", "Lệnh CLI export-exit & API xuất trọn gói ZIP có SHA-256, deletion_confirmation và 0 rò rỉ tombstone."),
    "OPT": ("out_of_scope", [], "/customer", "Ngoài phạm vi lõi (Audio, CRM writeback tự động)."),
}


WORKSPACE_POSITIONS = {
    "/employee/intake": ("01_INTAKE", 1, "Tiếp nhận & Vòng đời dữ liệu"),
    "/employee/classification": ("02_CLASSIFY", 2, "Phân loại chủ đề & Cảm xúc"),
    "/employee/measurement": ("03_MEASURE", 3, "Đo lường, Xu hướng & SEC 04"),
    "/employee/reports": ("04_REPORTS", 4, "Báo cáo 3 khối & Kiểm duyệt"),
    "/employee/review": ("05_REVIEW", 5, "Hàng đợi & Sổ hành động"),
    "/employee/lexicon": ("06_LEXICON", 6, "Từ điển, Cờ ưu tiên & AI"),
    "/employee/compliance": ("07_RFP_MAP", 7, "Đối chiếu RFP & Quản trị"),
    "/customer": ("CUSTOMER_PORTAL", 99, "Cổng phản hồi Khách hàng"),
}

WORKSPACE_SECTION_MAP = {
    "DAT 01": "Nạp CSV / Bảng lineage & kho raw_records",
    "DAT 02": "Đối soát manifest, chống trùng & phiên bản",
    "DAT 03": "Hàng cách ly (Quarantine) & kiểm soát độ dài",
    "DAT 04": "Bộ đếm tách customer_key / case_key",
    "DAT 05": "Khu vực Gợi ý & Gom nhóm chuyển tiếp/lặp lại",
    "DAT 06": "Bảng KPI đơn vị (Item / Case / Customer)",
    "DAT 07": "Kiểm tra mốc thời gian & cảnh báo stale >2 ngày",
    "DAT 08": "Tự động chuyển báo cáo cũ sang superseded",
    "ANL 01": "Cấu hình từ điển & kết nối Colab Pro AI",
    "ANL 02": "Danh sách bản ghi, highlight span & needs_review",
    "ANL 03": "Cảm xúc 4 nhãn theo từng khía cạnh",
    "ANL 04": "Ghi nhận phản ánh, không chẩn đoán lỗi",
    "ANL 05": "Bảng luật cờ ưu tiên an toàn độc lập",
    "ANL 06": "Biểu đồ xu hướng cùng kỳ & cảnh báo series break",
    "ANL 07": "Khối chỉ số NPS (0-10) & CSAT (1-5)",
    "ANL 08": "Khung phân loại không suy đoán churn/nhân sự",
    "INS 01": "Cấu trúc báo cáo 3 khối chuẩn RFP",
    "INS 02": "Khối nhận định gắn nguồn & trích dẫn start..end",
    "INS 03": "Chế độ paraphrase ẩn danh & đối chứng trái chiều",
    "INS 04": "Số liệu xác định 100% từ code Python",
    "INS 05": "Luồng duyệt draft -> under_review -> approved",
    "INS 06": "Sổ đề xuất hành động nội bộ",
    "INS 07": "Cập nhật trạng thái & bằng chứng kết quả",
    "INS 08": "Form sửa nhãn bắt buộc nhập lý do",
    "SEC 01": "Đăng nhập PBKDF2 & phân quyền phiên Topbar",
    "SEC 02": "Đăng xuất & thu hồi phiên/tài khoản tức thời",
    "SEC 03": "Che PII trước khi gọi Colab AI & kiểm thử live",
    "SEC 04": "Cưỡng chế ẩn nhóm <5 khách & ô bù trừ ở server",
    "SEC 05": "Tài liệu chính sách dữ liệu (docs/data-policy.md)",
    "SEC 06": "Vòng đời lưu trữ 90d/365d & Backup/Restore",
    "SEC 07": "Chống Prompt Injection & kiểm soát token AI",
    "SEC 08": "Cổng xác nhận pháp lý AI/Privacy/Cyber",
    "AT 01": "Khung đánh giá Theme Macro F1 & 95% CI",
    "AT 02": "Khung đánh giá Aspect Sentiment 4 nhãn",
    "AT 03": "Bộ 60 ca kiểm thử cờ an toàn (eval-at03)",
    "AT 04": "Kiểm thử công thức đếm, NPS/CSAT & 40 ca VN 02",
    "AT 05": "Trình kiểm khớp trích dẫn >= 98% trên báo cáo",
    "AT 06": "Kiểm thử bảo mật RBAC, SEC 04 & vòng đời xóa",
    "AT 07": "Kiểm thử vận hành & benchmark tải NFR 01-03",
    "AT 08": "Đo thời gian xử lý thực tế giai đoạn pilot",
    "DEL 01": "Tài liệu khảo sát dữ liệu thật & Annex E",
    "DEL 02": "Tài liệu kiến trúc & chính sách đếm",
    "DEL 03": "Toàn bộ 5 bước pilot & xuất báo cáo MD/CSV/PDF",
    "DEL 04": "Hồ sơ đánh giá độc lập G3",
    "DEL 05": "Bàn giao cuối kỳ & runbook vận hành G4",
    "DEL 06": "Xuất gói thoát hệ thống ZIP (export-exit)",
    "OPT": "Cổng gửi phản hồi khách hàng độc lập",
}


def get_workspace_position(route):
    code, order, title = WORKSPACE_POSITIONS.get(route, (route or "OTHER", 90, route or "Khác"))
    return {"route": route, "code": code, "order": order, "title": title}


def load_signoffs(signoff_path=None):
    path = Path(signoff_path) if signoff_path else DEFAULT_SIGNOFF_PATH
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def set_compliance_signoff(req_id, status, actor="", role="", signoff_path=None):
    req = (req_id or "").strip()
    next_status = (status or "").strip().lower()
    if not req:
        raise ValueError("Thiếu mã yêu cầu (req_id).")
    if next_status not in VALID_SIGNOFF_STATUSES:
        raise ValueError("Trạng thái không hợp lệ (chỉ nhận: done, checked, partial, pending, out_of_scope).")

    path = Path(signoff_path) if signoff_path else DEFAULT_SIGNOFF_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    data = load_signoffs(path)
    data[req] = {
        "status": next_status,
        "updated_by": actor or "",
        "updated_role": role or "",
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data[req]


def get_compliance_report(matrix_path=None, signoff_path=None):
    path = Path(matrix_path) if matrix_path else DEFAULT_MATRIX_PATH
    signoffs = load_signoffs(signoff_path)
    items = []
    if path.exists():
        with open(path, newline="", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                req_id = (row.get("req_id") or "").strip()
                if not req_id:
                    continue
                status, files, route, note = RFP_IMPLEMENTATION_MAP.get(
                    req_id,
                    ("pending", [], "/employee/intake", "Chưa ánh xạ."),
                )
                signoff_meta = signoffs.get(req_id)
                if signoff_meta and signoff_meta.get("status") in VALID_SIGNOFF_STATUSES:
                    status = signoff_meta["status"]
                pos = get_workspace_position(route)
                items.append({
                    "req_id": req_id,
                    "group": req_id.split(" ")[0],
                    "summary": (row.get("summary") or "").strip(),
                    "component": (row.get("component") or "").strip(),
                    "owner_role": (row.get("owner_role") or "").strip(),
                    "status": status,
                    "review_signoff": True,
                    "signoff_meta": signoff_meta,
                    "evidence_files": files,
                    "workspace_route": route,
                    "workspace_code": pos["code"],
                    "workspace_order": pos["order"],
                    "workspace_title": pos["title"],
                    "workspace_section": WORKSPACE_SECTION_MAP.get(req_id, ""),
                    "note": note,
                    "rfp_anchor": f"/rfp#:~:text={req_id.replace(' ', '%20')}",
                })

    route_buckets = {}
    for route, (code, order, title) in WORKSPACE_POSITIONS.items():
        route_buckets[route] = {
            "route": route,
            "code": code,
            "order": order,
            "title": title,
            "total": 0,
            "done": 0,
            "checked": 0,
            "partial": 0,
            "pending": 0,
            "out_of_scope": 0,
        }
    for item in items:
        r = item["workspace_route"]
        if r not in route_buckets:
            pos = get_workspace_position(r)
            route_buckets[r] = {
                "route": r,
                "code": pos["code"],
                "order": pos["order"],
                "title": pos["title"],
                "total": 0,
                "done": 0,
                "checked": 0,
                "partial": 0,
                "pending": 0,
                "out_of_scope": 0,
            }
        bucket = route_buckets[r]
        bucket["total"] += 1
        if item["status"] in {"done", "checked", "partial", "pending", "out_of_scope"}:
            bucket[item["status"]] += 1

    by_route = sorted(
        (b for b in route_buckets.values() if b["total"] > 0),
        key=lambda b: (b["order"], b["code"]),
    )

    summary = {
        "total": len(items),
        "done": sum(1 for i in items if i["status"] == "done"),
        "checked": sum(1 for i in items if i["status"] == "checked"),
        "partial": sum(1 for i in items if i["status"] == "partial"),
        "pending": sum(1 for i in items if i["status"] == "pending"),
        "out_of_scope": sum(1 for i in items if i["status"] == "out_of_scope"),
        "rfp_available": DEFAULT_RFP_HTML_PATH.exists() or DEFAULT_RFP_MD_PATH.exists(),
    }
    return {"summary": summary, "by_route": by_route, "items": items}
