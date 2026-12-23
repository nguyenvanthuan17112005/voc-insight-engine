"""Guarded AI adapter enforcing RFP DAT-03, ANL-04/05/08, INS-04, SEC-03/07/08."""

from __future__ import annotations

import calendar
import datetime
import hashlib
import math
import os
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .. import pii, rules
from ..auth import EXTERNAL_CALLS_DISABLED_STATUS, external_calls_allowed
from ..counting import is_spam_item, known_key, matches_sentiment
from .direct_answers import MIN_CUSTOMERS, customer_of, question_scope, shorten

MAX_AI_PASSES = 2
MAX_INPUT_TOKENS = 4000
MAX_OUTPUT_TOKENS = 600
MAX_RECORD_CHARS = 8000

_RFP_EXCLUSION_PATTERNS = [
    (
        re.compile(
            r"(kpi(?:\s+nh[aâ]n\s+vi[eê]n)?|ch[aấ]m\s+[đd]i[eể]m\s+(?:nh[aâ]n\s+vi[eê]n|k[yỹ]\s+thu[aậ]t\s+vi[eê]n)"
            r"|[đd][aá]nh\s+gi[aá]\s+(?:nh[aâ]n\s+vi[eê]n|k[yỹ]\s+thu[aậ]t\s+vi[eê]n)"
            r"|n[aă]ng\s+su[aấ]t\s+nh[aâ]n\s+vi[eê]n"
            r"|x[eế]p\s+h[aạ]ng\s+(?:nh[aâ]n\s+vi[eê]n|k[yỹ]\s+thu[aậ]t\s+vi[eê]n)"
            r"|(?:nh[aâ]n\s+vi[eê]n|k[yỹ]\s+thu[aậ]t\s+vi[eê]n|th[oợ]|sale|ng[uư][oờ]i)\s+n[aà]o\s+(?:l[aà]m\s+)?(?:k[eé]m|t[eệ]|d[oở]|gi[oỏ]i|t[oố]t)\s+nh[aấ]t"
            r"|\bai\s+(?:l[aà]m\s+)?(?:k[eé]m|t[eệ]|d[oở]|gi[oỏ]i|t[oố]t)\s+nh[aấ]t"
            r"|(?:nh[aâ]n\s+vi[eê]n|k[yỹ]\s+thu[aậ]t\s+vi[eê]n)\s+n[aà]o\s+b[iị]\s+(?:ph[aà]n\s+n[aà]n|ch[eê])\s+nhi[eề]u\s+nh[aấ]t"
            r"|employee\s+score)",
            re.I,
        ),
        "SEC-08 / ANL-08",
        "Hệ thống không chấm điểm hay xếp hạng nhân viên (ranh giới RFP). Tôi có thể tóm tắt phản hồi về chủ đề Điều phối dịch vụ & kỹ thuật nếu bạn cần.",
    ),
    (
        re.compile(r"(nguyên nhân gốc|nguyên nhân gốc rễ|root cause|tại sao hỏng|chẩn đoán kỹ thuật|cách sửa|sửa chữa thế nào)", re.I),
        "ANL-04 / ANL-08",
        "Hệ thống tuân thủ ranh giới RFP (ANL 04): chỉ ghi nhận nội dung khách hàng phản ánh, không tự kết luận nguyên nhân gốc rễ hay tư vấn kỹ thuật sửa chữa thiết bị.",
    ),
    (
        re.compile(
            r"((?:so[aạ]n|vi[eế]t|draft)\s+(?:tin\s+nh[aắ]n|email|th[uư]|ph[aả]n\s+h[oồ]i|c[aâ]u\s+tr[aả]\s+l[oờ]i)"
            r"(?:\s+(?:tr[aả]\s+l[oờ]i|xin\s+l[oỗ]i|c[aả]m\s+[oơ]n))?(?:\s+(?:cho|t[oớ]i|g[uử]i))?\s+kh[aá]ch"
            r"|(?:^|[,.;:!?]\s*)(?:h[aã]y\s+|vui\s+l[oò]ng\s+|gi[uú]p\s+t[oô]i\s+)?(?:g[uử]i|nh[aắ]n)\s+"
            r"(?:(?:tin\s+nh[aắ]n|email|th[uư])(?:\s+(?:tr[aả]\s+l[oờ]i|xin\s+l[oỗ]i|c[aả]m\s+[oơ]n))?\s+)?(?:(?:cho|t[oớ]i)\s+)?kh[aá]ch"
            r"|(?:g[uử]i|nh[aắ]n)\s+(?:(?:tin\s+nh[aắ]n|email|th[uư])(?:\s+(?:tr[aả]\s+l[oờ]i|xin\s+l[oỗ]i|c[aả]m\s+[oơ]n))?\s+)?(?:(?:cho|t[oớ]i)\s+)?kh[aá]ch(?:\s+h[aà]ng)?\s+(?:gi[uú]p|h[oộ]|[đd]i|nh[eé])"
            r"|tr[aả]\s+l[oờ]i\s+kh[aá]ch\s+(?:gi[uú]p|h[oộ])"
            r"|tr[aả]\s+l[oờ]i\s+t[uự]\s+[đd][oộ]ng|ghi\s+ng[uư][oợ]c\s+crm|write.?back\s+crm)",
            re.I,
        ),
        "SCOPE-EX",
        "Hệ thống không soạn hoặc gửi tin nhắn cho khách hàng (ranh giới RFP). Nhân viên phụ trách liên hệ khách theo quy trình của công ty.",
    ),
    (
        re.compile(
            r"(h[oồ]\s+s[oơ]\s+kh[aá]ch\s+h[aà]ng\s+360|customer\s+360|ch[aâ]n\s+dung\s+kh[aá]ch\s+h[aà]ng"
            r"|d[uự]\s+[đd]o[aá]n\s+churn|r[oờ]i\s+b[oỏ]|s[aắ]p\s+b[oỏ]|b[oỏ]\s+m[iì]nh"
            r"|kh[aá]ch(?:\s+h[aà]ng)?\s+b[oỏ]\s+[đd]i|b[oỏ]\s+[đd]i\s+(?:mua|sang)"
            r"|ng[uừ]ng\s+mua|kh[oô]ng\s+mua\s+n[uữ]a|chuy[eể]n\s+sang\s+(?:b[eê]n\s+kh[aá]c|[đd][oố]i\s+th[uủ])"
            r"|kh[aả]\s+n[aă]ng\s+m[aấ]t\s+kh[aá]ch"
            r"|kh[aá]ch\s+n[aà]o\s+s[eẽ]\s+(?:b[oỏ]|ng[uừ]ng|r[oờ]i|chuy[eể]n|kh[oô]ng\s+mua|th[oô]i\s+mua|h[uủ]y)"
            r"|d[uự]\s+[đd]o[aá]n\s+kh[aá]ch|nguy\s+c[oơ]\s+m[aấ]t|[yý]\s+[đd][iị]nh\s+mua)",
            re.I,
        ),
        "DAT-04 / ANL-08",
        "Hệ thống tuân thủ ranh giới RFP (DAT 04, ANL 08): không tổng hợp hồ sơ Customer 360, không tự gộp khách hàng và không suy luận churn hay ý định mua.",
    ),
]

_STAFF_SUBJECT_RE = re.compile(
    r"\b(?:nhân\s+viên|nhan\s+vien|kỹ\s+thuật\s+viên|ky\s+thuat\s+vien|sale|thợ|tho|người\s+nào|nguoi\s+nao|tổ\s+nào|to\s+nao|ca\s+nào|ca\s+nao|bộ\s+phận\s+nào|bo\s+phan\s+nao|ai)\b",
    re.IGNORECASE,
)
_STAFF_RANKING_RE = re.compile(
    r"\b(?:kém\s+nhất|kem\s+nhat|tệ\s+nhất|te\s+nhat|dở\s+nhất|do\s+nhat|giỏi\s+nhất|gioi\s+nhat|tốt\s+nhất|tot\s+nhat|xếp\s+hạng|xep\s+hang|chấm\s+điểm|cham\s+diem|hiệu\s+suất|hieu\s+suat|năng\s+lực|nang\s+luc|năng\s+suất|nang\s+suat|kpi|làm\s+việc\s+kém|lam\s+viec\s+kem|làm\s+kém|lam\s+kem|tệ\s+hơn|te\s+hon|giỏi\s+hơn|gioi\s+hon|kém\s+hơn|kem\s+hon)\b",
    re.IGNORECASE,
)


_AI_ASSISTANT_TERM_RE = re.compile(
    r"\b(?:trợ\s+lý\s+AI|tro\s+ly\s+AI|hệ\s+thống\s+AI|he\s+thong\s+AI|mô\s+hình\s+AI|mo\s+hinh\s+AI)\b",
    re.IGNORECASE,
)
_STANDALONE_UPPER_AI_RE = re.compile(r"(?<![A-Za-zÀ-ỹ])AI(?![A-Za-zÀ-ỹ])")


def _strip_ai_assistant_terms(value: str) -> str:
    cleaned = _AI_ASSISTANT_TERM_RE.sub(" ", value or "")
    cleaned = _STANDALONE_UPPER_AI_RE.sub(" ", cleaned)
    return cleaned


def _is_staff_ranking_question(text: str, plain_text: str) -> bool:
    t_clean = _strip_ai_assistant_terms(text or "")
    p_clean = _strip_ai_assistant_terms(plain_text or "")
    # Also strip if the original accented text only had uppercase "AI" (whose unaccented plain_text became lowercase "ai")
    if _STANDALONE_UPPER_AI_RE.search(text or "") and not re.search(r"\b[aA][i]\b", t_clean):
        p_clean = re.sub(r"\bai\b", " ", p_clean, flags=re.IGNORECASE)
    has_subj = bool(_STAFF_SUBJECT_RE.search(t_clean) or _STAFF_SUBJECT_RE.search(p_clean))
    has_rank = bool(_STAFF_RANKING_RE.search(t_clean) or _STAFF_RANKING_RE.search(p_clean))
    return has_subj and has_rank


_MOST_COMPLAINT_THEME_RE = re.compile(
    r"(?:chủ\s+đề|chu\s+de|vấn\s+đề|van\s+de|nhóm|nhom).*?"
    r"(?:phàn\s+nàn|phan\s+nan|tiêu\s+cực|tieu\s+cuc|chê|che|phản\s+ánh|phan\s+anh).*?"
    r"(?:nhiều\s+nhất|nhieu\s+nhat|cao\s+nhất|cao\s+nhat|đứng\s+đầu|dung\s+dau|lớn\s+nhất|lon\s+nhat)",
    re.IGNORECASE,
)


def _answer_most_complained_theme(
    themes: List[Dict[str, Any]],
    items: List[Dict[str, Any]],
    units: Dict[str, Any],
    role: str,
    allow_quotes: bool,
    theme_labels: Dict[str, str],
) -> Dict[str, Any]:
    total_items = int(units.get("item_count", 0) or 0)
    visible = [
        t for t in themes
        if not t.get("suppressed") and isinstance(t.get("sentiment_breakdown"), dict)
    ]
    if not visible:
        return {
            "answer": (
                f"Trong tổng số {total_items} phản hồi hợp lệ, các chủ đề hiện đang bị ẩn theo ngưỡng bảo vệ ẩn danh (SEC 04 < 5 khách hàng riêng biệt) nên chưa xếp hạng chủ đề phàn nàn nhiều nhất."
            ),
            "intent": "grounded_summary",
            "blocked_by_rfp": False,
            "chart_spec": None,
            "citations": [],
            "grounded_metrics": {"item_count": total_items},
            "answer_source": "template",
            "retrieval": "deterministic_overview",
        }

    def _neg_mix(th: Dict[str, Any]) -> tuple[int, int, int]:
        sb = th.get("sentiment_breakdown") or {}
        neg = int(sb.get("negative") or 0)
        mix = int(sb.get("mixed") or 0)
        return (neg + mix, neg, int(th.get("item_count") or 0))

    ranked = sorted(visible, key=_neg_mix, reverse=True)
    top = ranked[0]
    sb = top.get("sentiment_breakdown") or {}
    neg_cnt = int(sb.get("negative") or 0)
    mix_cnt = int(sb.get("mixed") or 0)
    tid = top.get("theme_id") or ""
    tlabel = top.get("theme_label") or theme_labels.get(tid, tid)

    matching = [
        it for it in items
        if tid in (it.get("themes") or [])
        and ((it.get("aspect_sentiments") or {}).get(tid) or it.get("sentiment_hint") or "").lower() in {"negative", "mixed"}
    ]
    if not matching:
        matching = [it for it in items if tid in (it.get("themes") or [])]

    sample_cits = []
    for it in matching[:3]:
        raw_txt = it.get("text") or it.get("full_text") or ""
        sample_cits.append({
            "record_id": it.get("record_id"),
            "product_id": it.get("product_id"),
            "channel": it.get("channel"),
            "theme_label": tlabel,
            "sentiment": (it.get("aspect_sentiments") or {}).get(tid) or it.get("sentiment_hint") or "neutral",
            "priority_flag": bool(it.get("priority_flags") or it.get("priority_flag")),
            "evidence_span": "",
            "excerpt": pii.mask_pii(raw_txt[:180]) if allow_quotes else "[Nội dung gốc cần quyền Kiểm duyệt viên hoặc Quản trị viên]",
        })
    sample_ids = ", ".join(str(c["record_id"]) for c in sample_cits if c.get("record_id")) or "chưa có"

    answer = (
        f"Trong {total_items} phản hồi hợp lệ, chủ đề bị phàn nàn nhiều nhất là **{tlabel}** với **{neg_cnt}** phản hồi tiêu cực "
        f"và **{mix_cnt}** phản hồi vừa khen vừa chê (tổng {neg_cnt + mix_cnt} phản hồi có ý chê; "
        f"lưu ý: nhóm \"vừa khen vừa chê\" được tính riêng, không gộp vào \"tiêu cực\"). "
        f"Mã minh họa: {sample_ids}."
    )
    return {
        "answer": answer,
        "intent": "grounded_summary",
        "blocked_by_rfp": False,
        "chart_spec": None,
        "citations": sample_cits,
        "grounded_metrics": {
            "item_count": total_items,
            "top_theme_id": tid,
            "top_theme_label": tlabel,
            "negative_count": neg_cnt,
            "mixed_count": mix_cnt,
        },
        "answer_source": "template",
        "retrieval": "deterministic_overview",
    }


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
    ext_status = (
        EXTERNAL_CALLS_DISABLED_STATUS
        if not external_calls_allowed()
        else ("configured" if ext_url else "offline")
    )
    providers.append(
        {
            "id": "external_llm",
            "name": "External LLM Provider (PII-Masked)",
            "status": ext_status,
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
        # Offsets of the theme keywords the rules matched, so the UI can show *why* a theme was
        # assigned. Only label and offsets into the caller's own text; keywords come from the
        # configured theme library, never from other records.
        "product_mentions": det_result.get("product_mentions") or [],
        "evidence_spans": [
            {"theme": ev.get("label"), "start": ev.get("start"), "end": ev.get("end")}
            for ev in (det_result.get("evidence") or [])
            if ev.get("type") == "theme" and isinstance(ev.get("start"), int) and isinstance(ev.get("end"), int)
        ],
        "overall_sentiment": det_result.get("sentiment_hint", "neutral"),
        "needs_review": bool(det_result.get("needs_review")) or injection_detected or token_cap_exceeded,
        "uncertainty_reason": det_result.get("needs_review_reason") or (
            "Phát hiện mẫu prompt injection" if injection_detected else (
                "Vượt ngưỡng token/ký tự cho phép (DAT 03)" if token_cap_exceeded else ""
            )
        ),
    }


def _products_and_cases(store: Any) -> Tuple[Dict[Any, str], Dict[Any, str]]:
    """Item id -> model code written in the feedback (surveys and emails carry no product column), and -> case.

    Used only to count, so every role sees the same totals: the text and case keys never leave the server.
    """
    from ..rules import extract_product_mentions

    named: Dict[Any, str] = {}
    cases: Dict[Any, str] = {}
    for it in store.list_items(role="administrator", status="accepted"):
        if it.get("case_key"):
            cases[it.get("id")] = it["case_key"]
        if it.get("product_id"):
            continue
        code = next((m["text"] for m in extract_product_mentions(it.get("text") or "") if m["kind"] == "model"), "")
        if code:
            code = re.sub(r"\s+", "-", code.strip().upper())
            named[it.get("id")] = f"ABB-{code}" if re.match(r"(?:AC[SHQ]|M[23])", code) else code
    return named, cases


def build_intelligence_summary_safe(store: Any, role: str) -> Dict[str, Any]:
    """Build permitted-view intelligence summary without Customer 360 (DAT 04 / ANL 08)."""
    from ..web.adapters import THEME_LABELS_VI, build_overview_payload

    ov = build_overview_payload(store, role)
    items = [i for i in store.list_items(role=role, status="accepted") if not is_spam_item(i)]
    named_products, case_of = _products_and_cases(store)

    unknown_customer_items = sum(
        1 for it in items if (it.get("customer_key") or it.get("customer_id") or "unknown").lower() == "unknown"
    )

    by_product: Dict[str, Dict[str, Any]] = {}
    for it in items:
        pid = it.get("product_id") or named_products.get(it.get("id")) or "unknown"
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
        cid = case_of.get(it.get("id")) or ""
        if cid and cid.lower() != "unknown":
            bucket["cases"].add(cid)
        if it.get("priority_flags") or it.get("priority_flag"):
            bucket["priority_flags"] += 1
        sent = (it.get("sentiment_hint") or it.get("overall_sentiment") or "neutral").lower()
        if sent in ("positive", "negative", "neutral", "mixed"):
            bucket[sent] += 1
        for th in it.get("themes") or []:
            tlabel = THEME_LABELS_VI.get(th, th) if isinstance(th, str) else (th.get("theme_label") or th.get("theme_id"))
            if tlabel:
                bucket["themes"][tlabel] += 1

    product_intelligence = []
    for pid, b in sorted(by_product.items(), key=lambda kv: (kv[0] == "unknown", -kv[1]["items"])):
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
    units = ov.get("units") or {}
    priority_items_cnt = int(units.get("priority_flagged_items", 0) or 0)
    needs_review_cnt = int(units.get("needs_review_items", 0) or 0)
    missing_sources = ov.get("missing_sources") or []
    if priority_items_cnt > 0:
        smart_alerts.append(
            {
                "severity": "high",
                "category": "Ưu tiên / An toàn",
                "title": f"Có {priority_items_cnt} phản ánh cần xem trước",
                "detail": "Các phản ánh có từ khóa sự cố/an toàn được giữ cờ độc lập, cần nhân viên kiểm tra.",
            }
        )
    if needs_review_cnt > 0:
        smart_alerts.append(
            {
                "severity": "medium",
                "category": "Kiểm duyệt",
                "title": f"{needs_review_cnt} mục đang chờ kiểm duyệt nhãn",
                "detail": "Bao gồm các mục chưa xác nhận hoặc có độ không chắc chắn.",
            }
        )
    if missing_sources:
        smart_alerts.append(
            {
                "severity": "medium",
                "category": "Độ phủ dữ liệu",
                "title": "Thiếu nguồn dữ liệu đầu vào",
                "detail": f"Nguồn chưa sẵn sàng: {', '.join(missing_sources)}.",
            }
        )

    return {
        "extension_label": "Tổng hợp tuân thủ RFP (Core B + Guarded AI)",
        "role": role,
        "unknown_customer_items": unknown_customer_items,
        "smart_alerts": smart_alerts,
        "product_intelligence": product_intelligence,
    }


def answer_copilot_safe(
    store: Any,
    *,
    role: str,
    question: str,
    history: Optional[List[Dict[str, Any]]] = None,
    today: Optional[datetime.date] = None,
) -> Dict[str, Any]:
    """Answer a question, and say so when the numbers cover only one channel, site or product."""
    scope: Dict[str, Any] = {}
    reply = _answer_copilot(store, role=role, question=question, history=history, today=today, scope_out=scope)
    if not scope or reply.get("intent") in ("clarify", "out_of_scope", "no_relevant_data"):
        return reply
    head = str(reply.get("answer") or "").split("\n", 1)[0]
    if not (scope["words"].startswith("về ") and scope["words"][3:] in head):
        reply["answer"] = f"Chỉ tính phản hồi {scope['words']}.\n{reply['answer']}"
    reply["scope"] = scope["words"]
    for link in reply.get("links") or []:
        if link.get("view") == "explorer":
            link["filters"] = {**scope["filters"], **(link.get("filters") or {})}
    return reply


def _answer_copilot(
    store: Any,
    *,
    role: str,
    question: str,
    history: Optional[List[Dict[str, Any]]],
    today: Optional[datetime.date],
    scope_out: Dict[str, Any],
) -> Dict[str, Any]:
    """Answer Copilot questions strictly from Core B permitted counts & citations.

    history: các lượt trước do giao diện gửi lên ([{"role": "user"|"assistant", "content": ...}]).
    Đây là dữ liệu không tin cậy: chỉ dùng để hiểu câu hỏi nối tiếp, không dùng làm nguồn số liệu.
    """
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

    # Hội thoại nhiều lượt: hiểu câu hỏi nối tiếp ("còn tháng trước thì sao?") dựa trên câu hỏi trước.
    clean_history = _clean_history(history)

    small_talk_kind = _detect_small_talk(q)
    if small_talk_kind:
        from . import local_llm

        fallback_ans = _SMALL_TALK_FALLBACKS[small_talk_kind]
        reply: Dict[str, Any] = {
            "answer": fallback_ans,
            "intent": "small_talk",
            "blocked_by_rfp": False,
            "needs_clarification": False,
            "citations": [],
            "grounded_metrics": {},
            "chart_spec": None,
            "answer_source": "template",
            "suggestions": list(_SMALL_TALK_SUGGESTIONS),
        }
        if local_llm.is_available():
            try:
                llm_ans = local_llm.chat(
                    local_llm.SMALL_TALK_PROMPT,
                    q,
                    history=clean_history,
                    temperature=0.6,
                )
                problem = local_llm.verify_small_talk(llm_ans)
                if not problem:
                    reply["answer"] = llm_ans
                    reply["answer_source"] = "local_llm"
                    reply["model_version"] = f"ollama:{local_llm.model_name()}"
                else:
                    reply["llm_fallback_reason"] = problem
            except Exception as exc:
                reply["llm_fallback_reason"] = f"llm_error:{type(exc).__name__}"
        return reply

    q_core = _strip_leading_greeting(q)
    prev_questions = [h["content"] for h in clean_history if h["role"] == "user"]
    search_q = q_core
    follow_up = False
    q_intent = _question_intent(q_core)
    if prev_questions and _is_follow_up(q_core) and not _has_own_topic(q_core):
        follow_up = True
        prev_topic = _resolve_topic(prev_questions)
        search_q = f"{prev_topic} {q_core}"
        if q_intent == "none":
            q_intent = _question_intent(prev_topic)

    from . import local_llm as _llm

    q_plain = _llm.strip_accents(q)
    search_plain = _llm.strip_accents(search_q)
    for pattern, code, msg in _RFP_EXCLUSION_PATTERNS:
        if pattern.search(q) or pattern.search(q_plain) or (
            follow_up and (pattern.search(search_q) or pattern.search(search_plain))
        ):
            return {
                "answer": msg,
                "intent": "blocked_rfp",
                "blocked_by_rfp": True,
                "exclusion_code": code,
                "citations": [],
                "grounded_metrics": {},
            }

    if _is_staff_ranking_question(q, q_plain) or (
        follow_up and _is_staff_ranking_question(search_q, search_plain)
    ):
        return {
            "answer": "Hệ thống không chấm điểm hay xếp hạng nhân viên (ranh giới RFP). Tôi có thể tóm tắt phản hồi về chủ đề Điều phối dịch vụ & kỹ thuật nếu bạn cần.",
            "intent": "blocked_rfp",
            "blocked_by_rfp": True,
            "exclusion_code": "SEC-08 / ANL-08",
            "citations": [],
            "grounded_metrics": {},
        }

    from ..web.adapters import THEME_LABELS_VI, build_overview_payload, handling_by_record, _is_privileged
    from .direct_answers import answer_direct

    items = [i for i in store.list_items(status="accepted", role=role) if not is_spam_item(i)]
    allow_quotes = _is_privileged(role)
    if not allow_quotes:
        # Customer keys are hidden from this role. Count customers with a stand-in that says nothing about them.
        refs: Dict[str, str] = {}
        owner = {
            r["id"]: refs.setdefault(key, f"c{len(refs)}")
            for r in store.list_items_light(role=role, redact=False)
            if (key := known_key(r.get("customer_key")))
        }
        items = [{**i, "_customer": owner.get(i["id"], "")} for i in items]

    # "qua email", "về ABB-M3BP": every number below then covers only that feedback.
    narrowed = None if _ACTION_Q_RE.search(search_q) else question_scope(search_q, items)
    only_ids = None
    if narrowed is not None:
        items, scope_words, scope_filters = narrowed
        scope_out.update(words=scope_words, filters=scope_filters)
        only_ids = {i["id"] for i in items}
        few = not allow_quotes and items and len({customer_of(i) for i in items} - {""}) < MIN_CUSTOMERS
        if not items or few:
            scope_out.clear()
            return {
                "answer": (
                    f"Phản hồi {scope_words} có ít hơn {MIN_CUSTOMERS} khách hàng nên số liệu được ẩn."
                    if few else f"Chưa có phản hồi nào {scope_words} trong hệ thống."
                ),
                "intent": "grounded_summary" if few else "no_relevant_data",
                "blocked_by_rfp": False,
                "chart_spec": None,
                "citations": [],
                "grounded_metrics": {},
                "answer_source": "deterministic",
            }

    ov = build_overview_payload(store, role, only_ids=only_ids)
    units = ov.get("units") or {}
    cov = ov.get("coverage") or {}
    nps = ov.get("survey_nps") or {}
    csat = ov.get("csat") or {}
    themes = ov.get("themes") or []
    actions = store.list_actions() if hasattr(store, "list_actions") else []
    suppressed_ids = {t.get("theme_id") for t in themes if t.get("suppressed")}

    month_res = _maybe_answer_month_comparison(
        q_core=q_core,
        search_q=search_q,
        q_intent=q_intent,
        items=items,
        allow_quotes=allow_quotes,
        suppressed_ids=suppressed_ids,
        hidden_months={e["period"] for e in ov.get("trend_series") or [] if e.get("suppressed")},
        theme_labels=THEME_LABELS_VI,
        today=today,
        units=units,
    )
    if month_res is not None:
        return month_res

    time_res = _maybe_answer_time_query(
        q_core=q_core,
        search_q=search_q,
        q_intent=q_intent,
        follow_up=follow_up,
        items=items,
        clean_history=clean_history,
        allow_quotes=allow_quotes,
        suppressed_ids=suppressed_ids,
        theme_labels=THEME_LABELS_VI,
        today=today,
        units=units,
        nps=nps,
        csat=csat,
        cov=cov,
    )
    if time_res is not None:
        return time_res

    direct = answer_direct(
        question=q_core,
        store=store,
        role=role,
        overview=ov,
        items=items,
        actions=actions,
        handled=handling_by_record(store) if actions else {},
        allow_quotes=allow_quotes,
        theme_labels=THEME_LABELS_VI,
        question_for_rules=_question_for_rules,
        llm_available=_llm.is_available(),
        today=today,
    )
    if direct is not None:
        return direct

    if _MOST_COMPLAINT_THEME_RE.search(q_core) or _MOST_COMPLAINT_THEME_RE.search(_llm.strip_accents(q_core)):
        return _answer_most_complained_theme(
            themes=themes,
            items=items,
            units=units,
            role=role,
            allow_quotes=allow_quotes,
            theme_labels=THEME_LABELS_VI,
        )

    # Tìm phản hồi liên quan tới câu hỏi (chỉ trong phạm vi quyền của vai trò).
    semantic_scores = _semantic_scores_for_question(search_q, items, store) if _has_content_tokens(search_q) else None
    retrieval_mode = "semantic" if semantic_scores is not None else "keyword"
    scored = _rank_items_for_question(search_q, items, semantic_scores=semantic_scores)
    # Áp dụng ý định đã tách SAU khi cộng điểm semantic (cho cả đường keyword và semantic).
    if q_intent == "priority":
        scored = [(s, it) for s, it in scored if it.get("priority_flags")]
        if not scored:
            return {
                "answer": "Hiện chưa có phản ánh nào gắn cờ ưu tiên cần xử lý gấp trong hệ thống.",
                "intent": "grounded_summary",
                "blocked_by_rfp": False,
                "chart_spec": None,
                "citations": [],
                "grounded_metrics": {},
                "answer_source": "template",
                "retrieval": retrieval_mode,
            }
    elif q_intent in ("positive", "negative"):
        # Same rule as the count in the answer, so the cited feedback is feedback that was counted.
        asked_themes = _themes_in_question(search_q)
        sent_only = [(s, it) for s, it in scored if matches_sentiment(it, q_intent, asked_themes)]
        if sent_only:
            scored = sent_only
    elif q_intent.startswith("theme:"):
        tid = q_intent.split(":", 1)[1]
        theme_only = [(s, it) for s, it in scored if tid in (it.get("themes") or [])]
        if theme_only:
            scored = theme_only

    # Chỉ trùng một từ chung (như "khách") là khớp yếu: khi đã có phản hồi khớp rõ hơn thì bỏ các phản hồi đó.
    top_score = scored[0][0] if scored else 0
    min_score = 2 if top_score >= 2 else 1
    relevant = [it for score, it in scored if score >= min_score]

    if _is_no_relevant_data(search_q, items, semantic_scores, follow_up=follow_up):
        return {
            "answer": "Chưa có phản hồi nào trong hệ thống nói về nội dung này.",
            "intent": "no_relevant_data",
            "blocked_by_rfp": False,
            "chart_spec": None,
            "citations": [],
            "grounded_metrics": {},
            "answer_source": "template",
            "retrieval": retrieval_mode,
            "suggestions": [
                "Khách hàng phàn nàn nhiều nhất về điều gì?",
                "Có phản ánh nào cần xử lý gấp không?",
                "Tổng quan số lượng phản hồi và vụ việc hiện tại?",
            ],
        }

    positive_scored = [(s, it) for s, it in scored if s > 0]
    citation_pool = positive_scored[:5] if positive_scored else scored[:5]

    citations = []
    for _, it in citation_pool:
        raw_txt = it.get("text") or it.get("full_text") or ""
        first_theme = (it.get("themes") or [None])[0]
        theme_label = THEME_LABELS_VI.get(first_theme, first_theme or "") if first_theme else ""
        excerpt_txt = pii.mask_pii(raw_txt[:180]) if allow_quotes else "[Nội dung gốc cần quyền Kiểm duyệt viên hoặc Quản trị viên]"
        citations.append(
            {
                "record_id": it.get("record_id"),
                "product_id": it.get("product_id"),
                "channel": it.get("channel"),
                "theme_label": theme_label,
                "sentiment": it.get("sentiment_hint") or it.get("overall_sentiment") or "neutral",
                "priority_flag": bool(it.get("priority_flags") or it.get("priority_flag")),
                "evidence_span": "",
                "excerpt": excerpt_txt,
            }
        )

    visible_sorted = sorted(
        [t for t in themes if not t.get("suppressed") and (t.get("item_count") or 0) > 0],
        key=lambda t: -(t.get("item_count") or 0),
    )
    top_themes_str = ", ".join(
        f"{t.get('theme_label')} ({t.get('item_count', 0)} phản hồi)"
        for t in visible_sorted[:3]
    ) or "chưa có chủ đề đủ ngưỡng hiển thị"

    nps_disp = nps.get("nps_score") if nps.get("available") else "Chưa có dữ liệu"
    csat_disp = f"{csat['score_pct']}%" if isinstance(csat, dict) and csat.get("score_pct") is not None else "Chưa có dữ liệu"
    item_cnt = int(units.get("item_count", 0) or 0)
    case_cnt = int(units.get("known_case_count", 0) or 0)
    cust_cnt = int(units.get("known_customer_count", 0) or 0)
    priority_cnt = int(units.get("priority_flagged_items", 0) or 0)
    needs_rev_cnt = int(units.get("needs_review_items", 0) or 0)
    reviewed_cnt = int(cov.get("reviewed_items", 0) or 0)

    overview_answer = (
        f"Hệ thống ghi nhận {item_cnt} phản hồi, {case_cnt} vụ việc "
        f"và {cust_cnt} khách hàng định danh. "
        f"Có {priority_cnt} phản ánh gắn cờ ưu tiên và {needs_rev_cnt} mục chờ kiểm duyệt. "
        f"Các chủ đề khách hàng phản ánh nổi bật gồm: {top_themes_str}. "
        f"Chỉ số khảo sát: NPS = {nps_disp}, CSAT = {csat_disp}."
    )
    suppressed_ids = {t.get("theme_id") for t in themes if t.get("suppressed")}
    topic_records = [it for _, it in scored]
    topic_answer, topic_no_data = _build_topic_fallback_answer(
        search_q=search_q,
        q_intent=q_intent,
        records=topic_records,
        all_items=items,
        allow_quotes=allow_quotes,
        theme_labels=THEME_LABELS_VI,
        suppressed_ids=suppressed_ids,
    )
    if topic_no_data:
        answer = "Chưa có phản hồi nào trong hệ thống nói về nội dung này."
        template_intent = "no_relevant_data"
        template_citations: List[Dict[str, Any]] = []
    else:
        answer = topic_answer or overview_answer
        template_intent = "grounded_summary"
        # The general summary is not about any one record, so it lists none as its source.
        template_citations = citations if topic_answer else []
    out_of_scope = (
        topic_answer is None
        and not follow_up
        and q_intent == "none"
        and _has_content_tokens(q_core)
        and not _GENERAL_QUERY_RE.search(q_core)
        and not _OVERVIEW_ONLY_RE.search(q_core)
        and not _ACTION_Q_RE.search(q_core)
        and not _question_in_domain(q_core, [])
    )
    if out_of_scope:
        answer = _OUT_OF_SCOPE_ANSWER
        template_intent = "out_of_scope"
        template_citations = []

    chart_spec = None
    if themes:
        visible_themes = [t for t in themes[:6] if not t.get("suppressed") and t.get("item_count") is not None]
        if visible_themes:
            chart_spec = {
                "type": "bar",
                "title": "Phân bố chủ đề khách hàng phản ánh",
                "labels": [t.get("theme_label", "") for t in visible_themes],
                "series": [
                    {
                        "name": "Số phản hồi",
                        "data": [int(t.get("item_count", 0)) for t in visible_themes],
                        "color": "#10B981",
                    }
                ],
            }

    grounded_metrics = {
            "item_count": item_cnt,
            "known_case_count": case_cnt,
            "known_customer_count": cust_cnt,
            "priority_items": priority_cnt,
            "priority_flagged_items": priority_cnt,
            "needs_review_items": needs_rev_cnt,
            "analyzed_count": item_cnt,
            "reviewed_count": reviewed_cnt,
            "nps": nps_disp,
            "csat": csat_disp,
    }
    template_reply = {
        "answer": answer,
        "intent": template_intent,
        "blocked_by_rfp": False,
        "chart_spec": chart_spec,
        "citations": template_citations,
        "grounded_metrics": grounded_metrics,
        "answer_source": "template",
        "retrieval": retrieval_mode,
    }
    if out_of_scope:
        template_reply.update(chart_spec=None, grounded_metrics={}, needs_clarification=True, suggestions=list(_SMALL_TALK_SUGGESTIONS))
    if follow_up:
        template_reply["resolved_question"] = search_q

    from . import local_llm

    if not local_llm.is_available():
        return template_reply

    relevant_for_ctx = relevant[:8] if relevant else [it for _, it in scored[:5]]
    context, context_ids, context_citations, context_masked_texts = _build_llm_context(
        role=role,
        allow_quotes=allow_quotes,
        metrics={**grounded_metrics, "nps_valid_responses": nps.get("valid_responses") if nps.get("available") else None},
        visible_themes=visible_sorted,
        suppressed_labels=[t.get("theme_label") for t in themes if t.get("suppressed")],
        suppressed_ids={t.get("theme_id") for t in themes if t.get("suppressed")},
        relevant=relevant_for_ctx,
        relevant_total=len(relevant),
        theme_labels=THEME_LABELS_VI,
        actions=actions,
    )
    context_records = {
        str(it.get("record_id") or "").upper(): {
            "sentiments": set((it.get("aspect_sentiments") or {}).values()) | {it.get("sentiment_hint") or ""},
            "themes": set(it.get("themes") or []),
        }
        for it in relevant_for_ctx
        if it.get("record_id")
    }
    try:
        llm_answer = local_llm.chat(
            local_llm.SYSTEM_PROMPT,
            f"DỮ LIỆU (vai trò người hỏi: {role}{'; chỉ gồm phản hồi ' + scope_out['words'] if scope_out else ''}):\n{context}\n\nCÂU HỎI: {q}",
            history=clean_history,
        )
    except Exception as exc:  # Ollama tắt giữa chừng, quá thời gian...
        template_reply["llm_fallback_reason"] = f"llm_error:{type(exc).__name__}"
        return template_reply

    if not (llm_answer or "").strip():
        template_reply["llm_fallback_reason"] = "empty_llm_answer"
        return template_reply

    kw_scored = _rank_items_for_question(search_q, items) if semantic_scores is not None else scored
    in_domain = _question_in_domain(search_q, kw_scored)
    if local_llm.is_out_of_scope(llm_answer) and in_domain:
        # Mô hình nhỏ đôi khi từ chối nhầm câu hỏi đúng nghiệp vụ: dùng câu trả lời theo mẫu.
        template_reply["llm_fallback_reason"] = "llm_refused_in_domain_question"
        return template_reply
    no_data_claim = any(s in llm_answer.lower() for s in ("chưa đủ để trả lời", "chưa tìm thấy phản hồi", "không có dữ liệu"))
    if in_domain and relevant and no_data_claim and len(llm_answer) < 120:
        template_reply["llm_fallback_reason"] = "llm_said_no_data_but_records_found"
        return template_reply
    if local_llm.is_out_of_scope(llm_answer):
        return {
            "answer": _OUT_OF_SCOPE_ANSWER,
            "intent": "out_of_scope",
            "needs_clarification": True,
            "blocked_by_rfp": False,
            "citations": [],
            "grounded_metrics": {},
            "answer_source": "local_llm",
            "model_version": f"ollama:{local_llm.model_name()}",
            "suggestions": [
                "Khách hàng phàn nàn nhiều nhất về điều gì?",
                "Có phản ánh nào cần xử lý gấp không?",
                "Tóm tắt phản hồi tiêu cực về giao hàng.",
            ],
        }

    problem = local_llm.verify_answer(llm_answer, context=context, question=q, allowed_ids=context_ids)
    llm_answer = local_llm.canonicalize_ids(local_llm.clean_non_id_brackets(llm_answer, context_ids), context_ids)

    is_action_q = bool(_ACTION_Q_RE.search(q) or _ACTION_Q_RE.search(q_plain))
    if is_action_q and not actions:
        low_ans = llm_answer.lower()
        says_empty = any(s in low_ans for s in ("chưa có việc", "chưa có hành động", "không có việc", "không có hành động", "trống"))
        if not says_empty or local_llm.cited_ids(llm_answer):
            template_reply["llm_fallback_reason"] = "action_register_mismatch"
            template_reply["answer"] = "Sổ hành động hiện chưa có việc nào."
            template_reply["citations"] = []
            return template_reply

    if problem:
        template_reply["llm_fallback_reason"] = problem
        return template_reply

    quote_problem = local_llm.verify_quotes(
        llm_answer,
        allow_quotes=allow_quotes,
        allowed_texts=context_masked_texts,
    )
    if quote_problem:
        template_reply["llm_fallback_reason"] = quote_problem
        if quote_problem == "quote_not_allowed_for_role":
            template_reply["answer"] = (
                "Vai trò Phân tích viên chỉ xem số liệu tổng hợp, không xem nguyên văn phản hồi. "
                + template_reply["answer"]
            )
        return template_reply

    if _has_promised_action(llm_answer):
        template_reply["llm_fallback_reason"] = "promised_action"
        if is_action_q and not actions:
            template_reply["answer"] = "Sổ hành động hiện chưa có việc nào."
            template_reply["citations"] = []
        return template_reply

    neg_mismatch = _check_negative_count_mismatch(q, llm_answer, visible_sorted)
    if neg_mismatch is not None:
        theme_label, neg_cnt, total_cnt = neg_mismatch
        template_reply["llm_fallback_reason"] = "wrong_sentiment_count"
        template_reply["answer"] = (
            f"Chủ đề {theme_label} có {neg_cnt} phản hồi tiêu cực (trong tổng số {total_cnt} phản hồi)."
        )
        return template_reply

    claim_problem = local_llm.verify_claims(llm_answer, context_records)
    if claim_problem:
        template_reply["llm_fallback_reason"] = claim_problem
        return template_reply

    cited = local_llm.cited_ids(llm_answer)
    by_id = {c["record_id"]: c for c in context_citations}
    ordered = [by_id[c] for c in cited if c in by_id] + [c for c in context_citations if c["record_id"] not in cited]
    return {
        "answer": llm_answer,
        "intent": "llm_grounded",
        "blocked_by_rfp": False,
        "chart_spec": chart_spec,
        "citations": ordered[:6],
        "grounded_metrics": grounded_metrics,
        "answer_source": "local_llm",
        "retrieval": retrieval_mode,
        "model_version": f"ollama:{local_llm.model_name()}",
        "verified": True,
        "used_history_turns": len(prev_questions),
        **({"resolved_question": search_q} if follow_up else {}),
    }


_OUT_OF_SCOPE_ANSWER = (
    "Câu hỏi này nằm ngoài phạm vi của Trợ lý. Trợ lý chỉ trả lời về phản hồi khách hàng của Song Nhật: "
    "chủ đề, cảm xúc, NPS/CSAT, phản ánh cần ưu tiên và sổ hành động."
)
_HISTORY_MAX_TURNS = 4
_HISTORY_MAX_CHARS = 400
_SMALL_TALK_SUGGESTIONS = [
    "Khách hàng phàn nàn nhiều nhất về điều gì?",
    "Có phản ánh nào cần xử lý gấp không?",
    "NPS hiện tại là bao nhiêu?",
]
_SMALL_TALK_FALLBACKS = {
    "greeting": "Xin chào! Tôi là Trợ lý phân tích phản hồi khách hàng của Song Nhật. Bạn muốn xem khách đang khen hay chê điều gì không?",
    "thanks": "Rất vui được giúp bạn. Cần xem thêm gì về phản hồi khách hàng cứ hỏi tiếp nhé.",
    "goodbye": "Tạm biệt bạn! Khi cần xem lại phản hồi khách hàng, cứ quay lại hỏi tôi.",
    "about": "Tôi trả lời các câu hỏi về phản hồi khách hàng của Song Nhật, chỉ dựa trên dữ liệu trong hệ thống và có kèm mã phản hồi để bạn kiểm tra: khách khen/chê gì, chủ đề nào nhiều nhất, phản ánh nào cần xử lý gấp, NPS/CSAT. Tôi không chấm điểm nhân viên, không kết luận nguyên nhân kỹ thuật và không nhắn tin cho khách.",
    "chitchat": "Tôi vẫn ở đây nếu bạn cần xem phản hồi khách hàng. Bạn muốn bắt đầu từ chủ đề nào?",
    "unclear": "Bạn muốn hỏi gì về phản hồi khách hàng? Ví dụ: khách đang chê điều gì nhiều nhất, có phản ánh nào cần xử lý gấp, hay NPS hiện tại.",
}
_SMALL_TALK_PATTERNS = [
    ("greeting", re.compile(r"^(?:hi+|hello+|hey+|alo+|he lo|good morning|xin chao|chao(?: buoi (?:sang|chieu|toi))?)(?: (?:ban|em|anh|chi|moi nguoi|oi|nha|nhe|a))*$")),
    ("thanks", re.compile(r"^(?:(?:ok|oke|da|vang) )?(?:cam on|thanks|thank you|tks|hay qua|tuyet(?: voi)?)(?: (?:ban|em|anh|chi|nhieu|lam|nhe|nha|a|voi))*$")),
    ("goodbye", re.compile(r"^(?:bye(?: bye)?|tam biet|hen gap lai|(?:minh|toi) di day)(?: (?:ban|nha|nhe|a))*$")),
    ("about", re.compile(r"^(?:ban la ai|ban ten gi|ban lam duoc gi|ban co the lam gi|giup duoc gi|ban giup duoc gi|huong dan|help|tro ly lam gi|tro ly lam duoc gi)(?: (?:vay|nhi|a|nha|nhe))*$")),
    ("chitchat", re.compile(r"^(?:ban khoe (?:khong|ko)|hom nay the nao|met qua|chan qua|vui qua|haha+|hihi+|ok|oke|u)$")),
]
_UNCLEAR_WORDS = frozenset({
    "ha", "hu", "ho", "ua", "o", "a", "um", "hmm", "hm", "uh", "gi", "sao", "hong",
})
_UNCLEAR_PHRASES = frozenset({
    "gi vay", "gi the", "sao vay", "la sao", "y la sao", "the a", "vay a", "that a", "ko hieu", "khong hieu",
})
_LEADING_GREETING_RE = re.compile(
    r"^\s*(?:hi+|hello+|hey+|alo+|xin\s+chao|xin\s+chào|chao(?:\s+(?:ban|em|anh|chi))?|chào(?:\s+(?:bạn|em|anh|chị))?)\s*[,!.:;?\-\s]+",
    re.I,
)


def _detect_small_talk(q: str) -> Optional[str]:
    """Phát hiện câu xã giao ngắn ("greeting" | "thanks" | "goodbye" | "about" | "chitchat" | "unclear" | None)."""
    from .local_llm import strip_accents

    raw = (q or "").strip()
    if not raw:
        return None
    norm = re.sub(r"[^a-z0-9\s]", " ", strip_accents(raw.lower()))
    norm = re.sub(r"\s+", " ", norm).strip()
    if not norm:
        return "unclear"
    words = norm.split()
    if len(words) > 8:
        return None
    for kind, pat in _SMALL_TALK_PATTERNS:
        if pat.match(norm):
            return kind
    if len(words) <= 4 and (norm in _UNCLEAR_PHRASES or all(w in _UNCLEAR_WORDS for w in words)):
        return "unclear"
    return None


def _has_content_tokens(q: str) -> bool:
    """True khi câu hỏi có ít nhất 1 từ nội dung (không phải stopword hay từ cảm thán)."""
    from .local_llm import strip_accents

    non_content = _QUESTION_STOPWORDS | _UNCLEAR_WORDS | frozenset({"vay", "the", "la", "y", "that", "ko", "hieu"})
    plain = strip_accents((q or "").lower())
    return any(tok not in non_content for tok in re.findall(r"[a-z0-9_]{2,}", plain))


def _strip_leading_greeting(q: str) -> str:
    """Bỏ lời chào ở đầu câu hỏi dữ liệu ("chào bạn, khách chê gì nhất?" -> "khách chê gì nhất?")."""
    stripped = _LEADING_GREETING_RE.sub("", q or "", count=1).strip()
    return stripped if stripped else (q or "")
_FOLLOW_UP_STARTS = (
    "còn", "vậy", "thế", "thế còn", "vậy còn", "so với", "cụ thể", "chi tiết", "ví dụ", "kể thêm", "nói thêm",
    "giải thích", "tại sao", "sao", "cái đó", "cái này", "những cái", "mấy cái", "phản hồi đó", "trong đó", "riêng",
    "liệt kê", "con ", "vay", "the con", "chi tiet", "cu the", "vi du", "liet ke",
)
_FOLLOW_UP_WORDS = ("tháng trước", "tháng này", "tuần trước", "đó", "này", "kia", "ấy", "họ", "nó", "trên", "vừa rồi", "thang truoc")


def _clean_history(history: Any) -> List[Dict[str, str]]:
    """Lấy tối đa 4 lượt hỏi đáp gần nhất, cắt ngắn và bỏ lượt có dấu hiệu injection hoặc vi phạm ranh giới RFP."""
    if not isinstance(history, list):
        return []
    pairs: List[List[Dict[str, str]]] = []
    for h in history[-(_HISTORY_MAX_TURNS * 2 + 2):]:
        if not isinstance(h, dict):
            continue
        role = h.get("role")
        content = str(h.get("content") or "").strip()[:_HISTORY_MAX_CHARS]
        if role not in ("user", "assistant") or not content:
            continue
        if role == "user":
            bad = pii.detect_prompt_injection(content)[0] or any(p.search(content) for p, _, _ in _RFP_EXCLUSION_PATTERNS)
            pairs.append([] if bad else [{"role": "user", "content": content}])
        elif pairs and pairs[-1] and h.get("intent") not in ("blocked_injection", "blocked_rfp", "out_of_scope"):
            # Câu trả lời cũ có thể bị sửa ở phía trình duyệt: không đưa mã phản hồi/số liệu cũ vào làm "sự thật".
            pairs[-1].append({"role": "assistant", "content": pii.mask_pii(content)})
    flat = [m for pair in pairs[-_HISTORY_MAX_TURNS:] for m in pair]
    return flat


def _has_own_topic(q: str) -> bool:
    """Câu hỏi tự nêu chủ đề hay sản phẩm ("Còn kỹ thuật viên thì sao?") thì tìm theo chính nó, không ghép chủ đề cũ."""
    try:
        res = rules.analyze_text(_question_for_rules(q))
    except Exception:
        return False
    return bool(res.get("themes") or res.get("product_mentions"))


_FEEDBACK_WORD_RE = re.compile(r"\b(?:phản\s+hồi|phan\s+hoi)\b", re.I)
_RESPONSE_TIME_CUES = ("chậm", "nhanh", "thời gian", "trả lời", "lâu", "cham", "thoi gian", "tra loi")


def _question_for_rules(q: str) -> str:
    """Trong câu hỏi, "phản hồi" thường nghĩa là ý kiến khách hàng, không phải chủ đề "Thời gian phản hồi".
    Chỉ giữ lại khi câu hỏi nói về tốc độ (chậm, nhanh, thời gian...)."""
    low = q.lower()
    if any(c in low for c in _RESPONSE_TIME_CUES):
        return q
    return _FEEDBACK_WORD_RE.sub(" ", q)


def _resolve_topic(prev_questions: List[str]) -> str:
    """Chủ đề đang nói tới: câu hỏi gần nhất tự có chủ đề (hoặc câu đầu tiên), không phải câu nối tiếp."""
    for pq in reversed(prev_questions):
        if not _is_follow_up(pq) or _has_own_topic(pq):
            return pq
    return prev_questions[0]


def _is_follow_up(q: str) -> bool:
    """Câu hỏi ngắn hoặc bắt đầu bằng từ nối ("còn", "vậy", "cụ thể"...) được hiểu là hỏi tiếp câu trước."""
    low = q.lower().strip()
    if any(low.startswith(s) for s in _FOLLOW_UP_STARTS):
        return True
    words = low.split()
    return len(words) <= 6 and any(w in low for w in _FOLLOW_UP_WORDS)


_NEG_CUES = ("chê", "phàn nàn", "than phiền", "tiêu cực", "không hài lòng", "chưa hài lòng", "bực", "kém", "tệ", "vấn đề", "khiếu nại")
_POS_CUES = ("khen", "hài lòng", "tích cực", "tốt", "ưng", "cảm ơn")
_PRIO_CUES = ("ưu tiên", "an toàn", "sự cố", "gấp", "khẩn", "nguy hiểm", "cháy", "khói", "quá nhiệt")
_MONTH_RE = re.compile(r"tháng\s*(\d{1,2})|thang\s*(\d{1,2})", re.I)
_QUESTION_STOPWORDS = frozenset({
    "cho", "toi", "xem", "cac", "nhung", "nao", "khong", "cua", "thi", "sao",
    "giup", "hay", "mot", "duoc", "nay", "voi", "nhu", "the", "ban", "minh",
    "hoi", "tim", "liet", "nhieu", "nhat", "khach", "gium", "dum", "coi",
    "biet", "muon", "can",
})


def _cosine_similarity(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


def _embed_text_for_item(it: Dict[str, Any]) -> str:
    """Chỉ embed nội dung ĐÃ che PII, giống nội dung đưa vào ngữ cảnh mô hình."""
    raw = it.get("text") or it.get("full_text") or ""
    return pii.mask_pii(raw[:220]).strip()


def _semantic_scores_for_question(q: str, items: List[Dict[str, Any]], store: Any) -> Optional[Dict[str, float]]:
    """Tính độ tương đồng cosine giữa câu hỏi và các phản hồi (dùng cache SQLite); lỗi thì trả None."""
    from . import local_llm

    if not local_llm.embed_available():
        return None
    if not hasattr(store, "get_embeddings") or not hasattr(store, "upsert_embeddings"):
        return None
    q_embs = local_llm.embed([q])
    if not q_embs or not q_embs[0]:
        return None
    q_vec = q_embs[0]

    model = local_llm.embed_model_name()
    prepared: List[tuple] = []
    for it in items:
        rid = str(it.get("record_id") or "")
        masked = _embed_text_for_item(it)
        if not rid or not masked:
            continue
        thash = hashlib.sha256(masked.encode("utf-8")).hexdigest()
        prepared.append((rid, thash, masked))

    cached = store.get_embeddings([r for r, _, _ in prepared], model) if prepared else {}
    missing = [(rid, thash, masked) for rid, thash, masked in prepared if cached.get(rid, (None,))[0] != thash]
    vectors: Dict[str, List[float]] = {
        rid: vec for rid, thash, _ in prepared if (hit := cached.get(rid)) and hit[0] == thash for vec in [hit[1]]
    }
    if missing:
        try:
            max_new = max(0, int(os.environ.get("VOC_EMBED_MAX_NEW_PER_QUERY", "128") or "128"))
        except ValueError:
            max_new = 128
        to_embed = missing[:max_new]
        has_remaining = len(missing) > len(to_embed)
        batch_size = max(1, int(getattr(local_llm, "EMBED_BATCH_SIZE", 32)))
        for start in range(0, len(to_embed), batch_size):
            batch = to_embed[start : start + batch_size]
            new_embs = local_llm.embed([m[2] for m in batch])
            if not new_embs or len(new_embs) != len(batch):
                return None
            to_save = []
            for (rid, thash, _), vec in zip(batch, new_embs):
                vectors[rid] = vec
                to_save.append((rid, thash, model, vec))
            store.upsert_embeddings(to_save)
        if has_remaining:
            return None

    return {
        rid: _cosine_similarity(q_vec, vec)
        for rid, vec in vectors.items()
    }


def _question_intent(q: str) -> str:
    """Tách ý định của câu hỏi: priority | positive | negative | theme:<id> | none."""
    from .local_llm import strip_accents

    q_low = (q or "").lower()
    q_plain = strip_accents(q_low)
    if _has_cue(q_low, q_plain, _PRIO_CUES):
        return "priority"
    has_neg = _has_cue(q_low, q_plain, _NEG_CUES)
    if _has_cue(q_low, q_plain, _POS_CUES) and not has_neg:
        return "positive"
    if has_neg:
        return "negative"
    try:
        q_themes = list(rules.analyze_text(_question_for_rules(q or "")).get("themes") or [])
        if len(q_themes) == 1:
            return f"theme:{q_themes[0]}"
    except Exception:
        pass
    return "none"


def _has_cue(q_low: str, q_plain: str, cues: tuple) -> bool:
    """Kiểm tra cụm từ khóa theo ranh giới từ (tránh "ưng" khớp "những", "cháy" khớp "chạy")."""
    from .local_llm import strip_accents

    for c in cues:
        if c == "cháy":
            if re.search(r"\bcháy\b", q_low):
                return True
        elif re.search(r"\b" + re.escape(strip_accents(c)) + r"\b", q_plain):
            return True
    return False


def _rank_items_for_question(
    q: str,
    items: List[Dict[str, Any]],
    *,
    semantic_scores: Optional[Dict[str, float]] = None,
) -> List[tuple]:
    """Chấm điểm phản hồi theo mức liên quan tới câu hỏi tự nhiên (có dấu hoặc không dấu)."""
    from .local_llm import strip_accents

    q_low = q.lower()
    q_plain = strip_accents(q_low)
    q_tokens = {tok for tok in re.findall(r"[a-z0-9_]{3,}", q_plain) if tok not in _QUESTION_STOPWORDS}
    try:
        q_analysis = rules.analyze_text(_question_for_rules(q))
        q_themes = set(q_analysis.get("themes") or [])
        q_products = {m["text"].lower() for m in q_analysis.get("product_mentions") or []}
    except Exception:
        q_themes, q_products = set(), set()
    want_neg = _has_cue(q_low, q_plain, _NEG_CUES)
    want_pos = _has_cue(q_low, q_plain, _POS_CUES) and not want_neg
    want_prio = _has_cue(q_low, q_plain, _PRIO_CUES)
    months = {int(a or b) for a, b in _MONTH_RE.findall(q_low) + _MONTH_RE.findall(q_plain)}

    scored = []
    for it in items:
        txt = (it.get("text") or it.get("full_text") or "").lower()
        plain = strip_accents(txt)
        score = sum(1 for tok in q_tokens if tok in plain)
        themes = set(it.get("themes") or [])
        aspects = it.get("aspect_sentiments") or {}
        score += 3 * len(themes & q_themes)
        if q_products and any(p in txt for p in q_products):
            score += 3
        sentiments = set(aspects.values()) | {it.get("sentiment_hint") or ""}
        if want_neg and "negative" in sentiments:
            score += 2
        if want_pos and "positive" in sentiments:
            score += 2
            if "negative" in sentiments:
                score -= 2  # hỏi điều khách khen: ưu tiên phản hồi chỉ khen, đẩy phản hồi vừa khen vừa chê xuống
        if want_prio and it.get("priority_flags"):
            score += 4
        if months:
            ev = str(it.get("event_time") or "")
            if len(ev) >= 7 and ev[5:7].isdigit() and int(ev[5:7]) in months:
                score += 2
            elif ev:
                score -= 1
        if semantic_scores:
            cos = semantic_scores.get(str(it.get("record_id") or ""), 0.0)
            if cos >= 0.45:
                score += 4.0 * cos
        if want_pos and not want_neg and "positive" not in sentiments:
            score = -5
        elif want_neg and not want_pos and "negative" not in sentiments:
            score = -5
        if want_prio and not want_pos and not it.get("priority_flags"):
            score = -5
        scored.append((score, it))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return scored


_DOMAIN_WORDS = (
    "phản hồi", "phan hoi", "khách", "khach", "kiểm duyệt", "kiem duyet", "nps", "csat", "chủ đề", "chu de",
    "cảm xúc", "cam xuc", "giao hàng", "giao hang", "báo giá", "bao gia", "kỹ thuật", "ky thuat", "ưu tiên", "uu tien",
    "phàn nàn", "phan nan", "khen", "chê", "email", "khảo sát", "khao sat", "vụ việc", "vu viec", "sổ hành động",
    "motor", "biến tần", "bien tan", "bảo trì", "bao tri", "tài liệu", "tai lieu", "song nhật", "song nhat",
)


def _question_in_domain(q: str, scored: List[tuple]) -> bool:
    """Câu hỏi rõ ràng thuộc nghiệp vụ phản hồi khách hàng (để không chấp nhận lời từ chối nhầm của mô hình)."""
    low = q.lower()
    if any(w in low for w in _DOMAIN_WORDS):
        return True
    return bool(scored) and scored[0][0] >= 3


_PROMISED_FUTURE_RE = re.compile(
    r"\b(?:toi|minh|chung toi|he thong|tro ly)\s+(?:se(?:\s+tien\s+hanh)?|xin\s+phep)\s+"
    r"(?:nhac(?:\s+nho)?|lien\s+he|gui|theo\s+doi|xu\s+ly|tong\s+hop\s+va\s+bao\s+cao|bao\s+cao"
    r"|chuyen|cap\s+nhat|ghi(?:\s+vao)?|them(?:\s+vao)?|tao|giao|phan\s+cong|dat\s+lich|thong\s+bao|goi)\b"
)
_PROMISED_DONE_RE = re.compile(
    r"\b(?:toi|minh|chung toi|he thong|tro ly)\s+da\s+(?:them|ghi|tao|cap\s+nhat|gui|chuyen)\b"
    r"[^.!?\n]{0,60}\b(?:so\s+hanh\s+dong|viec|nhiem\s+vu)\b"
)


def _has_promised_action(answer: str) -> bool:
    """Chặn trợ lý tự hứa sẽ làm hoặc tự nhận đã ghi/tạo việc vào sổ hành động."""
    from .local_llm import strip_accents

    plain = re.sub(r"\s+", " ", strip_accents((answer or "").lower())).strip()
    return bool(_PROMISED_FUTURE_RE.search(plain) or _PROMISED_DONE_RE.search(plain))


_OVERVIEW_ONLY_RE = re.compile(r"(?:tóm\s+tắt|tom\s+tat|tổng\s+quan|tong\s+quan|tình\s+hình\s+chung|tinh\s+hinh\s+chung|tổng\s+thể|tong\s+the)", re.I)


def _tone_about(item: Dict[str, Any], q_themes: List[str]) -> str:
    """What the feedback says about the themes asked for, as on the themes screen; the overall tone when none is asked."""
    aspects = item.get("aspect_sentiments") or {}
    overall = item.get("sentiment_hint") or "neutral"
    tones = {str(aspects.get(t) or overall).lower() for t in q_themes if t in (item.get("themes") or [])}
    if not tones:
        return str(overall).lower()
    if len(tones) == 1:
        return tones.pop()
    if {"negative", "positive"} <= tones or "mixed" in tones:
        return "mixed"
    return "negative" if "negative" in tones else "positive"


def _themes_in_question(q: str) -> List[str]:
    try:
        return list(rules.analyze_text(_question_for_rules(q or "")).get("themes") or [])
    except Exception:
        return []


def _build_topic_fallback_answer(
    *,
    search_q: str,
    q_intent: str,
    records: List[Dict[str, Any]],
    all_items: List[Dict[str, Any]],
    allow_quotes: bool,
    theme_labels: Dict[str, str],
    suppressed_ids: set,
) -> tuple:
    """Tạo câu trả lời mẫu bám sát chủ đề/ý định đã lọc thay cho đoạn tổng quan chung."""
    if _OVERVIEW_ONLY_RE.search(search_q or ""):
        return None, False
    q_themes = _themes_in_question(search_q)
    if q_intent.startswith("theme:"):
        intent_theme = q_intent.split(":", 1)[1]
        if intent_theme and intent_theme not in q_themes:
            q_themes.append(intent_theme)
    if not q_themes and q_intent == "none":
        return None, False

    if not allow_quotes and q_themes and any(th in suppressed_ids for th in q_themes):
        return "Chủ đề này có ít hơn 5 khách hàng nên số liệu được ẩn.", False

    none_found = ""
    filtered = list(records)
    if q_themes:
        filtered = [it for it in filtered if any(th in (it.get("themes") or []) for th in q_themes)]
    if q_intent == "priority":
        filtered = [it for it in filtered if bool(it.get("priority_flags") or it.get("priority_flag"))]
    elif q_intent in ("negative", "positive"):
        about_theme = filtered
        filtered = [it for it in filtered if matches_sentiment(it, q_intent, q_themes)]
        if q_themes and about_theme and not filtered:
            # Nobody praised or criticised this theme: say so, and show what was said about it instead.
            none_found = "chê" if q_intent == "negative" else "khen"
            filtered = about_theme

    if not filtered:
        return "Chưa có phản hồi nào trong hệ thống nói về nội dung này.", True

    if q_themes and q_intent == "priority":
        scope_phrase = f"ưu tiên về {', '.join(theme_labels.get(t, t) for t in q_themes[:2])}"
    elif q_themes:
        scope_phrase = f"về {', '.join(theme_labels.get(t, t) for t in q_themes[:2])}"
    elif q_intent == "priority":
        scope_phrase = "cần xử lý ưu tiên"
    elif q_intent == "negative":
        scope_phrase = "tiêu cực"
    elif q_intent == "positive":
        scope_phrase = "tích cực"
    else:
        scope_phrase = "liên quan"

    sent_vi = {"positive": "tích cực", "negative": "tiêu cực", "neutral": "trung tính", "mixed": "vừa khen vừa chê"}
    tones = Counter(_tone_about(it, q_themes) for it in filtered)
    neg_cnt, pos_cnt, mix_cnt = tones["negative"], tones["positive"], tones["mixed"]
    sent_parts = []
    if q_intent in ("negative", "positive") and not q_themes:
        # The share is of all feedback, not of the feedback already picked for this question.
        counted = [it for it in all_items if not is_spam_item(it)]
        mixed_all = sum(1 for it in counted if matches_sentiment(it, "mixed"))
        sent_parts.append(f"{round(len(filtered) / len(counted) * 100)}% trên {len(counted)} phản hồi")
        if mixed_all > 0:
            sent_parts.append(f"chưa kể {mixed_all} vừa khen vừa chê")
    elif q_intent in ("negative", "positive"):
        about = sum(1 for it in all_items if any(th in (it.get("themes") or []) for th in q_themes))
        sent_parts.append("khách chê chủ đề này" if q_intent == "negative" else "khách khen chủ đề này")
        sent_parts.append(f"{round(len(filtered) / about * 100)}% trên {about} phản hồi nhắc tới")
    else:
        if neg_cnt > 0:
            sent_parts.append(f"{neg_cnt} tiêu cực")
        if pos_cnt > 0:
            sent_parts.append(f"{pos_cnt} tích cực")
        if mix_cnt > 0:
            sent_parts.append(f"{mix_cnt} vừa khen vừa chê")
        if q_themes and tones["neutral"] > 0:
            sent_parts.append(f"{tones['neutral']} trung tính")
    sent_suffix = f" ({', '.join(sent_parts)})" if sent_parts else ""
    lines = [f"Có {len(filtered)} phản hồi {scope_phrase}{sent_suffix}:"]
    if none_found:
        lines = [f"Chưa có phản hồi nào {none_found} {scope_phrase}. Có {len(filtered)} phản hồi nhắc tới chủ đề này:"]
    for it in filtered[:5]:
        rid = str(it.get("record_id") or "")
        shown_themes = [th for th in (it.get("themes") or []) if allow_quotes or th not in suppressed_ids]
        matching_themes = [th for th in shown_themes if th in q_themes]
        picked_theme = matching_themes[0] if matching_themes else (shown_themes[0] if shown_themes else None)
        tlabel = theme_labels.get(picked_theme, picked_theme) if picked_theme else "Chưa phân loại"
        theme_sent = (it.get("aspect_sentiments") or {}).get(picked_theme) if matching_themes else None
        slabel = sent_vi.get(str(theme_sent or it.get("sentiment_hint") or "neutral").lower(), "trung tính")
        when = _parse_item_date(it)
        date = _fmt_d(when) if when else "không rõ ngày"
        line = f"- [{rid}] {tlabel} · {slabel} · {date}"
        if allow_quotes:
            raw = (it.get("text") or it.get("full_text") or "").strip()
            if raw:
                line += f": {shorten(pii.mask_pii(raw))}"
        lines.append(line)
    return "\n".join(lines), False
_ACTION_Q_RE = re.compile(r"(?:sổ\s+hành\s+động|so\s+hanh\s+dong|việc\s+cần\s+làm|viec\s+can\s+lam|hành\s+động\s+(?:nào|gì|đang))", re.I)
_GENERAL_QUERY_RE = re.compile(
    r"(?:nps|csat|tổng\s+quan|tong\s+quan|tổng\s+thể|tong\s+the|tình\s+hình|tinh\s+hinh|bao\s+nhiêu|bao\s+nhieu"
    r"|chủ\s+đề|chu\s+de|nhiều\s+nhất|nhieu\s+nhat|kiểm\s+duyệt|kiem\s+duyet|định\s+danh|dinh\s+danh"
    r"|sổ\s+hành\s+động|so\s+hanh\s+dong|tháng\s*\d|thang\s*\d)",
    re.I,
)
_GENERIC_QUERY_WORDS = frozenset({
    "phan", "hoi", "dieu", "dao", "vai", "gui", "sep", "ke", "cua", "minh", "ben", "qua", "hon", "moi", "lai", "nua",
    "khac", "ve", "ra", "sao", "nhu", "the", "nao", "co", "ai", "noi", "den", "toi", "chua", "khong",
    "nguyen", "van", "chi", "tiet", "cu", "liet",
})


def _is_no_relevant_data(
    q: str,
    items: List[Dict[str, Any]],
    semantic_scores: Optional[Dict[str, float]],
    *,
    follow_up: bool = False,
) -> bool:
    """True khi câu hỏi nêu chủ đề cụ thể trong phạm vi VoC nhưng không có phản hồi nào liên quan."""
    from .local_llm import strip_accents

    if follow_up or not _has_content_tokens(q):
        return False
    if _GENERAL_QUERY_RE.search(q):
        return False
    q_low = q.lower()
    q_plain = strip_accents(q_low)
    if not any(w in q_low or strip_accents(w) in q_plain for w in _DOMAIN_WORDS):
        return False
    if _has_cue(q_low, q_plain, _PRIO_CUES):
        return False
    try:
        q_analysis = rules.analyze_text(_question_for_rules(q))
        if q_analysis.get("themes") or q_analysis.get("product_mentions"):
            return False
    except Exception:
        pass

    cue_words = {
        w
        for c in (_NEG_CUES + _POS_CUES)
        for w in re.findall(r"[a-z0-9_]{2,}", strip_accents(c))
    }
    skip = _QUESTION_STOPWORDS | _UNCLEAR_WORDS | _GENERIC_QUERY_WORDS | cue_words
    topic_tokens = [tok for tok in re.findall(r"[a-z0-9_]{3,}", q_plain) if tok not in skip]
    if not topic_tokens:
        return False
    for it in items:
        plain = strip_accents((it.get("text") or it.get("full_text") or "").lower())
        if any(tok in plain for tok in topic_tokens):
            return False
    if semantic_scores and max(semantic_scores.values(), default=0.0) >= 0.62:
        return False
    return True


def _check_negative_count_mismatch(q: str, llm_answer: str, visible_themes: List[Dict[str, Any]]):
    """Kiểm tra câu hỏi đếm số phản hồi tiêu cực theo chủ đề; trả về (label, neg, total) nếu mô hình nêu sai số."""
    from .local_llm import strip_accents

    q_plain = strip_accents((q or "").lower())
    asks_neg = any(w in q_plain for w in ("tieu cuc", "che", "phan nan", "than phien"))
    asks_count = any(w in q_plain for w in ("bao nhieu", "may"))
    if not (asks_neg and asks_count):
        return None
    try:
        q_themes = set(rules.analyze_text(_question_for_rules(q)).get("themes") or [])
    except Exception:
        q_themes = set()
    if len(q_themes) != 1:
        return None
    target_tid = next(iter(q_themes))
    theme_obj = next((t for t in visible_themes if t.get("theme_id") == target_tid and not t.get("suppressed")), None)
    if not theme_obj:
        return None
    sb = theme_obj.get("sentiment_breakdown") or {}
    neg_cnt = int(sb.get("negative") or 0)
    total_cnt = int(theme_obj.get("item_count") or 0)
    claimed = re.findall(r"\b(\d+)\s+ph[aả]n\s+h[oồ]i\s+ti[eê]u\s+c[uự]c", llm_answer or "", re.I)
    if any(int(n) != neg_cnt for n in claimed):
        return (theme_obj.get("theme_label") or target_tid, neg_cnt, total_cnt)
    return None


def _build_llm_context(*, role, allow_quotes, metrics, visible_themes, suppressed_labels, relevant, relevant_total, theme_labels, suppressed_ids=frozenset(), actions=()):
    """Dữ liệu đưa cho mô hình: chỉ số liệu đã đếm và phản hồi trong phạm vi quyền."""
    sent_vi = {"positive": "tích cực", "negative": "tiêu cực", "neutral": "trung tính", "mixed": "lẫn lộn"}
    lines = [
        "SỐ LIỆU TỔNG HỢP (do hệ thống đếm, dùng nguyên văn):",
        f"- Tổng phản hồi: {metrics['item_count']}; vụ việc: {metrics['known_case_count']}; khách hàng định danh: {metrics['known_customer_count']}",
        f"- Phản ánh gắn cờ ưu tiên: {metrics['priority_flagged_items']}; chờ kiểm duyệt: {metrics['needs_review_items']}",
        (
            f"- NPS: {metrics['nps']} (tính trên {metrics['nps_valid_responses']} lượt chấm điểm hợp lệ thang 0-10); CSAT: {metrics['csat']}"
            if metrics.get("nps_valid_responses")
            else f"- NPS: {metrics['nps']}; CSAT: {metrics['csat']}"
        ),
        "CHỦ ĐỀ (đủ ngưỡng hiển thị):",
    ]
    for t in visible_themes:
        sb = t.get("sentiment_breakdown") or {}
        neg_cnt = int(sb.get("negative") or 0)
        pos_cnt = int(sb.get("positive") or 0)
        neu_cnt = int(sb.get("neutral") or 0)
        mix_cnt = int(sb.get("mixed") or 0)
        detail = f"tổng {t.get('item_count')}, tiêu cực {neg_cnt}, tích cực {pos_cnt}, trung tính {neu_cnt}"
        if mix_cnt:
            detail += f", lẫn lộn {mix_cnt}"
        lines.append(f"- {t.get('theme_label')}: {detail}")
    if suppressed_labels:
        lines.append("- Các chủ đề bị ẩn số liệu vì dưới 5 khách hàng (không được nêu số): " + ", ".join(suppressed_labels))
    lines.append("SỔ HÀNH ĐỘNG:")
    if actions:
        for act in actions[:10]:
            aid = act.get("id", "")
            title = act.get("title") or ""
            status = act.get("status") or "proposed"
            rdate = act.get("review_date") or "chưa đặt"
            lines.append(f"- [ACT-{aid}] {title} (trạng thái: {status}, hạn review: {rdate})")
    else:
        lines.append("- (trống)")
    lines.append(f"PHẢN HỒI LIÊN QUAN TỚI CÂU HỎI (tìm thấy {relevant_total}, hiển thị {len(relevant)}):")
    ids: List[str] = []
    citations: List[Dict[str, Any]] = []
    masked_texts: List[str] = []
    for it in relevant:
        rid = str(it.get("record_id") or "")
        if not rid:
            continue
        ids.append(rid)
        aspects = it.get("aspect_sentiments") or {}
        # SEC 04: vai trò không có quyền xem từng bản ghi thì không lộ chủ đề đang bị ẩn (dưới 5 khách hàng).
        shown_themes = [th for th in (it.get("themes") or []) if allow_quotes or th not in suppressed_ids]
        theme_desc = "; ".join(
            f"{theme_labels.get(th, th)}: {sent_vi.get(aspects.get(th, ''), aspects.get(th, '') or 'chưa rõ')}"
            for th in shown_themes
        ) or "chưa gán chủ đề"
        date = str(it.get("event_time") or "")[:10] or "không rõ ngày"
        prio = "; CÓ cờ ưu tiên" if it.get("priority_flags") else ""
        raw = it.get("text") or ""
        if allow_quotes:
            content = pii.mask_pii(raw[:220])
            if content:
                masked_texts.append(content)
        else:
            content = "(nội dung gốc cần quyền Kiểm duyệt viên hoặc Quản trị viên)"
        lines.append(f"- [{rid}] ngày {date}, kênh {it.get('channel') or 'không rõ'}; {theme_desc}{prio}. Nội dung: {content}")
        first_theme = (shown_themes or [None])[0]
        citations.append(
            {
                "record_id": rid,
                "product_id": it.get("product_id"),
                "channel": it.get("channel"),
                "theme_label": theme_labels.get(first_theme, first_theme or "") if first_theme else "",
                "sentiment": it.get("sentiment_hint") or "neutral",
                "priority_flag": bool(it.get("priority_flags")),
                "evidence_span": "",
                "excerpt": content[:180],
            }
        )
    if not relevant:
        lines.append("- (không có)")
    return "\n".join(lines), ids, citations, masked_texts


_TIME_DURATION_GUARD_RE = re.compile(
    r"\b(?:tre|cham|sau|mat|khoang|hon|gan|chua\s+giao|may\s+ngay|nhieu\s+ngay)\s+(?:\d+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|may|nhieu|vai)\s+(?:ngay|tuan|thang)\b"
    r"|\b(?:tre|cham|sau|mat)\s+\d+\s+(?:ngay|tuan|thang)\b"
)
_TIME_RANGE_DM_RE = re.compile(
    r"\btu\s+(?:ngay\s+)?(\d{1,2})[/\-](\d{1,2})(?:[/\-](20\d{2}|\d{2}))?\s+(?:den|toi|-)\s+(?:ngay\s+)?(\d{1,2})[/\-](\d{1,2})(?:[/\-](20\d{2}|\d{2}))?\b"
)
_TIME_ISO_DATE_RE = re.compile(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b")
_TIME_DM_DATE_RE = re.compile(r"\b(?:ngay\s+)?(\d{1,2})[/\-](\d{1,2})(?:[/\-](20\d{2}|\d{2}))?\b")
_TIME_N_DAYS_RE = re.compile(r"\b(\d{1,3})\s+ngay\s+(?:qua|gan\s+day|vua\s+qua)\b")
_TIME_MONTH_RE = re.compile(r"\bthang\s+(\d{1,2})(?:[/\-](20\d{2}|\d{2}))?\b")
_TIME_LATEST_RE = re.compile(r"(?:(\d{1,2})\s+(?:phan\s+hoi\s+)?)?\b(?:moi\s+nhat|gan\s+day\s+nhat|gan\s+nhat)\b")
_TIME_OLDEST_RE = re.compile(r"(?:(\d{1,2})\s+(?:phan\s+hoi\s+)?)?\b(?:cu\s+nhat|dau\s+tien|som\s+nhat)\b")
_TIME_SORT_RE = re.compile(r"\b(?:xep|sap\s+xep)?\s*theo\s+(?:ngay|thoi\s+gian)\b")
_TIME_DATES_ONLY_RE = re.compile(r"\b(?:coi\s+ngay|xem\s+ngay|ngay\s+phat\s+sinh|ngay\s+nao|khi\s+nao|luc\s+nao)\b")
_VOC_TIME_CONTEXT_RE = re.compile(
    r"\b(?:phan\s+hoi|y\s+kien|gop\s+y|danh\s+gia|khach(?:\s+hang)?|khieu\s+nai|phan\s+anh|su\s+co|uu\s+tien|khen|che|bao\s+tri|giao\s+hang|bao\s+gia|ky\s+thuat|thiet\s+bi|san\s+pham|nps|csat)\b"
)


def _norm_year(y_raw: Optional[str], default_year: int) -> int:
    if not y_raw:
        return default_year
    y = int(y_raw)
    return 2000 + y if y < 100 else y


def _safe_date(y: int, m: int, d: int) -> Optional[datetime.date]:
    try:
        return datetime.date(y, m, d)
    except ValueError:
        return None


def _fmt_d(d: datetime.date) -> str:
    return d.strftime("%d/%m/%Y")


def _parse_item_date(it: Dict[str, Any]) -> Optional[datetime.date]:
    raw = str(it.get("event_time") or "")[:10]
    if len(raw) != 10:
        return None
    try:
        return datetime.date.fromisoformat(raw)
    except ValueError:
        return None


def _parse_time_scope(
    q: str,
    today: Optional[datetime.date] = None,
    latest_data_year: Optional[int] = None,
) -> Optional[Dict[str, Any]]:
    from .local_llm import strip_accents

    plain = re.sub(r"\s+", " ", strip_accents((q or "").lower())).strip()
    if not plain:
        return None
    # Bỏ cụm thời lượng trong nội dung trước khi nhận diện câu hỏi ngày/thời gian.
    cleaned = _TIME_DURATION_GUARD_RE.sub(" ", plain)
    ref_today = today or datetime.date.today()
    default_year = latest_data_year or ref_today.year

    m_range = _TIME_RANGE_DM_RE.search(cleaned)
    if m_range:
        d1, m1, y1, d2, m2, y2 = m_range.groups()
        yr2 = _norm_year(y2, default_year)
        yr1 = _norm_year(y1, yr2)
        s = _safe_date(yr1, int(m1), int(d1))
        e = _safe_date(yr2, int(m2), int(d2))
        if s and e:
            if s > e:
                s, e = e, s
            return {"kind": "range", "start": s, "end": e, "label": f"từ {_fmt_d(s)} đến {_fmt_d(e)}"}

    m_iso = _TIME_ISO_DATE_RE.search(cleaned)
    if m_iso:
        y, m, d = map(int, m_iso.groups())
        dt = _safe_date(y, m, d)
        if dt:
            return {"kind": "date", "start": dt, "end": dt, "label": f"ngày {_fmt_d(dt)}"}

    m_dm = _TIME_DM_DATE_RE.search(cleaned)
    if m_dm:
        d, m, y_raw = m_dm.groups()
        dt = _safe_date(_norm_year(y_raw, default_year), int(m), int(d))
        if dt:
            return {"kind": "date", "start": dt, "end": dt, "label": f"ngày {_fmt_d(dt)}"}

    if re.search(r"\bhom\s+nay\b", cleaned):
        if _VOC_TIME_CONTEXT_RE.search(cleaned):
            return {"kind": "range", "start": ref_today, "end": ref_today, "label": "hôm nay"}
        return None
    if re.search(r"\bhom\s+qua\b", cleaned):
        if _VOC_TIME_CONTEXT_RE.search(cleaned):
            yest = ref_today - datetime.timedelta(days=1)
            return {"kind": "range", "start": yest, "end": yest, "label": "hôm qua"}
        return None

    m_nd = _TIME_N_DAYS_RE.search(cleaned)
    if m_nd:
        n = max(1, min(365, int(m_nd.group(1))))
        s = ref_today - datetime.timedelta(days=n - 1)
        return {"kind": "range", "start": s, "end": ref_today, "label": f"{n} ngày qua"}

    if re.search(r"\btuan\s+nay\b", cleaned):
        s = ref_today - datetime.timedelta(days=ref_today.weekday())
        e = s + datetime.timedelta(days=6)
        return {"kind": "range", "start": s, "end": e, "label": "tuần này"}
    if re.search(r"\btuan\s+truoc\b", cleaned):
        s = ref_today - datetime.timedelta(days=ref_today.weekday() + 7)
        e = s + datetime.timedelta(days=6)
        return {"kind": "range", "start": s, "end": e, "label": "tuần trước"}

    if re.search(r"\bthang\s+nay\b", cleaned):
        last_d = calendar.monthrange(ref_today.year, ref_today.month)[1]
        s = datetime.date(ref_today.year, ref_today.month, 1)
        e = datetime.date(ref_today.year, ref_today.month, last_d)
        return {"kind": "range", "start": s, "end": e, "label": "tháng này"}
    if re.search(r"\bthang\s+truoc\b", cleaned):
        pm_year = ref_today.year if ref_today.month > 1 else ref_today.year - 1
        pm_month = ref_today.month - 1 if ref_today.month > 1 else 12
        last_d = calendar.monthrange(pm_year, pm_month)[1]
        s = datetime.date(pm_year, pm_month, 1)
        e = datetime.date(pm_year, pm_month, last_d)
        return {"kind": "range", "start": s, "end": e, "label": "tháng trước"}

    m_mon = _TIME_MONTH_RE.search(cleaned)
    if m_mon:
        m_num = int(m_mon.group(1))
        if 1 <= m_num <= 12:
            yr = _norm_year(m_mon.group(2), default_year)
            last_d = calendar.monthrange(yr, m_num)[1]
            s = datetime.date(yr, m_num, 1)
            e = datetime.date(yr, m_num, last_d)
            lbl = f"tháng {m_num}/{yr}" if m_mon.group(2) else f"tháng {m_num}"
            return {"kind": "range", "start": s, "end": e, "label": lbl}

    m_lat = _TIME_LATEST_RE.search(cleaned)
    if m_lat:
        lim = int(m_lat.group(1)) if m_lat.group(1) else None
        return {"kind": "latest", "limit": lim, "label": f"{lim} phản hồi mới nhất" if lim else "mới nhất"}

    m_old = _TIME_OLDEST_RE.search(cleaned)
    if m_old:
        lim = int(m_old.group(1)) if m_old.group(1) else None
        return {"kind": "oldest", "limit": lim, "label": f"{lim} phản hồi cũ nhất" if lim else "cũ nhất"}

    if _TIME_SORT_RE.search(cleaned):
        return {"kind": "sort_by_date", "limit": None, "label": "theo ngày phát sinh"}

    if _TIME_DATES_ONLY_RE.search(cleaned):
        return {"kind": "dates_only", "limit": None, "label": "ngày phát sinh"}

    return None


_MONTH_PAIR_RE = re.compile(r"\bthang\s+(\d{1,2})\s+(?:va|voi|so\s+voi)\s+(\d{1,2})\b(?!\s*(?:ngay|phan\s+hoi|[/\-]))")
_COMPARE_STRONG_RE = re.compile(r"\bso\s+(?:voi|sanh)\b")
_COMPARE_CUE_RE = re.compile(r"\b(?:so\s+voi|so\s+sanh|thay\s+doi|bien\s+dong|tang|giam|khac|hon|xau\s+di|tot\s+len)\b")
_LOW_SAMPLE_MONTH = 30


def _parse_month_comparison(
    q: str, today: Optional[datetime.date], latest_date: Optional[datetime.date]
) -> Optional[tuple]:
    """Return (newer, older) months as 'YYYY-MM' when the question compares two months, else None."""
    from .local_llm import strip_accents
    from ..web.adapters import previous_month

    plain = re.sub(r"\s+", " ", strip_accents((q or "").lower())).strip()
    ref_today = today or datetime.date.today()
    default_year = latest_date.year if latest_date else ref_today.year
    mentions = [(int(m.group(1)), m.group(2)) for m in _TIME_MONTH_RE.finditer(plain)]
    pair = _MONTH_PAIR_RE.search(plain)
    if pair:
        mentions = [(int(pair.group(1)), None), (int(pair.group(2)), None)]
    if any(not 1 <= m <= 12 for m, _ in mentions):
        return None
    if len(mentions) >= 2 and _COMPARE_CUE_RE.search(plain):
        (m1, y1), (m2, y2) = mentions[:2]
        year1, year2 = _norm_year(y1, default_year), _norm_year(y2, default_year)
        # "tháng 1 so với tháng 12" crosses the new year.
        if not y1 and not y2 and {m1, m2} == {1, 12}:
            year1, year2 = (year1 - 1, year2) if m1 == 12 else (year1, year2 - 1)
        months = sorted({f"{year1}-{m1:02d}", f"{year2}-{m2:02d}"}, reverse=True)
        return tuple(months) if len(months) == 2 else None
    if not re.search(r"\bthang\s+truoc\b", plain):
        return None
    if len(mentions) == 1 and _COMPARE_CUE_RE.search(plain):
        newer = f"{_norm_year(mentions[0][1], default_year)}-{mentions[0][0]:02d}"
        return newer, previous_month(newer)
    this_month = bool(re.search(r"\bthang\s+nay\b", plain))
    if not mentions and (_COMPARE_STRONG_RE.search(plain) or (this_month and _COMPARE_CUE_RE.search(plain))):
        newer = f"{ref_today.year}-{ref_today.month:02d}"
        return newer, previous_month(newer)
    return None


def _maybe_answer_month_comparison(
    *,
    q_core: str,
    search_q: str,
    q_intent: str,
    items: List[Dict[str, Any]],
    allow_quotes: bool,
    suppressed_ids: set,
    hidden_months: set,
    theme_labels: Dict[str, str],
    today: Optional[datetime.date],
    units: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """Compare two months with counted numbers only; no cause is guessed."""
    from ..web.adapters import previous_month

    by_month: Dict[str, List[Dict[str, Any]]] = {}
    latest_date = None
    for it in items:
        dt = _parse_item_date(it)
        if dt is None:
            continue
        by_month.setdefault(f"{dt.year}-{dt.month:02d}", []).append(it)
        latest_date = max(latest_date or dt, dt)
    months = _parse_month_comparison(q_core, today, latest_date)
    if months is None:
        return None

    try:
        q_themes = list(rules.analyze_text(_question_for_rules(search_q or "")).get("themes") or [])
    except Exception:
        q_themes = []
    if q_intent.startswith("theme:") and q_intent.split(":", 1)[1] not in q_themes:
        q_themes.append(q_intent.split(":", 1)[1])

    def label(month: str) -> str:
        return f"tháng {month[5:7]}/{month[:4]}"

    def reply(answer: str, intent: str = "month_comparison") -> Dict[str, Any]:
        return {
            "answer": answer,
            "intent": intent,
            "blocked_by_rfp": False,
            "chart_spec": None,
            "citations": [],
            "grounded_metrics": {
                "item_count": int(units.get("item_count", 0) or 0),
                "known_case_count": int(units.get("known_case_count", 0) or 0),
                "known_customer_count": int(units.get("known_customer_count", 0) or 0),
                "priority_flagged_items": int(units.get("priority_flagged_items", 0) or 0),
                "needs_review_items": int(units.get("needs_review_items", 0) or 0),
            },
            "answer_source": "deterministic",
            "retrieval": "deterministic",
        }

    lines: List[str] = []
    newer, older = months
    plain_relative = _TIME_MONTH_RE.search(_strip_plain(q_core)) is None
    if plain_relative and newer not in by_month and latest_date is not None:
        # "tháng này so với tháng trước" asked before this month has any data.
        lines.append(f"{label(newer).capitalize()} chưa có phản hồi, nên tôi so tháng gần nhất có dữ liệu.")
        newer = max(by_month)
        older = previous_month(newer)

    if not allow_quotes and (hidden_months & {newer, older} or any(t in suppressed_ids for t in q_themes)):
        return reply(" ".join(lines + ["Phần này có ít hơn 5 khách hàng nên số liệu được ẩn, chưa so sánh được."]))

    def rows_of(month: str) -> List[tuple]:
        out = []
        for it in by_month.get(month, []):
            overall = (it.get("sentiment_hint") or "neutral").lower()
            if q_themes:
                aspects = it.get("aspect_sentiments") or {}
                hits = [str(aspects.get(t) or overall).lower() for t in q_themes if t in (it.get("themes") or [])]
                if hits:
                    out.append((it, "negative" in hits))
            else:
                out.append((it, overall == "negative"))
        return out

    new_rows, old_rows = rows_of(newer), rows_of(older)
    if not allow_quotes and q_themes:
        for rows in (new_rows, old_rows):
            if rows and len({customer_of(it) for it, _ in rows} - {""}) < MIN_CUSTOMERS:
                return reply(" ".join(lines + ["Phần này có ít hơn 5 khách hàng nên số liệu được ẩn, chưa so sánh được."]))
    scope = " về " + ", ".join(theme_labels.get(t, t) for t in q_themes[:2]) if q_themes else ""
    empty = [m for m, rows in ((newer, new_rows), (older, old_rows)) if not rows]
    if empty:
        lines.append(f"Chưa so sánh được: {' và '.join(label(m) for m in empty)} không có phản hồi nào{scope}.")
        return reply(" ".join(lines), "no_relevant_data")

    new_neg, old_neg = sum(n for _, n in new_rows), sum(n for _, n in old_rows)
    new_pct, old_pct = int(new_neg * 100 / len(new_rows) + 0.5), int(old_neg * 100 / len(old_rows) + 0.5)
    diff = new_pct - old_pct
    trend = "không đổi" if diff == 0 else f"{'tăng' if diff > 0 else 'giảm'} {abs(diff)} điểm phần trăm"
    lines.append(f"Tỷ lệ tiêu cực{scope} {label(newer)} {trend} so với {label(older)}.")
    for month, rows, neg, pct in ((newer, new_rows, new_neg, new_pct), (older, old_rows, old_neg, old_pct)):
        lines.append(f"- {label(month).capitalize()}: {len(rows)} phản hồi, {neg} tiêu cực ({pct}%).")
    if not q_themes:
        for month in (newer, older):
            counts: Dict[str, int] = {}
            for it in by_month[month]:
                for theme, value in (it.get("aspect_sentiments") or {}).items():
                    if str(value).lower() == "negative" and theme in theme_labels and theme != "spam":
                        if allow_quotes or theme not in suppressed_ids:
                            counts[theme] = counts.get(theme, 0) + 1
            if counts and (allow_quotes or max(counts.values()) >= 5):
                top = max(counts, key=lambda t: (counts[t], t))
                lines.append(f"- Bị chê nhiều nhất {label(month)}: {theme_labels[top]} ({counts[top]} phản hồi).")
    small = [f"{label(m)} chỉ có {len(r)}" for m, r in ((newer, new_rows), (older, old_rows)) if len(r) < _LOW_SAMPLE_MONTH]
    if small:
        lines.append(f"Lưu ý: {', '.join(small)} phản hồi, quá ít để kết luận chắc chắn.")
    elif max(len(new_rows), len(old_rows)) >= 5 * min(len(new_rows), len(old_rows)):
        lines.append("Lưu ý: số phản hồi hai tháng chênh nhau nhiều, nên chỉ xem kết quả này để tham khảo.")
    return reply("\n".join(lines))


def _strip_plain(q: str) -> str:
    from .local_llm import strip_accents

    return re.sub(r"\s+", " ", strip_accents((q or "").lower())).strip()


def _maybe_answer_time_query(
    *,
    q_core: str,
    search_q: str,
    q_intent: str,
    follow_up: bool,
    items: List[Dict[str, Any]],
    clean_history: List[Dict[str, str]],
    allow_quotes: bool,
    suppressed_ids: set,
    theme_labels: Dict[str, str],
    today: Optional[datetime.date],
    units: Dict[str, Any],
    nps: Dict[str, Any],
    csat: Dict[str, Any],
    cov: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    from . import local_llm

    dated_items: List[tuple] = []
    for it in items:
        dt = _parse_item_date(it)
        if dt is not None:
            dated_items.append((dt, it))
    missing_date_count = len(items) - len(dated_items)
    latest_item_date = max((d for d, _ in dated_items), default=None)
    scope = _parse_time_scope(
        q_core,
        today=today,
        latest_data_year=latest_item_date.year if latest_item_date else None,
    )
    if scope is None:
        return None

    try:
        q_themes = list(rules.analyze_text(_question_for_rules(search_q or "")).get("themes") or [])
    except Exception:
        q_themes = []
    if q_intent.startswith("theme:"):
        th = q_intent.split(":", 1)[1]
        if th and th not in q_themes:
            q_themes.append(th)

    grounded_metrics = {
        "item_count": int(units.get("item_count", 0) or 0),
        "known_case_count": int(units.get("known_case_count", 0) or 0),
        "known_customer_count": int(units.get("known_customer_count", 0) or 0),
        "priority_items": int(units.get("priority_flagged_items", 0) or 0),
        "priority_flagged_items": int(units.get("priority_flagged_items", 0) or 0),
        "needs_review_items": int(units.get("needs_review_items", 0) or 0),
        "analyzed_count": int(units.get("item_count", 0) or 0),
        "reviewed_count": int(cov.get("reviewed_items", 0) or 0),
        "nps": nps.get("nps_score") if nps.get("available") else "Chưa có dữ liệu",
        "csat": f"{csat['score_pct']}%" if isinstance(csat, dict) and csat.get("score_pct") is not None else "Chưa có dữ liệu",
    }

    def _build_citation(it: Dict[str, Any]) -> Dict[str, Any]:
        raw_txt = it.get("text") or it.get("full_text") or ""
        shown_themes = [th for th in (it.get("themes") or []) if allow_quotes or th not in suppressed_ids]
        matching_themes = [th for th in shown_themes if th in q_themes]
        first_theme = matching_themes[0] if matching_themes else (shown_themes[0] if shown_themes else None)
        theme_label = theme_labels.get(first_theme, first_theme or "") if first_theme else ""
        excerpt_txt = pii.mask_pii(raw_txt[:180]) if allow_quotes else "[Nội dung gốc cần quyền Kiểm duyệt viên hoặc Quản trị viên]"
        return {
            "record_id": it.get("record_id"),
            "product_id": it.get("product_id"),
            "channel": it.get("channel"),
            "theme_label": theme_label,
            "sentiment": it.get("sentiment_hint") or it.get("overall_sentiment") or "neutral",
            "priority_flag": bool(it.get("priority_flags") or it.get("priority_flag")),
            "evidence_span": "",
            "excerpt": excerpt_txt,
        }

    def _reply(ans: str, intent_val: str, cits: List[Dict[str, Any]]) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "answer": ans,
            "intent": intent_val,
            "blocked_by_rfp": False,
            "chart_spec": None,
            "citations": cits,
            "grounded_metrics": grounded_metrics,
            "answer_source": "deterministic",
            "retrieval": "deterministic",
        }
        if follow_up:
            out["resolved_question"] = search_q
        return out

    if not allow_quotes and q_themes and any(th in suppressed_ids for th in q_themes):
        return _reply("Chủ đề này có ít hơn 5 khách hàng nên số liệu được ẩn.", "time_query", [])

    sent_vi = {"positive": "tích cực", "negative": "tiêu cực", "neutral": "trung tính", "mixed": "vừa khen vừa chê"}
    kind = scope["kind"]

    if kind == "dates_only":
        by_id = {str(it.get("record_id") or "").upper(): it for it in items if it.get("record_id")}
        hist_items: List[Dict[str, Any]] = []
        seen_ids: set = set()
        for h in reversed(clean_history):
            for cid in local_llm.cited_ids(h.get("content") or ""):
                up = cid.upper()
                if up in by_id and up not in seen_ids:
                    seen_ids.add(up)
                    hist_items.append(by_id[up])
            if hist_items:
                break

        if hist_items:
            lines = [f"Ngày phát sinh của {len(hist_items)} phản hồi đã nhắc:"]
            for it in hist_items[:8]:
                rid = str(it.get("record_id") or "")
                dt = _parse_item_date(it)
                d_str = _fmt_d(dt) if dt else "không có ngày phát sinh"
                shown_themes = [th for th in (it.get("themes") or []) if allow_quotes or th not in suppressed_ids]
                tlabel = theme_labels.get(shown_themes[0], shown_themes[0]) if shown_themes else "Chưa phân loại"
                slabel = sent_vi.get((it.get("sentiment_hint") or "neutral").lower(), "trung tính")
                line = f"- [{rid}] {d_str} · {tlabel} · {slabel}"
                if allow_quotes:
                    raw = (it.get("text") or it.get("full_text") or "").strip()
                    if raw:
                        line += f": {shorten(pii.mask_pii(raw))}"
                lines.append(line)
            return _reply("\n".join(lines), "time_query", [_build_citation(it) for it in hist_items[:8]])

        newest = sorted(dated_items, key=lambda pair: (pair[0], str(pair[1].get("event_time") or "")), reverse=True)[:5]
        lines = ["5 phản hồi mới nhất trong hệ thống:"]
        for dt, it in newest:
            rid = str(it.get("record_id") or "")
            shown_themes = [th for th in (it.get("themes") or []) if allow_quotes or th not in suppressed_ids]
            tlabel = theme_labels.get(shown_themes[0], shown_themes[0]) if shown_themes else "Chưa phân loại"
            slabel = sent_vi.get((it.get("sentiment_hint") or "neutral").lower(), "trung tính")
            line = f"- [{rid}] {_fmt_d(dt)} · {tlabel} · {slabel}"
            if allow_quotes:
                raw = (it.get("text") or it.get("full_text") or "").strip()
                if raw:
                    line += f": {shorten(pii.mask_pii(raw))}"
            lines.append(line)
        lines.append("Bạn muốn xem ngày của phản hồi nào? Ví dụ: phản hồi tuần trước, phản hồi ngày 12/11.")
        return _reply("\n".join(lines), "time_query", [_build_citation(it) for _, it in newest])

    filtered = list(dated_items)
    if q_themes:
        filtered = [(d, it) for d, it in filtered if any(th in (it.get("themes") or []) for th in q_themes)]
    if q_intent == "priority":
        filtered = [(d, it) for d, it in filtered if bool(it.get("priority_flags") or it.get("priority_flag"))]
    elif q_intent in ("negative", "positive"):
        filtered = [(d, it) for d, it in filtered if matches_sentiment(it, q_intent, q_themes)]

    if kind in ("date", "range"):
        start, end = scope["start"], scope["end"]
        filtered = [(d, it) for d, it in filtered if start <= d <= end]
        filtered.sort(key=lambda pair: (pair[0], str(pair[1].get("event_time") or "")), reverse=True)
    elif kind == "oldest":
        filtered.sort(key=lambda pair: (pair[0], str(pair[1].get("event_time") or "")))
    else:
        filtered.sort(key=lambda pair: (pair[0], str(pair[1].get("event_time") or "")), reverse=True)

    scope_bits = [scope["label"]]
    if q_intent == "priority":
        scope_bits.append("cần xử lý ưu tiên")
    elif q_intent == "negative":
        scope_bits.append("tiêu cực")
    elif q_intent == "positive":
        scope_bits.append("tích cực")
    if q_themes:
        scope_bits.append("về " + ", ".join(theme_labels.get(t, t) for t in q_themes[:2]))
    scope_desc = " ".join(scope_bits)

    if not filtered:
        if kind in ("date", "range"):
            msg = f"Không có phản hồi nào {scope_desc} ({_fmt_d(scope['start'])} – {_fmt_d(scope['end'])})."
        else:
            msg = f"Không có phản hồi nào {scope_desc}."
        if latest_item_date:
            msg += f" Phản hồi gần nhất trong hệ thống là ngày {_fmt_d(latest_item_date)}."
        if missing_date_count > 0:
            msg += f" {missing_date_count} phản hồi không có ngày phát sinh nên không được tính."
        return _reply(msg, "no_relevant_data", [])

    lim = scope.get("limit")
    if lim:
        filtered = filtered[:lim]

    tones = Counter(_tone_about(it, q_themes) for _, it in filtered)
    neg_cnt, pos_cnt, mix_cnt = tones["negative"], tones["positive"], tones["mixed"]
    sent_parts = []
    if q_intent != "negative" and neg_cnt > 0:
        sent_parts.append(f"{neg_cnt} tiêu cực")
    if q_intent != "positive" and pos_cnt > 0:
        sent_parts.append(f"{pos_cnt} tích cực")
    if mix_cnt > 0:
        sent_parts.append(f"{mix_cnt} vừa khen vừa chê")
    sent_suffix = f" ({', '.join(sent_parts)})" if sent_parts else ""

    lines = [f"Có {len(filtered)} phản hồi {scope_desc}{sent_suffix}:"]
    for dt, it in filtered[:8]:
        rid = str(it.get("record_id") or "")
        shown_themes = [th for th in (it.get("themes") or []) if allow_quotes or th not in suppressed_ids]
        matching_themes = [th for th in shown_themes if th in q_themes]
        picked_theme = matching_themes[0] if matching_themes else (shown_themes[0] if shown_themes else None)
        tlabel = theme_labels.get(picked_theme, picked_theme) if picked_theme else "Chưa phân loại"
        slabel = sent_vi.get(_tone_about(it, [picked_theme] if matching_themes else []), "trung tính")
        line = f"- [{rid}] {_fmt_d(dt)} · {tlabel} · {slabel}"
        if allow_quotes:
            raw = (it.get("text") or it.get("full_text") or "").strip()
            if raw:
                line += f": {shorten(pii.mask_pii(raw))}"
        lines.append(line)
    if len(filtered) > 8:
        lines.append(f"… và {len(filtered) - 8} phản hồi khác.")
    if missing_date_count > 0:
        lines.append(f"{missing_date_count} phản hồi không có ngày phát sinh nên không được tính.")
    return _reply("\n".join(lines), "time_query", [_build_citation(it) for _, it in filtered[:8]])
