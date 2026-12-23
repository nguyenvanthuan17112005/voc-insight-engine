"""Đếm xác định (DAT 05-07, ANL 06, ANL 07). Không dùng LLM cho bất kỳ con số nào."""
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re


SPAM_THEME = "spam"


def is_spam_item(item) -> bool:
    """Một phản hồi là tin rác khi chủ đề đã duyệt (hoặc chủ đề hiện tại) có nhãn 'spam'."""
    if not isinstance(item, dict):
        return False
    labels = item.get("reviewed_themes")
    if labels is None:
        labels = item.get("themes")
    if labels is None and isinstance(item.get("aspects"), list):
        labels = [
            (a.get("theme_id") or a.get("theme") or "")
            for a in item.get("aspects") or []
            if isinstance(a, dict)
        ]
    for lbl in labels or []:
        if str(lbl or "").strip().lower() == SPAM_THEME:
            return True
    return False


CSAT_SCALES = {
    "1-5": (1, 5, 4),
    "1-10": (1, 10, 8),
    "0-10": (0, 10, 8),
}


_ISO_DATE_PREFIX_RE = re.compile(r"^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$")


def parse_event_period(value):
    """Chuẩn hóa event_time theo ISO YYYY-MM-DD[...] -> 'YYYY-MM'; ngày rỗng/unknown/sai định dạng -> None."""
    s = (value or "").strip()
    if not s or s.lower() in {"unknown", "n/a", "na", "none", "null"}:
        return None
    if not _ISO_DATE_PREFIX_RE.match(s):
        return None
    try:
        datetime.fromisoformat(s)
    except ValueError:
        return None
    return s[:7]


def _round_half_up_1(value):
    """Làm tròn 1 chữ số thập phân theo quy tắc nửa lên (docs/counting-policy.md)."""
    return float(Decimal(str(value)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


_UNKNOWN_KEYS = {"unknown", "n/a", "na", "none", "null", "-", "chưa rõ", "không rõ"}


def known_key(value):
    """Customer or case key, or "" when the file only says that it is unknown: that is not one customer."""
    key = str(value or "").strip()
    return "" if key.lower() in _UNKNOWN_KEYS else key


def count_units(rows):
    """Tách riêng item, case, customer; khóa trống = unknown, không gộp."""
    items = len(rows)
    cases = {known_key(r.get("case_key")) for r in rows} - {""}
    customers = {known_key(r.get("customer_key")) for r in rows} - {""}
    return {
        "items": items,
        "cases": len(cases),
        "known_customers": len(customers),
        "unknown_case_items": sum(1 for r in rows if not known_key(r.get("case_key"))),
        "unknown_customer_items": sum(1 for r in rows if not known_key(r.get("customer_key"))),
    }


def theme_share(labels_per_item, theme, denominator):
    """Phần trăm theme trên mẫu số đã nêu rõ; đa nhãn nên tổng có thể > 100%."""
    if denominator <= 0:
        return None
    hits = sum(1 for labels in labels_per_item if theme in labels)
    return _round_half_up_1(100 * hits / denominator)


def parse_integer_rating(value, low=0, high=10):
    """Chuẩn hóa điểm nguyên (nhận '9', '9.0', '9,0', 9, 9.0); loại số thập phân lẻ như '8.5'."""
    if value is None:
        return None, "missing"
    if isinstance(value, bool):
        return None, "invalid"
    s = str(value).strip().replace(",", ".")
    if not s:
        return None, "missing"
    try:
        dec = Decimal(s)
    except InvalidOperation:
        return None, "invalid"
    if not dec.is_finite() or dec != dec.to_integral_value():
        return None, "invalid"
    iv = int(dec)
    if low <= iv <= high:
        return iv, "valid"
    return None, "invalid"


def nps_details(ratings):
    """Tính NPS chuẩn 0-10 kèm số hợp lệ, promoters/passives/detractors và số điểm không hợp lệ."""
    valid = []
    invalid_ratings = 0
    missing_ratings = 0
    for r in ratings:
        iv, status = parse_integer_rating(r, low=0, high=10)
        if status == "valid":
            valid.append(iv)
        elif status == "missing":
            missing_ratings += 1
        else:
            invalid_ratings += 1
    promoters = sum(1 for v in valid if v >= 9)
    passives = sum(1 for v in valid if 7 <= v <= 8)
    detractors = sum(1 for v in valid if v <= 6)
    score = None
    if valid:
        n = len(valid)
        score = _round_half_up_1(100 * promoters / n - 100 * detractors / n)
    return {
        "score": score,
        "valid_responses": len(valid),
        "promoters": promoters,
        "passives": passives,
        "detractors": detractors,
        "invalid_ratings": invalid_ratings,
        "missing_ratings": missing_ratings,
    }


def nps(ratings):
    """NPS chuẩn 0-10: %9-10 trừ %0-6, mẫu số gồm cả 7-8.
    Chỉ nhận rating thật; trả None nếu không có rating hợp lệ."""
    return nps_details(ratings)["score"]


def csat(rating_entries, scale="1-5", satisfied_min=None):
    """ANL 07: Tính CSAT chỉ từ trường rating khảo sát thật cùng thang điểm đã ký duyệt.

    Không bao giờ suy CSAT từ sentiment hay trộn lẫn các thang điểm không tương thích.
    """
    scale_clean = (scale or "1-5").strip()
    if scale_clean not in CSAT_SCALES:
        raise ValueError(f"Thang điểm CSAT không được hỗ trợ: {scale_clean}")
    low, high, default_sat = CSAT_SCALES[scale_clean]
    threshold = default_sat if satisfied_min is None else int(satisfied_min)

    valid = []
    missing = 0
    incompatible = 0
    for entry in rating_entries:
        if isinstance(entry, dict):
            entry_scale = (entry.get("rating_scale") or "").strip()
            raw_val = entry.get("rating")
            if entry_scale and entry_scale != scale_clean:
                incompatible += 1
                continue
        else:
            raw_val = entry

        iv, status = parse_integer_rating(raw_val, low=low, high=high)
        if status == "missing":
            missing += 1
        elif status == "valid":
            valid.append(iv)
        else:
            incompatible += 1

    if not valid:
        return None
    satisfied = sum(1 for v in valid if v >= threshold)
    score = _round_half_up_1(100 * satisfied / len(valid))
    return {
        "score_pct": score,
        "satisfied": satisfied,
        "eligible": len(valid),
        "missing": missing,
        "incompatible_excluded": incompatible,
        "scale": scale_clean,
        "satisfied_min": threshold,
        "formula": f"100 * count(rating >= {threshold} in {scale_clean}) / eligible_responses",
    }


def compute_period_trends(items, theme_names=None):
    """ANL 06: So sánh xu hướng theo kỳ (YYYY-MM) với kiểm tra cùng độ phủ nguồn & series break.

    Bản ghi không có event_time hợp lệ bị loại khỏi chuỗi thời gian kèm đếm rõ số lượng loại trừ.
    """
    buckets = {}
    unknown_date_excluded = 0
    for item in items:
        period = parse_event_period(item.get("event_time"))
        if period is None:
            unknown_date_excluded += 1
            continue
        buckets.setdefault(period, []).append(item)

    sorted_periods = sorted(buckets.keys())
    series = []
    prev_info = None
    any_series_break = False

    for period in sorted_periods:
        p_items = buckets[period]
        units = count_units(p_items)
        channels = sorted({(i.get("channel") or "unknown").strip() or "unknown" for i in p_items})
        schemas = sorted({(i.get("schema_name") or "unknown").strip() or "unknown" for i in p_items})
        theme_counts = {}
        for t in (theme_names or []):
            theme_counts[t] = sum(1 for i in p_items if t in (i.get("themes") or []))

        series_break = False
        break_reasons = []
        comparable = False
        delta_items = None
        delta_pct = None

        if prev_info is not None:
            prev_ch = set(prev_info["channels"])
            cur_ch = set(channels)
            prev_sc = set(prev_info["schemas"])
            cur_sc = set(schemas)
            if prev_ch != cur_ch:
                series_break = True
                missing_ch = sorted(prev_ch - cur_ch)
                added_ch = sorted(cur_ch - prev_ch)
                if missing_ch:
                    break_reasons.append(f"missing_channels:{','.join(missing_ch)}")
                if added_ch:
                    break_reasons.append(f"added_channels:{','.join(added_ch)}")
            if prev_sc != cur_sc:
                series_break = True
                missing_sc = sorted(prev_sc - cur_sc)
                added_sc = sorted(cur_sc - prev_sc)
                if missing_sc:
                    break_reasons.append(f"missing_schemas:{','.join(missing_sc)}")
                if added_sc:
                    break_reasons.append(f"added_schemas:{','.join(added_sc)}")

            if series_break:
                any_series_break = True
            else:
                comparable = True
                delta_items = units["items"] - prev_info["items"]
                if prev_info["items"] > 0:
                    delta_pct = _round_half_up_1(100 * delta_items / prev_info["items"])

        entry = {
            "period": period,
            "items": units["items"],
            "cases": units["cases"],
            "known_customers": units["known_customers"],
            "unknown_case_items": units["unknown_case_items"],
            "unknown_customer_items": units["unknown_customer_items"],
            "channels": channels,
            "schemas": schemas,
            "theme_counts": theme_counts,
            "comparable_to_prev": comparable,
            "series_break": series_break,
            "series_break_reasons": break_reasons,
            "delta_items": delta_items,
            "delta_pct": delta_pct,
            "suppressed": units["known_customers"] < 5,
        }
        series.append(entry)
        prev_info = entry

    return {
        "unit": "items_and_cases_separate",
        "period_count": len(series),
        "unknown_date_excluded": unknown_date_excluded,
        "has_series_break": any_series_break,
        "note": "Chỉ so sánh tỷ lệ biến động khi 2 kỳ liền kề có cùng độ phủ kênh và schema; không suy diễn quan hệ nhân quả (ANL 06).",
        "series": series,
    }


def matches_sentiment(item, wanted, themes=()):
    """One rule for "phản hồi tiêu cực/tích cực", so every screen and the assistant count the same way.

    Without a theme the overall sentiment decides, as on the overview. With themes, what the customer
    said about those themes decides, as in the theme table.
    """
    overall = str(item.get("sentiment_hint") or "neutral").strip().lower()
    if not themes:
        return overall == wanted
    aspects = item.get("aspect_sentiments") or {}
    return any(
        str(aspects.get(t) or overall).strip().lower() == wanted for t in themes if t in (item.get("themes") or [])
    )
