"""Guarded AI adapter enforcing RFP DAT-03, ANL-04/05/08, INS-04, SEC-03/07/08."""

from __future__ import annotations

import os
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional

from .. import pii, rules

MAX_AI_PASSES = 2
MAX_INPUT_TOKENS = 4000
MAX_OUTPUT_TOKENS = 600
MAX_RECORD_CHARS = 8000

_RFP_EXCLUSION_PATTERNS = [
    (
        re.compile(r"(kpi|chấm điểm nhân viên|đánh giá nhân viên|năng suất nhân viên|xếp hạng nhân viên|employee score)", re.I),
        "SEC-08 / ANL-08",
        "Hệ thống tuân thủ ranh giới RFP (SEC 08, ANL 08): không chấm điểm, xếp hạng hay đánh giá hiệu suất nhân viên.",
    ),
    (
        re.compile(r"(nguyên nhân gốc|nguyên nhân gốc rễ|root cause|tại sao hỏng|chẩn đoán kỹ thuật|cách sửa|sửa chữa thế nào)", re.I),
        "ANL-04 / ANL-08",
        "Hệ thống tuân thủ ranh giới RFP (ANL 04): chỉ ghi nhận nội dung khách hàng phản ánh, không tự kết luận nguyên nhân gốc rễ hay tư vấn kỹ thuật sửa chữa thiết bị.",
    ),
    (
        re.compile(r"(gửi tin nhắn|nhắn tin cho khách|trả lời tự động|email cho khách|ghi ngược crm|write.?back crm)", re.I),
        "SCOPE-EX",
        "Hệ thống tuân thủ ranh giới RFP: không tự động gửi tin nhắn cho khách hàng và không ghi ngược dữ liệu vào CRM.",
    ),
    (
        re.compile(r"(hồ sơ khách hàng 360|customer 360|chân dung khách hàng|dự đoán churn|rời bỏ|ý định mua)", re.I),
        "DAT-04 / ANL-08",
        "Hệ thống tuân thủ ranh giới RFP (DAT 04, ANL 08): không tổng hợp hồ sơ Customer 360, không tự gộp khách hàng và không suy luận churn hay ý định mua.",
    ),
]


def _estimate_tokens(text: str) -> int:
    if not text:
        return 0
    return max(len(text.split()), len(text) // 4)


def list_providers_safe(config_dir: Optional[Path] = None) -> List[Dict[str, Any]]:
    """Return available AI/rule providers without requiring external dependencies."""
    providers: List[Dict[str, Any]] = [
        {
            "id": "deterministic_rules",
            "name": "Bộ luật xác định Song Nhật (Core B)",
            "status": "active",
            "mode": "local",
            "description": "Phân loại từ khóa & quét cờ ưu tiên xác định, luôn chạy độc lập (ANL 05).",
        }
    ]
    hybrid_available = False
    try:
        from . import hybrid_classifier  # noqa: F401
        hybrid_available = True
    except Exception:
        hybrid_available = False

    providers.append(
        {
            "id": "hybrid_vietnamese",
            "name": "Hybrid Classifier (Project A, Guarded)",
            "status": "ready" if hybrid_available else "unavailable",
            "mode": "local",
            "description": "Lớp phân loại bổ sung sau bộ lọc PII/Injection; tự fallback về bộ luật nếu thiếu numpy/model.",
        }
    )
    ext_url = os.environ.get("VOC_AI_API_URL", "").strip()
    providers.append(
        {
            "id": "external_llm",
            "name": "External LLM Provider (PII-Masked)",
            "status": "configured" if ext_url else "offline",
            "mode": "external_masked",
            "description": "Chỉ nhận văn bản đã ẩn PII và đóng khung untrusted data (SEC 03, SEC 07).",
        }
    )
    return providers


def analyze_guarded(
    text: str,
    *,
    config_dir: Optional[Path] = None,
    passes: int = 1,
) -> Dict[str, Any]:
    """Analyze text with PII masking, injection framing, token/pass caps, and independent priority scan."""
    raw_text = text or ""
    masked_text = pii.mask_pii(raw_text)
    injection_detected, injection_hits = pii.detect_prompt_injection(raw_text)
    framed_text = pii.frame_untrusted_text_for_ai(masked_text)

    # ANL 05: Independent deterministic priority scan on full permitted text
    priority_flags_scan, priority_evidence_scan = rules.scan_priority_only(raw_text, config_dir=config_dir)
    det_result = rules.analyze_text(raw_text, config_dir=config_dir)

    est_tokens = _estimate_tokens(masked_text)
    capped_passes = min(max(1, int(passes)), MAX_AI_PASSES)
    token_cap_exceeded = est_tokens > MAX_INPUT_TOKENS or len(raw_text) > MAX_RECORD_CHARS

    # Deterministic fallback / primary result; external/hybrid AI never overrides priority_scan
    ai_used = False
    ai_note = "deterministic_only"
    if not token_cap_exceeded and not injection_detected:
        try:
            from . import hybrid_classifier  # noqa: F401
            ai_note = "guarded_hybrid_ready_deterministic_primary"
        except Exception:
            ai_note = "offline_fallback_deterministic"
    elif injection_detected:
        ai_note = "blocked_prompt_injection_deterministic_fallback"
    elif token_cap_exceeded:
        ai_note = "token_cap_exceeded_deterministic_priority_only"

    combined_priority_flags = priority_flags_scan or det_result.get("priority_flags") or []
    return {
        "masked_text": masked_text,
        "framed_text": framed_text,
        "injection_detected": injection_detected,
        "injection_hits": injection_hits,
        "token_estimate": est_tokens,
        "token_cap_exceeded": token_cap_exceeded,
        "max_input_tokens": MAX_INPUT_TOKENS,
        "max_output_tokens": MAX_OUTPUT_TOKENS,
        "passes_executed": capped_passes,
        "ai_used": ai_used,
        "execution_mode": ai_note,
        "priority_flag": bool(combined_priority_flags),
        "priority_matches": combined_priority_flags,
        "priority_evidence": priority_evidence_scan,
        "themes": det_result.get("themes") or [],
        "aspects": det_result.get("aspect_sentiments") or [],
        "overall_sentiment": det_result.get("sentiment_hint", "neutral"),
        "needs_review": bool(det_result.get("needs_review")) or injection_detected or token_cap_exceeded,
        "uncertainty_reason": det_result.get("needs_review_reason") or (
            "Phát hiện mẫu prompt injection" if injection_detected else (
                "Vượt ngưỡng token/ký tự cho phép (DAT 03)" if token_cap_exceeded else ""
            )
        ),
    }


def build_intelligence_summary_safe(store: Any, role: str) -> Dict[str, Any]:
    """Build permitted-view intelligence summary without Customer 360 (DAT 04 / ANL 08)."""
    summary = store.get_summary(role=role)
    items = store.list_items(role=role, limit=500, offset=0)

    unknown_customer_items = sum(
        1 for it in items if (it.get("customer_id") or "unknown").lower() == "unknown"
    )

    by_product: Dict[str, Dict[str, Any]] = {}
    for it in items:
        pid = it.get("product_id") or "unknown"
        bucket = by_product.setdefault(
            pid,
            {
                "product_id": pid,
                "items": 0,
                "cases": set(),
                "priority_flags": 0,
                "positive": 0,
                "negative": 0,
                "neutral": 0,
                "mixed": 0,
                "themes": Counter(),
            },
        )
        bucket["items"] += 1
        cid = it.get("case_id") or ""
        if cid and cid.lower() != "unknown":
            bucket["cases"].add(cid)
        if it.get("priority_flag"):
            bucket["priority_flags"] += 1
        sent = (it.get("overall_sentiment") or "neutral").lower()
        if sent in ("positive", "negative", "neutral", "mixed"):
            bucket[sent] += 1
        for asp in it.get("aspects") or []:
            tlabel = asp.get("theme_label") or asp.get("theme_id")
            if tlabel:
                bucket["themes"][tlabel] += 1

    product_intelligence = []
    for pid, b in sorted(by_product.items(), key=lambda kv: kv[1]["items"], reverse=True)[:12]:
        top_theme = b["themes"].most_common(1)[0][0] if b["themes"] else "Chưa phân loại"
        product_intelligence.append(
            {
                "product_id": pid,
                "items": b["items"],
                "cases": len(b["cases"]),
                "priority_flags": b["priority_flags"],
                "positive": b["positive"],
                "negative": b["negative"],
                "neutral": b["neutral"],
                "mixed": b["mixed"],
                "top_theme": top_theme,
            }
        )

    smart_alerts: List[Dict[str, str]] = []
    units = summary.get("units") or {}
    review_counts = summary.get("review_counts") or {}
    priority_items_cnt = int(summary.get("priority_count", 0) or 0)
    needs_review_cnt = int(review_counts.get("needs_review", 0) or 0)
    if priority_items_cnt > 0:
        smart_alerts.append(
            {
                "severity": "high",
                "category": "priority",
                "title": f"Có {priority_items_cnt} phản ánh gắn cờ ưu tiên (ANL 05)",
                "detail": "Các phản ánh có từ khóa sự cố/an toàn được giữ cờ độc lập, cần chuyên viên kiểm tra.",
            }
        )
    if needs_review_cnt > 0:
        smart_alerts.append(
            {
                "severity": "medium",
                "category": "review",
                "title": f"{needs_review_cnt} mục đang chờ kiểm duyệt nhãn",
                "detail": "Bao gồm các mục có độ không chắc chắn hoặc vượt giới hạn chủ đề.",
            }
        )
    if summary.get("missing_sources"):
        smart_alerts.append(
            {
                "severity": "medium",
                "category": "coverage",
                "title": "Thiếu nguồn dữ liệu đầu vào (unavailable)",
                "detail": f"Nguồn chưa sẵn sàng: {', '.join(summary['missing_sources'])}.",
            }
        )

    return {
        "extension_label": "Tổng hợp tuân thủ RFP (Core B Deterministic + Guarded AI)",
        "role": role,
        "unknown_customer_items": unknown_customer_items,
        "smart_alerts": smart_alerts,
        "product_intelligence": product_intelligence,
    }


def answer_copilot_safe(store: Any, *, role: str, question: str) -> Dict[str, Any]:
    """Answer Copilot questions strictly from Core B permitted counts & citations."""
    q = (question or "").strip()
    if not q:
        return {
            "answer": "Vui lòng nhập câu hỏi về tổng quan phản hồi, chủ đề, cảm xúc, NPS/CSAT hoặc cờ ưu tiên.",
            "intent": "clarify",
            "needs_clarification": True,
            "suggestions": [
                "Tổng quan số lượng phản hồi và vụ việc hiện tại?",
                "Chủ đề nào được khách hàng phản ánh nhiều nhất?",
                "Có bao nhiêu phản ánh gắn cờ ưu tiên?",
            ],
            "citations": [],
            "grounded_metrics": {},
        }

    inj_detected, _ = pii.detect_prompt_injection(q)
    if inj_detected:
        return {
            "answer": "Yêu cầu bị từ chối do phát hiện mẫu prompt injection (SEC 07). Trợ lý chỉ trả lời từ số liệu tổng hợp được phép.",
            "intent": "blocked_injection",
            "blocked_by_rfp": True,
            "exclusion_code": "SEC-07",
            "citations": [],
            "grounded_metrics": {},
        }

    for pattern, code, msg in _RFP_EXCLUSION_PATTERNS:
        if pattern.search(q):
            return {
                "answer": msg,
                "intent": "blocked_rfp",
                "blocked_by_rfp": True,
                "exclusion_code": code,
                "citations": [],
                "grounded_metrics": {},
            }

    summary = store.get_summary(role=role)
    units = summary.get("units") or {}
    nps = summary.get("nps") or {}
    csat = summary.get("csat") or {}
    themes = summary.get("themes") or []
    items = store.list_items(role=role, limit=50, offset=0)

    # Filter relevant citations conservatively by keyword overlap
    q_tokens = {tok for tok in re.findall(r"[a-z0-9à-ỹ_]{3,}", q.lower())}
    scored: List[tuple[int, Dict[str, Any]]] = []
    for it in items:
        text_low = (it.get("full_text") or "").lower()
        score = sum(1 for t in q_tokens if t in text_low)
        if it.get("priority_flag") and ("ưu tiên" in q.lower() or "an toàn" in q.lower() or "sự cố" in q.lower()):
            score += 3
        scored.append((score, it))
    scored.sort(key=lambda pair: pair[0], reverse=True)

    citations = []
    for _, it in scored[:5]:
        aspects = it.get("aspects") or []
        first_asp = aspects[0] if aspects else {}
        citations.append(
            {
                "record_id": it.get("record_id"),
                "product_id": it.get("product_id"),
                "channel": it.get("channel"),
                "theme_label": first_asp.get("theme_label") or "",
                "sentiment": it.get("overall_sentiment") or "neutral",
                "priority_flag": bool(it.get("priority_flag")),
                "evidence_span": first_asp.get("evidence_span") or "",
                "excerpt": pii.mask_pii((it.get("full_text") or "")[:180]),
            }
        )

    top_themes_str = ", ".join(
        f"{t.get('theme_name')} ({t.get('item_count', 0)} phản hồi)"
        for t in themes[:3]
        if not t.get("suppressed")
    ) or "chưa có chủ đề đủ ngưỡng hiển thị (SEC 04)"

    nps_disp = nps.get("score") if nps.get("available") else "unavailable"
    csat_disp = csat.get("score") if csat.get("available") else "unavailable"
    item_cnt = int(units.get("items", 0) or 0)
    case_cnt = int(units.get("cases", 0) or 0)
    cust_cnt = int(units.get("known_customers", 0) or 0)
    priority_cnt = int(summary.get("priority_count", 0) or 0)
    review_counts = summary.get("review_counts") or {}
    needs_rev_cnt = int(review_counts.get("needs_review", 0) or 0)
    reviewed_cnt = int(review_counts.get("reviewed", 0) or 0)

    answer = (
        f"Theo số liệu xác định trong phạm vi quyền `{role}`: hệ thống ghi nhận "
        f"{item_cnt} phản hồi (items), {case_cnt} vụ việc (cases) "
        f"và {cust_cnt} khách hàng định danh. "
        f"Có {priority_cnt} phản ánh gắn cờ ưu tiên và {needs_rev_cnt} mục chờ kiểm duyệt. "
        f"Các chủ đề khách hàng phản ánh nổi bật gồm: {top_themes_str}. "
        f"Chỉ số khảo sát: NPS = {nps_disp}, CSAT = {csat_disp}."
    )

    chart_spec = None
    if themes:
        visible_themes = [t for t in themes[:6] if not t.get("suppressed")]
        if visible_themes:
            chart_spec = {
                "type": "bar",
                "title": "Phân bố chủ đề khách hàng phản ánh (đã kiểm soát SEC 04)",
                "labels": [t.get("theme_name", "") for t in visible_themes],
                "series": [
                    {
                        "name": "Số phản hồi",
                        "data": [int(t.get("item_count", 0)) for t in visible_themes],
                        "color": "#10B981",
                    }
                ],
            }

    return {
        "answer": answer,
        "intent": "grounded_summary",
        "blocked_by_rfp": False,
        "chart_spec": chart_spec,
        "citations": citations,
        "grounded_metrics": {
            "item_count": item_cnt,
            "known_case_count": case_cnt,
            "known_customer_count": cust_cnt,
            "priority_items": priority_cnt,
            "needs_review_items": needs_rev_cnt,
            "analyzed_count": item_cnt,
            "reviewed_count": reviewed_cnt,
            "nps": nps_disp,
            "csat": csat_disp,
        },
    }
