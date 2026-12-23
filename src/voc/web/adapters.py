"""Adapters bridging Core B (VocStore) payloads to Frontend A's React 19 TypeScript contracts."""
import csv
import io

import os

from ..ai_client import load_ai_config, public_ai_config
from ..auth import external_calls_allowed, normalize_role
from ..compliance import get_compliance_report
from ..counting import SPAM_THEME, is_spam_item, known_key, matches_sentiment, parse_event_period
from ..pii import mask_pii
from ..reporting import report_claims
from ..rules import load_priority_rules, load_taxonomy
from ..schemas import csv_guides

THEME_LABELS_VI = {
    "response_time": "Thời gian phản hồi",
    "quotation_clarity": "Độ rõ ràng báo giá",
    "delivery_communication": "Trao đổi giao hàng & tiến độ",
    "product_documentation": "Tài liệu kỹ thuật sản phẩm",
    "service_coordination": "Điều phối dịch vụ & kỹ thuật",
    "reported_product_concern": "Phản ánh về sản phẩm / thiết bị",
    "spam": "Tin rác / không liên quan",
}


def canonical_role(role):
    r = normalize_role(role or "analyst")
    if r in {"analyst", "reviewer", "admin"}:
        return r
    return "analyst"


HANDLING_OPEN_STATUSES = {"proposed", "accepted", "deferred"}
HANDLING_DONE_STATUSES = {"implemented", "completed", "outcome_reviewed"}
MIN_MONTH_ITEMS_FOR_COMPARISON = 30


def handling_by_record(store):
    """Map record_id -> the action that currently handles it. Rejected actions leave the record unassigned.

    An open action wins over a finished one; among equals the newest wins (list_actions is newest first).
    """
    out = {}
    for action in store.list_actions():
        rid = (action.get("evidence_ref") or "").strip()
        status = action.get("status") or ""
        if not rid or status not in HANDLING_OPEN_STATUSES | HANDLING_DONE_STATUSES:
            continue
        state = "open" if status in HANDLING_OPEN_STATUSES else "done"
        known = out.get(rid)
        if known and (known["state"] == "open" or state == "done"):
            continue
        out[rid] = {
            "action_id": action["id"],
            "state": state,
            "status": status,
            "owner": action.get("owner") or "",
            "due_date": action.get("review_date") or "",
        }
    return out


def previous_month(period):
    year, month = int(period[:4]), int(period[5:7])
    return f"{year - 1}-12" if month == 1 else f"{year}-{month - 1:02d}"


def _month_comparison(items, trend_series, period):
    """Negative share of one month against the calendar month before it, or None when there is nothing to compare.

    `items` must not be filtered by period. Months hidden for privacy (SEC 04) are never compared.
    """
    visible = {e["period"] for e in trend_series if not e["suppressed"]}
    if period in ("", "all"):
        period = max((e["period"] for e in trend_series), default="")
    if period not in visible or previous_month(period) not in visible:
        return None

    def month_stats(month):
        rows = [i for i in items if parse_event_period(i.get("event_time")) == month]
        negative = sum(1 for i in rows if (i.get("sentiment_hint") or "neutral").lower() == "negative")
        return {
            "period": month,
            "items": len(rows),
            "negative": negative,
            "negative_pct": int(negative * 100 / len(rows) + 0.5) if rows else 0,
        }

    current, previous = month_stats(period), month_stats(previous_month(period))
    return {
        "current": current,
        "previous": previous,
        "change_points": current["negative_pct"] - previous["negative_pct"],
        "low_sample": min(current["items"], previous["items"]) < MIN_MONTH_ITEMS_FOR_COMPARISON,
    }


def _build_trend_series(summary, period_sent):
    trends_raw = summary.get("trends") or {}
    raw_series = trends_raw.get("series") if isinstance(trends_raw, dict) else (trends_raw if isinstance(trends_raw, list) else [])
    trend_series = []
    for entry in raw_series or []:
        per = str(entry.get("period") or entry.get("date") or "")
        if not per:
            continue
        suppressed = bool(entry.get("suppressed"))
        # A hidden month hides its sentiment counts too, otherwise they would give the size away.
        ps = {} if suppressed else period_sent.get(per, {})
        trend_series.append({
            "date": per,
            "period": per,
            "items": 0 if suppressed else int(entry.get("items") or entry.get("count") or 0),
            "positive": int(entry.get("positive") if entry.get("positive") is not None else ps.get("positive", 0)),
            "negative": int(entry.get("negative") if entry.get("negative") is not None else ps.get("negative", 0)),
            "suppressed": suppressed,
        })
    return trend_series


def _is_privileged(role):
    return canonical_role(role) in {"reviewer", "admin"}


def _searches_text(params, role):
    """Only privileged roles search in the text itself; see _filter_items."""
    return _is_privileged(role) and bool((params.get("q") or [""])[0].strip())


def _filter_items(items, params, role="admin"):
    period = (params.get("period") or ["all"])[0].strip()
    site = (params.get("site") or ["all"])[0].strip()
    channel = (params.get("channel") or ["all"])[0].strip()
    product_id = (params.get("product_id") or ["all"])[0].strip()
    theme_id = (params.get("theme_id") or ["all"])[0].strip()
    sentiment = (params.get("sentiment") or ["all"])[0].strip().lower()
    priority_only = (params.get("priority_only") or ["false"])[0].strip().lower() in {"1", "true", "yes"}
    q = (params.get("q") or [""])[0].strip().lower()

    out = []
    for item in items:
        if period not in ("", "all"):
            ev = (item.get("event_time") or "").strip()
            if not ev.startswith(period):
                continue
        if site not in ("", "all") and (item.get("site") or "unknown") != site:
            continue
        if channel not in ("", "all") and (item.get("channel") or "unknown") != channel:
            continue
        if product_id not in ("", "all") and (item.get("product_id") or "unknown") != product_id:
            continue
        if theme_id not in ("", "all") and theme_id not in (item.get("themes") or []):
            continue
        if sentiment not in ("", "all"):
            if not matches_sentiment(item, sentiment, () if theme_id in ("", "all") else (theme_id,)):
                continue
        if priority_only and not (item.get("priority_flags") or []):
            continue
        if q:
            if _is_privileged(role):
                hay = " ".join([
                    str(item.get("record_id") or ""),
                    str(item.get("case_key") or ""),
                    str(item.get("customer_key") or ""),
                    str(item.get("text") or ""),
                    " ".join(item.get("themes") or []),
                ]).lower()
            else:
                hay = str(item.get("record_id") or "").lower()
            if q not in hay:
                continue
        out.append(item)
    return out


def _serialize_frontend_item(item, role, handling=None):
    allow_quotes = _is_privileged(role)
    raw_text = item.get("text") or ""
    display_text = mask_pii(raw_text) if allow_quotes else "[SEC 04: Nội dung chi tiết cần quyền Reviewer hoặc Administrator]"
    asp_map = item.get("aspect_sentiments") or {}
    spans = item.get("evidence_spans") or {}
    ev_by_theme = {}
    for ev in item.get("evidence") or []:
        if isinstance(ev, dict):
            ev_type = (ev.get("type") or "").strip().lower()
            th = ""
            if ev_type == "theme":
                th = (ev.get("label") or ev.get("theme") or "").strip()
            elif not ev_type:
                th = (ev.get("theme") or ev.get("label") or "").strip()
            qt = (ev.get("quote") or "").strip()
            if th and qt and th not in ev_by_theme:
                ev_by_theme[th] = {
                    "quote": qt,
                    "start": int(ev.get("start") or 0),
                    "end": int(ev.get("end") or 0),
                }
    aspects = []
    for t in item.get("themes") or []:
        sp = spans.get(t) or {}
        ev_entry = ev_by_theme.get(t) or {}
        raw_span = sp.get("span") or ev_entry.get("quote") or ""
        ev_span = mask_pii(raw_span) if (allow_quotes and raw_span) else ""
        conf_val = sp.get("confidence")
        aspects.append({
            "theme_id": t,
            "theme_label": THEME_LABELS_VI.get(t, t),
            "sentiment": asp_map.get(t) or item.get("sentiment_hint") or "neutral",
            "evidence_span": ev_span,
            "span_start": int(sp.get("start") if "start" in sp else ev_entry.get("start") or 0) if allow_quotes else 0,
            "span_end": int(sp.get("end") if "end" in sp else ev_entry.get("end") or 0) if allow_quotes else 0,
            "confidence": float(conf_val) if conf_val is not None else None,
        })
    return {
        "id": item.get("id"),
        "record_id": item.get("record_id") or "",
        "case_id": (item.get("case_key") or "unknown") if allow_quotes else "[REDACTED]",
        "customer_id": (item.get("customer_key") or "unknown") if allow_quotes else "[REDACTED]",
        "channel": item.get("channel") or "unknown",
        "site": item.get("site") or "unknown",
        "product_id": item.get("product_id") or "unknown",
        "event_time": item.get("event_time") or "",
        "author_role": item.get("author_role") or "unknown",
        "attribution_type": item.get("attribution_type") or "customer_attributed",
        "label_stage": "reviewed" if item.get("review_status") in {"approved", "rejected"} else "draft",
        "review_status": item.get("review_status") or "pending",
        "label_version": item.get("label_version") or "",
        "needs_review": bool(item.get("needs_review") or item.get("priority_flags")),
        "uncertainty_reason": item.get("needs_review_reason") or item.get("uncertainty_reason") or "",
        "priority_flag": bool(item.get("priority_flags")),
        "priority_keywords": item.get("priority_flags") or [],
        "aspects": aspects,
        "text_preview": display_text[:180],
        "full_text": display_text,
        "passage_anchor": item.get("passage_anchor") or "",
        "handling": (handling or {}).get(item.get("record_id") or ""),
        "unanalyzed": bool(item.get("is_oversized") or item.get("status") == "quarantined"),
    }


def _has_active_filters(params):
    if not params:
        return False
    for key in ("period", "site", "channel", "product_id", "theme_id", "sentiment"):
        val = (params.get(key) or ["all"])[0].strip().lower()
        if val not in ("", "all"):
            return True
    if (params.get("priority_only") or ["false"])[0].strip().lower() in {"1", "true", "yes"}:
        return True
    if (params.get("q") or [""])[0].strip():
        return True
    return False


def build_overview_payload(store, role, params=None, only_ids=None):
    """`only_ids` narrows the counts to those items; the assistant uses it for one channel, site or product."""
    params = params or {}
    has_filters = _has_active_filters(params) or only_ids is not None

    def narrow(items):
        kept = _filter_items(items, params, role=role)
        return kept if only_ids is None else [i for i in kept if i["id"] in only_ids]

    # One read serves the whole screen. Text is only needed to search in it.
    counted = store.list_items_light(role=role, redact=False, with_text=_searches_text(params, role))
    visible = counted if _is_privileged(role) else [
        {
            **i,
            "customer_key": "[REDACTED]" if known_key(i["customer_key"]) else "",
            "case_key": "[REDACTED]" if known_key(i["case_key"]) else "",
        }
        for i in counted
    ]
    all_accepted = [i for i in visible if i["status"] == "accepted"]
    all_quarantined = [i for i in visible if i["status"] == "quarantined"]
    summary = store.get_summary(
        role=role,
        view_mode="shared",
        items=counted,
        filter_fn=narrow if has_filters else None,
    )
    accepted_raw = narrow(all_accepted) if has_filters else all_accepted
    spam_items_count = sum(1 for i in accepted_raw if is_spam_item(i))
    accepted = [i for i in accepted_raw if not is_spam_item(i)]
    quarantined = narrow(all_quarantined) if has_filters else all_quarantined
    raw_units = summary.get("units") or {}
    if "spam_items" in raw_units:
        spam_items_count = int(raw_units.get("spam_items") or 0)
    review_counts = summary.get("review_counts") or {}
    disclosure = summary.get("disclosure") or {}
    manifest = summary.get("manifest") or {}

    reviewed_items = sum(1 for i in accepted if i.get("review_status") in {"approved", "rejected"})
    unanalyzed_items = sum(1 for i in accepted if i.get("is_oversized")) + len(quarantined)
    analyzed_items = max(0, len(accepted) - sum(1 for i in accepted if i.get("is_oversized")))
    item_count = int(raw_units["items"] if "items" in raw_units else len(accepted))
    known_case_count = int(raw_units.get("cases") or 0)
    known_customer_count = int(raw_units.get("known_customers") or 0)
    unreviewed_items = int(
        review_counts["pending"]
        if "pending" in review_counts
        else sum(1 for i in accepted if i.get("review_status") == "pending")
    )
    needs_review_items = int(
        review_counts["needs_review"]
        if "needs_review" in review_counts
        else sum(
            1
            for i in accepted
            if i.get("review_status") == "pending" and (i.get("needs_review") or i.get("priority_flags"))
        )
    )
    priority_flagged_items = int(summary.get("priority_count") or 0)
    reviewed_coverage_pct = round((reviewed_items / item_count) * 100, 1) if item_count > 0 else 0.0

    sentiment_overview = {"positive": 0, "neutral": 0, "mixed": 0, "negative": 0}
    aspect_sentiment_overview = {"positive": 0, "neutral": 0, "mixed": 0, "negative": 0}
    channel_counts = {}
    site_buckets = {}
    period_sent = {}
    for it in accepted:
        s = (it.get("sentiment_hint") or "neutral").lower()
        if s in sentiment_overview:
            sentiment_overview[s] += 1
        asp_map = it.get("aspect_sentiments") or {}
        for tname in it.get("themes") or []:
            as_val = (asp_map.get(tname) or s or "neutral").strip().lower()
            if as_val not in aspect_sentiment_overview:
                as_val = "neutral"
            aspect_sentiment_overview[as_val] += 1
        ch = (it.get("channel") or "Chưa rõ").strip() or "Chưa rõ"
        channel_counts[ch] = channel_counts.get(ch, 0) + 1
        site_name = (it.get("site") or "Chưa rõ").strip() or "Chưa rõ"
        sb = site_buckets.setdefault(site_name, {"site": site_name, "total": 0, "positive": 0, "neutral": 0, "mixed": 0, "negative": 0, "custs": set()})
        sb["total"] += 1
        if s in sb:
            sb[s] += 1
        if known_key(it.get("customer_key")):
            sb["custs"].add(known_key(it["customer_key"]))
        per = parse_event_period(it.get("event_time"))
        if per is not None:
            ps = period_sent.setdefault(per, {"positive": 0, "negative": 0})
            if s == "positive":
                ps["positive"] += 1
            elif s == "negative":
                ps["negative"] += 1

    regional_sentiment = [
        {
            "site": v["site"],
            "total": v["total"],
            "positive": v["positive"],
            "neutral": v["neutral"],
            "mixed": v["mixed"],
            "negative": v["negative"],
        }
        for v in sorted(site_buckets.values(), key=lambda x: -x["total"])
        if len(v["custs"]) >= 5 or v["site"] == "Chưa rõ"
    ]
    trends_raw = summary.get("trends") or {}
    trend_series = _build_trend_series(summary, period_sent)

    # The month before is outside a period filter, so the comparison reads the same data without that filter.
    period = (params.get("period") or ["all"])[0].strip()
    comparison_items, comparison_series = accepted, trend_series
    if period not in ("", "all"):
        wide_params = {k: v for k, v in params.items() if k != "period"}
        comparison_items = [i for i in _filter_items(all_accepted, wide_params, role=role) if not is_spam_item(i)]
        wide_summary = store.get_summary(
            role=role,
            view_mode="shared",
            items=counted,
            filter_fn=(lambda items: _filter_items(items, wide_params, role=role)) if _has_active_filters(wide_params) else None,
        )
        comparison_series = _build_trend_series(wide_summary, {})
    month_comparison = _month_comparison(comparison_items, comparison_series, period)

    handled = handling_by_record(store)
    priority_unassigned_items = max(
        0, priority_flagged_items - sum(1 for i in accepted if i.get("priority_flags") and i.get("record_id") in handled)
    )
    unknown_event_time_items = int(
        (trends_raw.get("unknown_date_excluded") if isinstance(trends_raw, dict) else 0)
        or raw_units.get("unknown_event_dates")
        or 0
    )

    # Detect missing schemas -> "unavailable"
    present_schemas = {i.get("schema_name") for i in accepted}
    expected_schemas = {"service_case_feedback", "curated_correspondence", "survey_response"}
    missing_sources = sorted(expected_schemas - present_schemas)

    themes_out = []
    for t in summary.get("themes") or []:
        tname = t.get("theme_name") or ""
        if tname == SPAM_THEME:
            continue
        suppressed = bool(t.get("suppressed"))
        themes_out.append({
            "theme_id": tname,
            "theme_label": THEME_LABELS_VI.get(tname, tname),
            "item_count": None if suppressed else int(t.get("count") or 0),
            "case_count": None if suppressed else int(t.get("distinct_cases") or 0),
            "customer_count": None if suppressed else int(t.get("distinct_customers") or 0),
            "item_share_pct": None if suppressed else float(t.get("share_pct") or 0.0),
            "sentiment_breakdown": None if suppressed else (t.get("sentiment_breakdown") or {}),
            "suppressed": suppressed,
            "display": "[SUPPRESSED <5 KH]" if suppressed else str(t.get("count") or 0),
        })

    nps_info = summary.get("nps")
    csat_info = summary.get("csat") or {}
    nps_is_dict = isinstance(nps_info, dict)
    nps_available = bool(nps_info.get("available")) if nps_is_dict else (nps_info is not None)
    nps_score = nps_info.get("score") if nps_is_dict else nps_info
    nps_valid_resp = int((nps_info.get("valid_responses") if nps_is_dict else 0) or summary.get("rating_count") or 0)
    nps_out = nps_info if nps_is_dict else {"available": nps_available, "score": nps_score, "valid_responses": nps_valid_resp}
    return {
        "role": canonical_role(role),
        "synthetic_notice": True,
        "synthetic_banner": "Dữ liệu mẫu tổng hợp (Synthetic) phục vụ kiểm thử RFP — không phải dữ liệu vận hành thật của Song Nhật.",
        "batch_meta": {
            "batch_id": f"batches:{manifest.get('batches', 0)}",
            "source_version": "csv_utf8_3_schemas",
            "taxonomy_version": "taxonomy_v0.1",
            "model_version": "deterministic_rules_plus_guarded_ai",
        },
        "coverage": {
            "analyzed_items": analyzed_items,
            "reviewed_items": reviewed_items,
            "unanalyzed_items": unanalyzed_items,
            "quarantined_items": len(quarantined),
            "unknown_date_items": int(raw_units.get("unknown_event_dates") or 0),
            "missing_sources": missing_sources,
            "coverage_status": "unavailable" if missing_sources else "complete",
        },
        "missing_sources": missing_sources,
        "disclosure": disclosure,
        "units": {
            "item_count": item_count,
            "known_case_count": known_case_count,
            "known_customer_count": known_customer_count,
            "reviewed_items": reviewed_items,
            "reviewed_coverage_pct": reviewed_coverage_pct,
            "valid_feedback_items": item_count,
            "distinct_cases": known_case_count,
            "known_customers": known_customer_count,
            "needs_review_items": needs_review_items,
            "unreviewed_items": unreviewed_items,
            "priority_flagged_items": priority_flagged_items,
            "priority_unassigned_items": priority_unassigned_items,
            "unknown_event_time_items": unknown_event_time_items,
            "total_aspect_labels": sum(len(i.get("themes") or []) for i in accepted),
            "spam_items": spam_items_count,
        },
        "sentiment_overview": sentiment_overview,
        "aspect_sentiment_overview": aspect_sentiment_overview,
        "channel_counts": channel_counts,
        "regional_sentiment": regional_sentiment,
        "themes": themes_out,
        "theme_metrics": themes_out,
        "nps": nps_out,
        "survey_nps": {
            "available": nps_available,
            "nps_score": nps_score,
            "valid_responses": nps_valid_resp,
            "promoters": int((summary.get("nps_breakdown") or {}).get("promoters") or 0),
            "passives": int((summary.get("nps_breakdown") or {}).get("passives") or 0),
            "detractors": int((summary.get("nps_breakdown") or {}).get("detractors") or 0),
        },
        "csat": csat_info,
        "action_review": store.action_review_summary(),
        "trends": trends_raw,
        "trend_series": trend_series,
        "month_comparison": month_comparison,
        "trend_unit": (trends_raw.get("granularity") if isinstance(trends_raw, dict) else None) or "month",
        "filter_options": {
            "periods": sorted({p for p in (parse_event_period(i.get("event_time")) for i in all_accepted) if p is not None}),
            "channels": sorted({i.get("channel") or "unknown" for i in all_accepted}),
            "sites": sorted({i.get("site") or "unknown" for i in all_accepted}),
            "products": sorted({i.get("product_id") or "unknown" for i in all_accepted}),
        },
    }


def build_explorer_payload(store, role, params):
    accepted = [
        i for i in store.list_items_light(role=role, with_text=_searches_text(params, role)) if i["status"] == "accepted"
    ]
    hide_spam = (params.get("hide_spam") or ["true"])[0].strip().lower() not in {"0", "false", "no", "off"}
    explicit_spam_theme = (params.get("theme_id") or [""])[0].strip().lower() == SPAM_THEME
    if hide_spam and not explicit_spam_theme:
        accepted = [i for i in accepted if not is_spam_item(i)]
    filtered = _filter_items(accepted, params, role=role)
    handled = handling_by_record(store)
    handling = (params.get("handling") or ["all"])[0].strip().lower()
    if handling in {"unassigned", "open", "done"}:
        filtered = [
            i for i in filtered if (handled.get(i.get("record_id")) or {"state": "unassigned"})["state"] == handling
        ]
    page = max(1, int((params.get("page") or ["1"])[0]))
    page_size = max(1, min(100, int((params.get("page_size") or ["20"])[0])))
    start = (page - 1) * page_size
    slice_items = filtered[start : start + page_size]
    return {
        "total": len(filtered),
        "page": page,
        "page_size": page_size,
        "synthetic_notice": True,
        "items": [_serialize_frontend_item(i, role, handled) for i in store.get_items([i["id"] for i in slice_items], role)],
    }


def build_item_payload(store, role, record_id):
    item = store.find_accepted_item(record_id, role=role)
    if item:
        return _serialize_frontend_item(item, role, handling_by_record(store))
    raise KeyError(f"Không tìm thấy hồ sơ '{record_id}' trong phạm vi quyền hiện tại.")


# Among queued items, the kinds that were most often wrong come first.
_REVIEW_ORDER = {"many_themes": 0, "model_disagrees": 1, "weak_sentiment": 2, "random_check": 3}


def build_review_queue_payload(store, role, params):
    current = store.list_items_light(role=role, with_text=_searches_text(params, role))
    accepted = [i for i in current if i["status"] == "accepted"]
    every_item = accepted
    hide_spam = (params.get("hide_spam") or ["true"])[0].strip().lower() not in {"0", "false", "no", "off"}
    if hide_spam:
        accepted = [i for i in accepted if not is_spam_item(i)]
    quarantined = [i for i in current if i["status"] == "quarantined"]
    mode = (params.get("mode") or ["needs_review"])[0]
    limit = max(1, min(100, int((params.get("limit") or ["25"])[0])))
    if mode == "unanalyzed":
        matching = [i for i in accepted if i.get("is_oversized")] + quarantined
    elif mode in {"unreviewed", "all_pending"}:
        matching = [i for i in accepted if i.get("review_status") == "pending"]
    else:
        matching = [
            i
            for i in accepted
            if i.get("review_status") == "pending" and (i.get("needs_review") or i.get("priority_flags"))
        ]
    matching.sort(key=lambda i: (i.get("event_time") or "", int(i.get("id") or 0)), reverse=True)
    matching.sort(key=lambda i: (0 if i.get("priority_flags") else 1, 0 if i.get("needs_review") else 1,
                                 _REVIEW_ORDER.get(i.get("needs_review_reason") or "", 4)))
    # Search and the priority switch narrow the list only; total_matching stays the size of the whole
    # queue. _filter_items lets analysts search by record id only, never by hidden content.
    filtered = _filter_items(
        matching, {k: params[k] for k in ("q", "priority_only") if k in params}, role=role
    )
    record = (params.get("record") or [""])[0].strip()
    if record:  # one item opened from another screen, queued or not
        filtered = [i for i in every_item if str(i.get("record_id")) == record]
    random_checked = [
        i for i in accepted
        if i.get("needs_review_reason") == "random_check" and i.get("review_status") in {"approved", "rejected"}
    ]
    page_count = max(1, -(-len(filtered) // limit))
    page = min(max(1, int((params.get("page") or ["1"])[0])), page_count)
    start = (page - 1) * limit
    return {
        "total_matching": len(matching),
        "filtered_total": len(filtered),
        "page": page,
        "page_count": page_count,
        "unreviewed_total": sum(1 for i in accepted if i.get("review_status") == "pending"),
        "priority_total": sum(1 for i in matching if i.get("priority_flags")),
        "unanalyzed_total": sum(1 for i in accepted if i.get("is_oversized")) + len(quarantined),
        "random_check": {
            "checked": len(random_checked),
            "wrong": sum(1 for i in random_checked if i.get("override_at") or i.get("review_status") == "rejected"),
        },
        "synthetic_notice": True,
        "items": [
            _serialize_frontend_item(i, role)
            for i in store.get_items([i["id"] for i in filtered[start : start + limit]], role)
        ],
    }


def build_intake_payload(store, role):
    counted = store.list_items_light(role=role, redact=False)
    summary = store.get_summary(role=role, view_mode="shared", items=counted)
    accepted = [i for i in counted if i["status"] == "accepted"]
    quarantined = [i for i in counted if i["status"] == "quarantined"]
    shown_errors = store.get_items([i["id"] for i in quarantined[:50]], role)
    present_schemas = {i.get("schema_name") for i in accepted}
    expected_schemas = ["service_case_feedback", "curated_correspondence", "survey_response"]
    missing = [s for s in expected_schemas if s not in present_schemas]
    manifest = summary.get("manifest") or {}
    recent_batches = summary.get("recent_batches") or []
    reconciliation = [
        {
            "batch_id": b.get("batch_id") or "",
            "source_file": f"{b.get('source_name') or 'csv'} ({b.get('schema_name') or ''})",
            "schema_name": b.get("schema_name") or "",
            "rows_expected": int(b.get("received") or 0),
            "rows_accepted": int(b.get("accepted") or 0),
            "rows_quarantined": int(b.get("quarantined") or 0),
            "created_at": b.get("created_at") or "",
        }
        for b in recent_batches
    ]
    quarantine_rows = [
        {
            "_source_file": q.get("schema_name") or q.get("channel") or "csv",
            "record_id": q.get("record_id") or "",
            "quarantine_reason": q.get("quarantine_reason") or "Không hợp lệ",
            "reason": q.get("quarantine_reason") or "Không hợp lệ",
            "text": q.get("text") or "",
        }
        for q in shown_errors
    ]
    usable = [i for i in accepted if not is_spam_item(i)]
    pipeline = {
        "received": len(accepted) + len(quarantined),
        "valid": len(accepted),
        "errors": len(quarantined),
        "spam": len(accepted) - len(usable),
        "usable": len(usable),
        "labelled": sum(1 for i in usable if i.get("themes")),
        "reviewed": sum(1 for i in usable if i.get("review_status") in {"approved", "rejected"}),
        # Same rule as the review queue and the overview.
        "needs_review": sum(
            1
            for i in usable
            if i.get("review_status") == "pending" and (i.get("needs_review") or i.get("priority_flags"))
        ),
    }
    return {
        "synthetic_notice": True,
        "manifest": manifest,
        "missing_sources": missing,
        "coverage_status": "unavailable" if missing else "complete",
        "coverage": {
            "batch_id": f"{int(manifest.get('batches') or len(recent_batches))} lô dữ liệu",
            "reconciliation": reconciliation,
        },
        "pipeline": pipeline,
        "quarantine_rows": quarantine_rows,
        "quarantine_count": len(quarantined),
        "unanalyzed_items": [_serialize_frontend_item(i, role) for i in shown_errors[:30]],
        "quarantined_count": len(quarantined),
        "csv_guides": csv_guides(),
        "google_sheet_sync_enabled": bool(
            external_calls_allowed()
            and os.environ.get("VOC_GOOGLE_SHEET_SYNC_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}
        ),
    }


def build_reports_payload(store, role):
    raw_reports = store.list_reports(role=role)
    reports = []
    for r in raw_reports:
        rc = dict(r)
        rc.setdefault("report_id", str(r.get("id") or ""))
        rc.setdefault("named_owner", r.get("owner") or r.get("approved_by") or "Chưa gán")
        rc.setdefault("snapshot_id", r.get("created_at") or "")
        reports.append(rc)

    latest_bundle = None
    if reports:
        r0 = reports[0]
        ov = build_overview_payload(store, role)
        raw_claims = report_claims(r0.get("structured"))
        claims_out = [
            {
                "claim_id": cl["claim_id"],
                "statement": cl["text"],
                "evidence_ref": (cl["evidence"] or [""])[0],
                "theme_label": THEME_LABELS_VI.get(cl["theme_name"], cl["theme_name"] or "Tổng hợp"),
            }
            for cl in raw_claims
        ]
        latest_bundle = {
            "report_id": r0.get("id"),
            "snapshot_id": r0.get("snapshot_id") or r0.get("created_at") or "",
            "units": ov["units"],
            "survey_nps": ov["survey_nps"],
            "claims": claims_out,
        }

    return {
        "synthetic_notice": True,
        "allowed_states": ["draft", "under_review", "approved", "rejected", "superseded"],
        "latest_bundle": latest_bundle,
        "reports": reports,
    }


RFP_EXCLUSIONS = [
    {"code": "EX-01", "title": "Không tự động gửi tin nhắn hoặc email trả lời khách hàng"},
    {"code": "EX-02", "title": "Không ghi ngược dữ liệu vào hệ thống CRM / ERP nguồn"},
    {"code": "EX-03", "title": "Không tự động gộp hồ sơ khách hàng thiếu mã định danh"},
    {"code": "EX-04", "title": "Không tự kết luận nguyên nhân gốc rễ sự cố kỹ thuật"},
    {"code": "EX-05", "title": "Không tư vấn kỹ thuật hoặc hướng dẫn sửa chữa thiết bị"},
    {"code": "EX-06", "title": "Không chấm điểm, xếp hạng hay đánh giá KPI nhân viên"},
]


def build_governance_payload(store, role):
    is_priv = _is_privileged(role)
    taxonomy_rows = []
    for t in load_taxonomy(store.config_dir):
        row = dict(t)
        row["theme_label_vi"] = THEME_LABELS_VI.get(t.get("theme_name") or "", t.get("theme_name") or "")
        taxonomy_rows.append(row)
    audit_logs = store.list_audit_logs(limit=60) if is_priv else []
    audit_trail = [
        {
            "corrected_at": log.get("ts") or "",
            "record_id": f"{log.get('target_type') or ''}:{log.get('target_id') or ''}".strip(":"),
            "reviewer": log.get("actor_username") or "",
            "reason": f"{log.get('action') or ''} {log.get('detail') or ''}".strip(),
        }
        for log in audit_logs
    ]
    return {
        "synthetic_notice": True,
        "exclusions": RFP_EXCLUSIONS,
        "taxonomy": taxonomy_rows,
        "priority_rules": load_priority_rules(store.config_dir),
        "compliance": get_compliance_report(),
        "audit_logs": audit_logs,
        "audit_trail": audit_trail,
        "invalidations": store.list_invalidations(limit=40) if is_priv else [],
        "tombstones": (store.get_operations_snapshot() or {}).get("tombstones", [])[:40] if (is_priv and hasattr(store, "get_operations_snapshot")) else [],
        "ai_config": public_ai_config(load_ai_config(store.config_dir)),
    }


def _extract_export_counts(summary):
    s = summary or {}
    units = s.get("units") or {}
    manifest = s.get("manifest") or {}
    review_counts = s.get("review_counts") or {}
    counts = s.get("counts") or {}
    return {
        "valid_items": int(units["items"] if "items" in units else counts.get("valid_items", 0)),
        "distinct_cases": int(units["cases"] if "cases" in units else counts.get("distinct_cases", 0)),
        "distinct_customers": int(units["known_customers"] if "known_customers" in units else counts.get("distinct_customers", 0)),
        "needs_review": int(review_counts["needs_review"] if "needs_review" in review_counts else counts.get("needs_review", 0)),
        "priority_flagged": int(s["priority_count"] if "priority_count" in s else counts.get("priority_flagged", 0)),
        "unanalyzed": int(manifest["unanalyzed"] if "unanalyzed" in manifest else counts.get("unanalyzed", 0)),
        "quarantined": int(manifest["quarantined"] if "quarantined" in manifest else counts.get("quarantined", 0)),
    }


def render_report_csv(report, summary, redact_contact=True):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["section", "key", "value", "note"])
    status_val = report.get("status") or "draft"
    w.writerow(["meta", "report_id", report.get("id"), f"status={status_val}"])
    if status_val != "approved":
        w.writerow(["meta", "approval_warning", status_val, "CHUA PHE DUYET - CHI DUNG NOI BO"])
    if report.get("created_by"):
        w.writerow(["meta", "created_by", report.get("created_by"), report.get("created_by_role") or ""])
    if report.get("approved_by"):
        note_app = "tu duyet (self_approved)" if report.get("self_approved") else (report.get("approved_at") or "")
        w.writerow(["meta", "approved_by", report.get("approved_by"), note_app])
    w.writerow(["meta", "notice", "synthetic_data", "Du lieu tong hop, khong nhung thong tin lien he"])
    counts = _extract_export_counts(summary)
    for k in ("valid_items", "distinct_cases", "distinct_customers", "needs_review", "priority_flagged", "unanalyzed", "quarantined"):
        w.writerow(["counts", k, counts.get(k, 0), "deterministic_sql"])
    for th in (summary or {}).get("themes") or []:
        tname = th.get("theme_name") or ""
        if tname == SPAM_THEME:
            continue
        if th.get("suppressed"):
            w.writerow(["theme", tname, "[SUPPRESSED]", "SEC 04 <5 customers"])
        else:
            w.writerow(["theme", tname, th.get("count", 0), f"share_pct={th.get('share_pct', 0)}"])
    for cl in report_claims(report.get("structured")):
        txt = mask_pii(cl["text"]) if redact_contact else cl["text"]
        note = "evidence=" + (" ".join(cl["evidence"]) or "aggregate")
        if cl["counter"]:
            note += "; counter_evidence=" + " ".join(cl["counter"])
        w.writerow(["claim", cl["claim_id"], txt, note])
    return buf.getvalue().encode("utf-8-sig")


def render_report_markdown(report, summary, redact_contact=True):
    counts = _extract_export_counts(summary)
    status_val = report.get("status") or "draft"
    lines = [
        f"# Báo cáo VoC #{report.get('id')} — {report.get('title')}",
        "",
        f"- **Trạng thái:** `{status_val}`"
        + (" *(CHƯA PHÊ DUYỆT — chỉ dùng nội bộ)*" if status_val != "approved" else ""),
        *(
            [f"- **Người tạo:** `{report.get('created_by')}`"]
            if report.get("created_by")
            else []
        ),
        *(
            [
                f"- **Người duyệt:** `{report.get('approved_by')}`"
                + (" *(tự duyệt)*" if report.get("self_approved") else "")
            ]
            if report.get("approved_by")
            else []
        ),
        "- **Lưu ý:** Dữ liệu mẫu tổng hợp (Synthetic). Không nhúng thông tin liên hệ cá nhân (DEL 03 / SEC 04).",
        "",
        "## 1. Số liệu xác định (DAT 06 / INS 04)",
        f"- Phản hồi hợp lệ: **{counts.get('valid_items', 0)}**",
        f"- Vụ việc riêng biệt: **{counts.get('distinct_cases', 0)}**",
        f"- Khách hàng định danh: **{counts.get('distinct_customers', 0)}**",
        f"- Chờ duyệt / Ưu tiên: **{counts.get('needs_review', 0)}** / **{counts.get('priority_flagged', 0)}**",
        "",
        "## 2. Chủ đề (SEC 04)",
    ]
    for th in (summary or {}).get("themes") or []:
        if th.get("theme_name") == SPAM_THEME:
            continue
        if th.get("suppressed"):
            lines.append(f"- `{th.get('theme_name')}`: **[SUPPRESSED <5 khách hàng]**")
        else:
            lines.append(f"- `{th.get('theme_name')}`: {th.get('count', 0)} ({th.get('share_pct', 0)}%)")
    lines.append("")
    lines.append("## 3. Trích dẫn & Khẳng định (INS 02)")
    for cl in report_claims(report.get("structured")):
        txt = mask_pii(cl["text"]) if redact_contact else cl["text"]
        lines.append(f"- **{cl['claim_id']}** {txt}")
        lines.append("  - Bằng chứng: " + (", ".join(f"`{r}`" for r in cl["evidence"]) or "chỉ có số liệu tổng hợp"))
        if cl["counter"]:
            lines.append("  - Ý kiến ngược lại: " + ", ".join(f"`{r}`" for r in cl["counter"]))
    return "\n".join(lines).encode("utf-8")
