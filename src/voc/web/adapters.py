"""Adapters bridging Core B (VocStore) payloads to Frontend A's React 19 TypeScript contracts."""
import csv
import io

from ..ai_client import load_ai_config, public_ai_config
from ..compliance import get_compliance_report
from ..pii import mask_pii
from ..rules import load_priority_rules, load_taxonomy

THEME_LABELS_VI = {
    "response_time": "Thời gian phản hồi",
    "quotation_clarity": "Độ rõ ràng báo giá",
    "delivery_communication": "Trao đổi giao hàng & tiến độ",
    "product_documentation": "Tài liệu kỹ thuật sản phẩm",
    "service_coordination": "Điều phối dịch vụ & kỹ thuật",
    "reported_product_concern": "Phản ánh về sản phẩm / thiết bị",
}


def canonical_role(role):
    r = (role or "analyst").strip().lower()
    if r == "admin":
        return "administrator"
    if r in {"analyst", "reviewer", "administrator"}:
        return r
    return "analyst"


def _is_privileged(role):
    return canonical_role(role) in {"reviewer", "administrator"}


def _filter_items(items, params):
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
        if site not in ("", "all") and (item.get("site") or "") != site:
            continue
        if channel not in ("", "all") and (item.get("channel") or "") != channel:
            continue
        if product_id not in ("", "all") and (item.get("product_id") or "") != product_id:
            continue
        if theme_id not in ("", "all") and theme_id not in (item.get("themes") or []):
            continue
        if sentiment not in ("", "all"):
            asp = item.get("aspect_sentiments") or {}
            item_sent = (item.get("sentiment_hint") or "neutral").lower()
            if sentiment != item_sent and sentiment not in [str(v).lower() for v in asp.values()]:
                continue
        if priority_only and not (item.get("priority_flags") or []):
            continue
        if q:
            hay = " ".join([
                str(item.get("record_id") or ""),
                str(item.get("case_key") or ""),
                str(item.get("customer_key") or ""),
                str(item.get("text") or ""),
                " ".join(item.get("themes") or []),
            ]).lower()
            if q not in hay:
                continue
        out.append(item)
    return out


def _serialize_frontend_item(item, role):
    allow_quotes = _is_privileged(role)
    raw_text = item.get("text") or ""
    display_text = mask_pii(raw_text) if allow_quotes else "[SEC 04: Nội dung chi tiết cần quyền Reviewer hoặc Administrator]"
    asp_map = item.get("aspect_sentiments") or {}
    spans = item.get("evidence_spans") or {}
    aspects = []
    for t in item.get("themes") or []:
        sp = spans.get(t) or {}
        aspects.append({
            "theme_id": t,
            "theme_label": THEME_LABELS_VI.get(t, t),
            "sentiment": asp_map.get(t) or item.get("sentiment_hint") or "neutral",
            "evidence_span": sp.get("span") or "",
            "span_start": int(sp.get("start") or 0),
            "span_end": int(sp.get("end") or 0),
            "confidence": float(sp.get("confidence") or 0.85),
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
        "needs_review": bool(item.get("review_status") == "pending" or item.get("needs_review")),
        "uncertainty_reason": item.get("uncertainty_reason") or "",
        "priority_flag": bool(item.get("priority_flags")),
        "priority_keywords": item.get("priority_flags") or [],
        "aspects": aspects,
        "text_preview": display_text[:180],
        "full_text": display_text,
        "passage_anchor": item.get("passage_anchor") or "",
        "unanalyzed": bool(item.get("is_oversized") or item.get("status") == "quarantined"),
    }


def build_overview_payload(store, role, params=None):
    params = params or {}
    summary = store.get_summary(role=role, view_mode="shared")
    accepted = store.list_items(status="accepted", role=role)
    quarantined = store.list_items(status="quarantined", role=role)
    raw_units = summary.get("units") or {}
    review_counts = summary.get("review_counts") or {}
    disclosure = summary.get("disclosure") or {}
    manifest = summary.get("manifest") or {}

    reviewed_items = sum(1 for i in accepted if i.get("review_status") in {"approved", "rejected"})
    unanalyzed_items = sum(1 for i in accepted if i.get("is_oversized")) + len(quarantined)
    analyzed_items = max(0, len(accepted) - sum(1 for i in accepted if i.get("is_oversized")))
    item_count = int(raw_units.get("items") or len(accepted) or 0)
    known_case_count = int(raw_units.get("cases") or 0)
    known_customer_count = int(raw_units.get("known_customers") or 0)
    needs_review_items = int(review_counts.get("needs_review") or 0)
    priority_flagged_items = int(summary.get("priority_count") or 0)
    reviewed_coverage_pct = round((reviewed_items / item_count) * 100, 1) if item_count > 0 else 0.0

    sentiment_overview = {"positive": 0, "neutral": 0, "mixed": 0, "negative": 0}
    for it in accepted:
        s = (it.get("sentiment_hint") or "neutral").lower()
        if s in sentiment_overview:
            sentiment_overview[s] += 1

    # Detect missing schemas -> "unavailable"
    present_schemas = {i.get("schema_name") for i in accepted}
    expected_schemas = {"service_case_feedback", "curated_correspondence", "survey_response"}
    missing_sources = sorted(expected_schemas - present_schemas)

    themes_out = []
    for t in summary.get("themes") or []:
        tname = t.get("theme_name") or ""
        suppressed = bool(t.get("suppressed"))
        themes_out.append({
            "theme_id": tname,
            "theme_label": THEME_LABELS_VI.get(tname, tname),
            "item_count": None if suppressed else int(t.get("count") or 0),
            "case_count": None if suppressed else int(t.get("distinct_customers") or 0),
            "item_share_pct": None if suppressed else float(t.get("share_pct") or 0.0),
            "sentiment_breakdown": None if suppressed else (t.get("sentiment_breakdown") or {}),
            "suppressed": suppressed,
            "display": "[SUPPRESSED <5 KH]" if suppressed else str(t.get("count") or 0),
        })

    nps_info = summary.get("nps") or {}
    csat_info = summary.get("csat") or {}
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
            "reviewed_coverage_pct": reviewed_coverage_pct,
            "valid_feedback_items": item_count,
            "distinct_cases": known_case_count,
            "known_customers": known_customer_count,
            "needs_review_items": needs_review_items,
            "priority_flagged_items": priority_flagged_items,
            "total_aspect_labels": sum(len(i.get("themes") or []) for i in accepted),
        },
        "sentiment_overview": sentiment_overview,
        "themes": themes_out,
        "theme_metrics": themes_out,
        "nps": nps_info,
        "survey_nps": {
            "available": bool(nps_info.get("available")),
            "nps_score": nps_info.get("score"),
            "valid_responses": int(nps_info.get("valid_responses") or summary.get("rating_count") or 0),
            "promoters": int((summary.get("nps_breakdown") or {}).get("promoters") or 0),
            "passives": int((summary.get("nps_breakdown") or {}).get("passives") or 0),
            "detractors": int((summary.get("nps_breakdown") or {}).get("detractors") or 0),
        },
        "csat": csat_info,
        "trends": summary.get("trends") or [],
        "filter_options": {
            "periods": sorted({(i.get("event_time") or "")[:7] for i in accepted if len(i.get("event_time") or "") >= 7}),
            "channels": sorted({i.get("channel") or "unknown" for i in accepted}),
            "sites": sorted({i.get("site") or "unknown" for i in accepted}),
            "products": sorted({i.get("product_id") or "unknown" for i in accepted}),
        },
    }


def build_explorer_payload(store, role, params):
    accepted = store.list_items(status="accepted", role=role)
    filtered = _filter_items(accepted, params)
    page = max(1, int((params.get("page") or ["1"])[0]))
    page_size = max(1, min(100, int((params.get("page_size") or ["20"])[0])))
    start = (page - 1) * page_size
    slice_items = filtered[start : start + page_size]
    return {
        "total": len(filtered),
        "page": page,
        "page_size": page_size,
        "synthetic_notice": True,
        "items": [_serialize_frontend_item(i, role) for i in slice_items],
    }


def build_item_payload(store, role, record_id):
    accepted = store.list_items(status="accepted", role=role)
    for it in accepted:
        if str(it.get("record_id")) == str(record_id) or str(it.get("id")) == str(record_id):
            return _serialize_frontend_item(it, role)
    raise KeyError(f"Không tìm thấy hồ sơ '{record_id}' trong phạm vi quyền hiện tại.")


def build_review_queue_payload(store, role, params):
    accepted = store.list_items(status="accepted", role=role)
    quarantined = store.list_items(status="quarantined", role=role)
    mode = (params.get("mode") or ["needs_review"])[0]
    limit = max(1, min(100, int((params.get("limit") or ["25"])[0])))
    if mode == "unanalyzed":
        matching = [i for i in accepted if i.get("is_oversized")] + quarantined
    else:
        matching = [i for i in accepted if i.get("review_status") == "pending"]
    return {
        "total_matching": len(matching),
        "unanalyzed_total": sum(1 for i in accepted if i.get("is_oversized")) + len(quarantined),
        "synthetic_notice": True,
        "items": [_serialize_frontend_item(i, role) for i in matching[:limit]],
    }


def build_intake_payload(store, role):
    summary = store.get_summary(role=role, view_mode="shared")
    accepted = store.list_items(status="accepted", role=role)
    quarantined = store.list_items(status="quarantined", role=role)
    present_schemas = {i.get("schema_name") for i in accepted}
    expected_schemas = ["service_case_feedback", "curated_correspondence", "survey_response"]
    missing = [s for s in expected_schemas if s not in present_schemas]
    return {
        "synthetic_notice": True,
        "manifest": summary.get("manifest") or {},
        "missing_sources": missing,
        "coverage_status": "unavailable" if missing else "complete",
        "unanalyzed_items": [_serialize_frontend_item(i, role) for i in quarantined[:30]],
        "quarantined_count": len(quarantined),
    }


def build_reports_payload(store, role):
    reports = store.list_reports(role=role)
    return {
        "synthetic_notice": True,
        "allowed_states": ["draft", "under_review", "approved", "rejected", "superseded"],
        "reports": reports,
    }


def build_governance_payload(store, role):
    is_priv = _is_privileged(role)
    return {
        "synthetic_notice": True,
        "taxonomy": load_taxonomy(store.config_dir),
        "priority_rules": load_priority_rules(store.config_dir),
        "compliance": get_compliance_report(),
        "audit_logs": store.list_audit_logs(limit=60) if is_priv else [],
        "invalidations": store.list_invalidations(limit=40) if is_priv else [],
        "tombstones": (store.get_operations_snapshot() or {}).get("tombstones", [])[:40] if (is_priv and hasattr(store, "get_operations_snapshot")) else [],
        "ai_config": public_ai_config(load_ai_config(store.config_dir)),
    }


def render_report_csv(report, summary, redact_contact=True):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["section", "key", "value", "note"])
    w.writerow(["meta", "report_id", report.get("id"), f"status={report.get('status')}"])
    w.writerow(["meta", "notice", "synthetic_data", "Du lieu tong hop, khong nhung thong tin lien he"])
    counts = (summary or {}).get("counts") or {}
    for k in ("valid_items", "distinct_cases", "distinct_customers", "needs_review", "priority_flagged", "unanalyzed", "quarantined"):
        w.writerow(["counts", k, counts.get(k, 0), "deterministic_sql"])
    for th in (summary or {}).get("themes") or []:
        tname = th.get("theme_name") or ""
        if th.get("suppressed"):
            w.writerow(["theme", tname, "[SUPPRESSED]", "SEC 04 <5 customers"])
        else:
            w.writerow(["theme", tname, th.get("count", 0), f"share_pct={th.get('share_pct', 0)}"])
    for cl in (report.get("structured") or {}).get("claims") or []:
        txt = cl.get("text") or cl.get("statement") or ""
        if redact_contact:
            txt = mask_pii(txt)
        w.writerow(["claim", cl.get("evidence_ref") or "aggregate", txt, cl.get("type") or "claim"])
    return buf.getvalue().encode("utf-8-sig")


def render_report_markdown(report, summary, redact_contact=True):
    counts = (summary or {}).get("counts") or {}
    lines = [
        f"# Báo cáo VoC #{report.get('id')} — {report.get('title')}",
        "",
        f"- **Trạng thái:** `{report.get('status')}`",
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
        if th.get("suppressed"):
            lines.append(f"- `{th.get('theme_name')}`: **[SUPPRESSED <5 khách hàng]**")
        else:
            lines.append(f"- `{th.get('theme_name')}`: {th.get('count', 0)} ({th.get('share_pct', 0)}%)")
    lines.append("")
    lines.append("## 3. Trích dẫn & Khẳng định (INS 02)")
    for cl in (report.get("structured") or {}).get("claims") or []:
        txt = cl.get("text") or cl.get("statement") or ""
        if redact_contact:
            txt = mask_pii(txt)
        lines.append(f"- {txt} *(Nguồn: `{cl.get('evidence_ref') or 'aggregate'}`)*")
    return "\n".join(lines).encode("utf-8")
