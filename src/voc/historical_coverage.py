"""Độ phủ dữ liệu lịch sử & xu hướng theo kỳ (G0 / DEL 01, DAT 07, ANL 06).

Không dùng LLM cho bất kỳ con số hay đánh giá độ phủ nào. (INS 04)
"""
from datetime import date, timedelta

from .counting import _round_half_up_1, count_units
from .intake_controls import is_stale_extraction, parse_iso_datetime


def _iso_week_key(d):
    iso = d.isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def _parse_event_date(value):
    dt = parse_iso_datetime(value)
    if dt is not None:
        return dt.date()
    ev = (value or "").strip()
    if len(ev) >= 10:
        try:
            return date.fromisoformat(ev[:10])
        except ValueError:
            return None
    return None


def compute_historical_coverage(
    items,
    expected_channels=None,
    as_of_date=None,
    target_weeks=4,
    extraction_time=None,
    import_time=None,
):
    """G0 / DEL 01 + DAT 07: Lập hồ sơ độ phủ lịch sử theo tuần ISO và kiểm tra mức sẵn sàng.

    - Tách riêng bản ghi không có event_time hợp lệ (`unknown_date_excluded`) và ngoài cửa sổ.
    - Kiểm tra tuần trống (`missing_weeks`) và độ phủ từng kênh kỳ vọng qua các tuần.
    - Kết hợp kiểm tra độ cũ trích xuất (`is_stale`) theo DAT 07 khi có `extraction_time` & `import_time`.
    """
    if target_weeks < 1:
        raise ValueError("target_weeks phải >= 1")

    parsed_items = []
    unknown_date_excluded = 0
    for item in items:
        d = _parse_event_date(item.get("event_time"))
        if d is None:
            unknown_date_excluded += 1
        else:
            parsed_items.append((d, item))

    if as_of_date is None:
        end_d = max((d for d, _ in parsed_items), default=date.today())
    elif isinstance(as_of_date, date):
        end_d = as_of_date
    else:
        end_d = _parse_event_date(str(as_of_date))
        if end_d is None:
            raise ValueError(f"as_of_date không hợp lệ: {as_of_date}")

    expected_weeks = []
    for w in range(target_weeks - 1, -1, -1):
        key = _iso_week_key(end_d - timedelta(weeks=w))
        if key not in expected_weeks:
            expected_weeks.append(key)

    buckets = {wk: [] for wk in expected_weeks}
    out_of_window = 0
    for d, item in parsed_items:
        wk = _iso_week_key(d)
        if wk in buckets:
            buckets[wk].append(item)
        else:
            out_of_window += 1

    channels_expected = sorted(
        {str(ch).strip() for ch in (expected_channels or []) if str(ch).strip()}
    )
    channel_hits = {ch: 0 for ch in channels_expected}

    weekly_profile = []
    weeks_with_data = 0
    for wk in expected_weeks:
        rows = buckets[wk]
        units = count_units(rows)
        present = sorted({(r.get("channel") or "unknown").strip() or "unknown" for r in rows})
        missing_ch = sorted(set(channels_expected) - set(present))
        if rows:
            weeks_with_data += 1
        for ch in channels_expected:
            if ch in present:
                channel_hits[ch] += 1
        weekly_profile.append(
            {
                "week": wk,
                "items": units["items"],
                "cases": units["cases"],
                "known_customers": units["known_customers"],
                "channels_present": present,
                "missing_channels": missing_ch,
                "has_data": units["items"] > 0,
            }
        )

    missing_weeks = [w["week"] for w in weekly_profile if not w["has_data"]]
    week_count = len(expected_weeks)
    week_cov_pct = _round_half_up_1(100 * weeks_with_data / week_count) if week_count else 0.0

    channel_coverage = {
        ch: {
            "weeks_present": hits,
            "weeks_expected": week_count,
            "coverage_pct": _round_half_up_1(100 * hits / week_count) if week_count else 0.0,
        }
        for ch, hits in channel_hits.items()
    }

    all_channels_full = all(
        v["weeks_present"] == week_count for v in channel_coverage.values()
    )
    if weeks_with_data == 0:
        readiness_status = "MISSING_HISTORY_BLOCKED"
    elif not missing_weeks and all_channels_full:
        readiness_status = "READY_FOR_G0"
    else:
        readiness_status = "PARTIAL_HISTORY_NARROW_OR_EXTEND"

    stale = (
        is_stale_extraction(extraction_time, import_time)
        if extraction_time and import_time
        else None
    )

    return {
        "as_of_date": end_d.isoformat(),
        "target_weeks": target_weeks,
        "weeks_with_data": weeks_with_data,
        "week_coverage_pct": week_cov_pct,
        "missing_weeks": missing_weeks,
        "unknown_date_excluded": unknown_date_excluded,
        "out_of_window_items": out_of_window,
        "expected_channels": channels_expected,
        "channel_coverage": channel_coverage,
        "is_stale": stale,
        "readiness_status": readiness_status,
        "weekly_profile": weekly_profile,
    }


def compute_period_trends(items, theme_names=None):
    """ANL 06 + DAT 07: So sánh xu hướng theo kỳ (YYYY-MM) với kiểm tra cùng độ phủ nguồn & series break.

    Bản ghi không có event_time hợp lệ bị loại khỏi chuỗi thời gian kèm đếm rõ số lượng loại trừ.
    """
    buckets = {}
    unknown_date_excluded = 0
    for item in items:
        ev = (item.get("event_time") or "").strip()
        if len(ev) < 7 or not ev[:4].isdigit() or ev[4] != "-" or not ev[5:7].isdigit():
            unknown_date_excluded += 1
            continue
        period = ev[:7]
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
