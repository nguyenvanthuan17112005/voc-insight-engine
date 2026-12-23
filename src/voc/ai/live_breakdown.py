"""Break one typed sentence into the steps the live demo screen plays back.

Same reading as imported feedback: rules first, then the model on this machine. Nothing is stored
and nothing leaves the machine, whatever the external AI settings are.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .. import pii, rules
from ..ai_client import _apply_local_model, load_ai_config
from ..intake_controls import normalize_text

MAX_LIVE_CHARS = 600

_PII_KINDS = (
    ("email", pii.EMAIL_RE, 0),
    ("số điện thoại", pii.PHONE_RE, 0),
    ("số định danh", pii.ID_NUMBER_RE, 0),
    ("tên người", pii.SIGNATURE_NAME_RE, 2),
)
# A dot only ends an idea before a space, so "7.5kW" stays whole.
_BREAK_RE = re.compile(
    r"[,;!?\n]+|\.+(?=\s|$)|\b(?:nhưng|tuy\s+nhiên|tuy\s+vậy|song|mặc\s+dù|nhung|tuy\s+nhien|but)\b", re.IGNORECASE
)
_SENTENCE_END_RE = re.compile(r"[.!?\n]")
_REASON_VI = {
    "no_supported_theme": "Máy chưa thấy ý nào thuộc các chủ đề đang theo dõi.",
    "no_complaint_statement": "“Không phàn nàn” chưa chắc là khen.",
    "possible_sarcasm_or_contradiction": "Câu vừa có lời khen vừa có lời chê, có thể là nói mỉa.",
    "model_low_confidence": "Máy chưa đủ chắc về chủ đề.",
    "exceeds_five_themes": "Câu có quá nhiều chủ đề.",
    "many_themes": "Câu nói nhiều chuyện cùng lúc, dễ gắn nhầm.",
    "model_disagrees": "Quy tắc và mô hình đoán khen chê khác nhau.",
    "weak_sentiment": "Câu không có từ khen chê rõ ràng.",
}


def _overlaps(start: int, end: int, spans: List[Dict[str, Any]]) -> bool:
    return any(start < s["end"] and s["start"] < end for s in spans)


def _private_spans(text: str) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for kind, pattern, group in _PII_KINDS:
        for m in pattern.finditer(text):
            if not _overlaps(m.start(group), m.end(group), out):
                out.append({"start": m.start(group), "end": m.end(group), "kind": kind})
    return sorted(out, key=lambda s: s["start"])


def _parts(text: str, private: List[Dict[str, Any]]) -> List[Tuple[int, int, bool]]:
    """(start, end, starts a new sentence) of every idea in the text."""
    out: List[Tuple[int, int, bool]] = []
    pos, new_sentence = 0, True

    def push(start: int, end: int) -> bool:
        piece = text[start:end]
        if not re.search(r"\w", piece):
            return False
        left = start + len(piece) - len(piece.lstrip())
        out.append((left, start + len(piece.rstrip()), new_sentence))
        return True

    for m in _BREAK_RE.finditer(text):
        if _overlaps(m.start(), m.end(), private):
            continue
        if push(pos, m.start()):
            new_sentence = False
        new_sentence = new_sentence or bool(_SENTENCE_END_RE.search(m.group()))
        pos = m.end()
    push(pos, len(text))
    return out


def _cues(piece: str, offset: int, library: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Words that made the rules hear praise or a complaint, longest first."""
    plain = not rules._has_vietnamese_diacritics(piece)
    found: List[Dict[str, Any]] = []
    for tone, words in (
        ("negative", list(library["negative_hints"]) + (rules.UNACCENTED_NEGATIVE_HINTS if plain else [])),
        ("positive", list(library["positive_hints"]) + (rules.UNACCENTED_POSITIVE_HINTS if plain else [])),
    ):
        for word in words:
            for start, end, _ in rules._find_all_spans(piece, word):
                said = tone
                if not word.lower().strip().startswith(rules.SELF_NEGATED_PREFIXES) and rules._is_negated_before(piece, start):
                    said = "neutral" if tone == "negative" else "negative"
                found.append({"start": offset + start, "end": offset + end, "tone": said})
    kept: List[Dict[str, Any]] = []
    for cue in sorted(found, key=lambda c: (c["start"] - c["end"], c["start"])):
        if not _overlaps(cue["start"], cue["end"], kept):
            kept.append(cue)
    return sorted(kept, key=lambda c: c["start"])


def live_breakdown(text: str, theme_labels: Dict[str, str], config_dir: Optional[Path] = None) -> Dict[str, Any]:
    text = normalize_text(text).strip()
    if not text:
        raise ValueError("Hãy gõ một câu phản hồi.")
    if len(text) > MAX_LIVE_CHARS:
        raise ValueError(f"Câu thử dài tối đa {MAX_LIVE_CHARS} ký tự.")

    result = rules.analyze_text(text, config_dir=config_dir)
    if load_ai_config(config_dir).get("local_model_enabled"):
        result = _apply_local_model(result, text)
    injected, _ = pii.detect_prompt_injection(text)
    library = rules.load_keyword_library(config_dir)
    private = _private_spans(text)
    evidence = result.get("evidence") or []
    themes = result.get("themes") or []
    basis = result.get("aspect_sentiment_basis") or {}
    sentiments = result.get("aspect_sentiments") or {}
    from_model = set(result.get("local_model_added_themes") or [])

    pieces: List[Dict[str, Any]] = []
    last: List[str] = []
    for start, end, new_sentence in _parts(text, private):
        if new_sentence:
            last = []
        found: List[str] = []
        for ev in evidence:
            theme = str(ev.get("label") or "").replace("model:", "")
            if ev.get("type") == "theme" and theme in themes and ev["start"] < end and start < ev["end"] and theme not in found:
                found.append(theme)
        cues = [c for c in _cues(text[start:end], start, library) if not _overlaps(c["start"], c["end"], private)]
        # "Giao nhanh thật, đợi 2 tuần": a remark without its own subject goes on about the one before.
        owners = found or (last[-1:] if cues else [])
        if found:
            last = found
        pieces.append({"start": start, "end": end, "themes": owners, "cues": cues})

    aspects = []
    for theme in themes:
        own = [p for p in pieces if theme in p["themes"]]
        sentiment = str(sentiments.get(theme) or "neutral")
        words = {pii.mask_pii(text[c["start"]:c["end"]]) for p in own for c in p["cues"] if sentiment == "mixed" or c["tone"] == sentiment}
        aspects.append({
            "theme_id": theme,
            "theme_label": theme_labels.get(theme, theme),
            "sentiment": sentiment,
            "quotes": [pii.mask_pii(text[p["start"]:p["end"]]) for p in own],
            "cue_words": sorted(words),
            "by_model": theme in from_model or (basis.get(theme) == "fallback" and sentiment != "neutral"),
        })
    aspects.sort(key=lambda a: next((p["start"] for p in pieces if a["theme_id"] in p["themes"]), len(text)))

    priority = [
        {"start": ev["start"], "end": ev["end"], "word": ev.get("quote") or text[ev["start"]:ev["end"]]}
        for ev in evidence if ev.get("type") == "priority"
    ]
    needs_review = bool(result.get("needs_review")) or injected
    reason = "Câu có nội dung ra lệnh cho máy." if injected else _REASON_VI.get(str(result.get("needs_review_reason") or ""), "")
    return {
        "text": text,
        "private": private,
        "pieces": pieces,
        "aspects": aspects,
        "priority": priority,
        "products": [m["text"] for m in result.get("product_mentions") or []],
        "overall": result.get("sentiment_hint") or "neutral",
        "needs_review": needs_review,
        "review_reason": reason if needs_review else "",
        "model_used": bool(result.get("local_model_used")),
        "stored": False,
    }