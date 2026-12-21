"""Rule-based priority flagging, theme tagging, and citation span extraction.

Follows core principles:
- Every theme or priority flag includes exact character offsets in the source text.
- Priority flags are strictly rule-based from configs/priority_keywords.csv.
- Sentiment is a heuristic hint only and never replaces NPS/CSAT.
"""
import csv
import json
from pathlib import Path
import re
import unicodedata


DEFAULT_CONFIG_DIR = Path(__file__).resolve().parents[2] / "configs"

THEME_KEYWORDS = {
    "response_time": [
        "trả lời", "phản hồi", "chậm", "lâu", "chưa ai", "hỗ trợ",
        # SongNhat draft (pending sales/service owner approval): hotline and Zalo follow-up
        "chưa phản hồi", "không nghe máy", "không ai nghe máy", "gọi hotline", "nhắn zalo",
    ],
    "quotation_clarity": [
        "báo giá", "hạng mục", "chi phí", "phần vận chuyển", "rõ ràng",
        # SongNhat draft: clarity of the offer only; price level stays excluded (taxonomy T02)
        "đơn giá", "điều khoản", "thuế vat", "báo giá chi tiết",
    ],
    "delivery_communication": [
        "giao hàng", "lịch giao", "trễ", "báo trước", "có hàng", "2 tuần",
        "delivery", "shipping", "ship hàng",
        # SongNhat draft: stock and order follow-up for motors, drives and spare parts
        "tồn kho", "hết hàng", "còn hàng", "sẵn hàng", "lô hàng", "giao thiếu", "thiếu phụ kiện",
        "nhận hàng", "đặt hàng", "thời gian giao", "lead time",
    ],
    "product_documentation": [
        "tài liệu", "hướng dẫn", "catalogue", "chứng nhận",
        # SongNhat draft: certificates and technical documents asked for with ABB/Baldor/Dodge goods
        "co/cq", "co cq", "chứng chỉ", "datasheet", "data sheet", "bản vẽ",
        "thông số kỹ thuật", "manual",
    ],
    "service_coordination": [
        "kỹ thuật viên", "hẹn lịch", "bảo trì", "lắp đặt",
        # SongNhat draft: workshop and field services listed on songnhat.com.vn (rewinding, repair,
        # bearing replacement, brake/encoder/fan fitting, control cabinets, advice, training, diagnosis)
        "quấn dây", "quấn lại", "sửa chữa", "thay bạc đạn", "thay vòng bi", "lắp encoder",
        "lắp thắng", "lắp quạt", "lắp tủ điện", "đào tạo", "chẩn đoán", "đo rung",
        "trễ hẹn", "lỡ hẹn",
        # Left out on purpose after measuring: "tủ điện" (usually a location, "mùi khét ở tủ điện"),
        # "đúng hẹn" (mostly about delivery) and "tư vấn" (sales advice, not service coordination).
        # "bảo hành" is left out too: RFP §1 keeps reported equipment issues apart from warranty
        # entitlement, so the word alone must not pull an equipment report into this theme.
    ],
    "reported_product_concern": [
        "nóng bất thường", "mùi khét", "bốc khói", "cháy", "nổ",
        "chập điện", "giật điện", "quá nhiệt", "dừng sản xuất",
        "ngừng máy", "máy dừng", "sự cố", "hỏng", "lỗi",
        "không lên", "không hoạt động", "không bật", "không chạy",
        # SongNhat draft: symptoms customers report on motors, drives, gearboxes and bearings.
        # Recorded as reported concerns only, never as a diagnosis (taxonomy T06).
        "rung mạnh", "rung bất thường", "vẫn rung", "độ rung cao", "kêu to", "tiếng kêu", "đã kêu",
        "bị kêu", "quá dòng", "quá áp", "mất pha", "chạm vỏ", "rò dầu", "chảy dầu", "báo lỗi", "mã lỗi",
    ],
}

NEGATIVE_HINTS = [
    "chậm", "trễ", "thiếu", "không ai", "chưa ai", "nóng bất thường",
    "mùi khét", "bốc khói", "cháy", "nổ", "chập điện", "giật điện",
    "quá nhiệt", "dừng sản xuất", "ngừng máy", "máy dừng", "lỗi", "hỏng",
    "không lên", "không hoạt động", "không bật", "không chạy",
    "kém", "tệ",
    # delay wording ("đợi 2 tuần mới tới"), also used in code-mixed text
    "lâu hơn dự kiến", "quá lâu", "lâu quá", "mới tới", "mới giao", "mới có hàng",
    # missed appointment / item not received
    "không đến", "không tới", "chưa nhận được",
    "chưa thấy ai phản hồi", "chưa thấy phản hồi", "chưa ai phản hồi",
    "chưa nhận được phản hồi", "không ai trả lời",
    # SongNhat draft: unclear offers, missed appointments, equipment symptoms, stock-outs
    "chưa ghi rõ", "chưa rõ", "không rõ", "không đúng hẹn", "trễ hẹn", "lỡ hẹn", "sai hẹn",
    "rung mạnh", "rung bất thường", "vẫn rung", "kêu to", "tiếng kêu", "đã kêu", "bị kêu",
    "quá dòng", "rò dầu", "chảy dầu", "hết hàng", "không nghe máy",
]

POSITIVE_HINTS = [
    "rõ ràng", "tốt", "nhanh", "hài lòng", "chu đáo", "nhiệt tình",
    "ổn định", "chuyên nghiệp", "ổn", "ok",
    "tận tình", "đúng hẹn", "đầy đủ",
    "minh bạch", "dễ đối chiếu", "dễ hiểu", "nhanh chóng",
    "kịp thời", "chi tiết", "hợp lý", "đúng hạn",
]

# Cụm không dấu nhiều chữ an toàn cho văn bản không có dấu (tránh trùng chữ đơn như "chăm"/"chậm", "chạy"/"cháy")
UNACCENTED_NEGATIVE_HINTS = [
    "phan hoi cham", "tra loi cham", "xu ly cham", "rat cham", "qua cham",
    "cham tre", "cham tien do", "giao tre", "giao cham", "tre hen",
    "khong ro rang", "chua ro rang", "thieu thong tin", "khong hai long",
    "chua hai long", "khong minh bach", "chua kip thoi", "qua lau", "lau qua",
    "khong dung hen", "khong ai tra loi", "chua thay phan hoi",
    "chua thay ai phan hoi", "chua ai phan hoi", "chua nhan duoc phan hoi",
]

UNACCENTED_POSITIVE_HINTS = [
    "ro rang", "minh bach", "de doi chieu", "de hieu", "nhiet tinh",
    "hai long", "chuyen nghiep", "dung hen", "dung han", "on dinh",
    "chu dao", "tan tinh", "nhanh chong", "kip thoi", "hop ly", "day du",
    "rat tot", "phan hoi nhanh", "giao nhanh",
]

# ANL 03: "an absence of complaint is not positive sentiment". These statements carry no theme
# and no polarity; they stay neutral and go to review instead of being forced into a theme.
NO_COMPLAINT_PATTERNS = [
    "không có gì phàn nàn", "không phàn nàn", "chưa có gì phàn nàn", "không có ý kiến",
    "không có góp ý", "không có vấn đề gì", "không có gì để phàn nàn",
]

# Contrast connectives: positive and negative signals joined by one of these are an ordinary mixed
# statement. Without one, opposite signals in one item can be irony ("giao nhanh thật, đợi 2 tuần
# mới tới"), so the item goes to review rather than being trusted (ANL 03 sarcasm).
CONTRAST_CUES = ["nhưng", "tuy nhiên", "mà", "song", "but", "nhung", "tuy nhien"]


def _has_vietnamese_diacritics(text):
    for ch in text:
        if ch in "đĐ":
            return True
        if any(unicodedata.category(c) == "Mn" for c in unicodedata.normalize("NFD", ch)):
            return True
    return False


def _is_word_char(ch):
    return ch.isalnum() or ch == "_"


def _has_word_boundaries(text, start, end):
    before_ok = start == 0 or not _is_word_char(text[start - 1])
    after_ok = end == len(text) or not _is_word_char(text[end])
    return before_ok and after_ok


def _normalize_with_map(text):
    """Lowercase and strip Vietnamese diacritics while mapping each index back to text."""
    norm_chars = []
    index_map = []
    for idx, ch in enumerate(text):
        lowered = ch.lower()
        if lowered == "đ":
            norm_chars.append("d")
            index_map.append(idx)
            continue
        decomposed = unicodedata.normalize("NFD", lowered)
        for dch in decomposed:
            if unicodedata.category(dch) != "Mn":
                norm_chars.append(dch)
                index_map.append(idx)
    return "".join(norm_chars), index_map


def _normalize_plain(text):
    norm, _ = _normalize_with_map(text)
    return norm


def _find_all_spans(text, keyword):
    """Find whole-word occurrences of keyword with original (start, end) offsets.

    Uses exact-diacritic case-insensitive matching when text contains Vietnamese
    diacritics. Falls back to accent-insensitive matching ONLY for unaccented
    input text and multi-word keywords to avoid homograph false positives
    (e.g. 'nó' vs 'nổ', 'chạy' vs 'cháy', 'không' vs 'hỏng').
    """
    if not text or not keyword:
        return []
    kw = keyword.strip()
    if not kw:
        return []

    spans = []
    pattern = re.compile(re.escape(kw), re.IGNORECASE)
    for match in pattern.finditer(text):
        start, end = match.start(), match.end()
        if _has_word_boundaries(text, start, end):
            spans.append((start, end, text[start:end]))
    if spans:
        return spans

    if _has_vietnamese_diacritics(text):
        return []

    if " " not in kw:
        return []

    norm_text, idx_map = _normalize_with_map(text)
    norm_kw = _normalize_plain(kw)
    if not norm_kw:
        return []
    pos = 0
    while True:
        found = norm_text.find(norm_kw, pos)
        if found == -1:
            break
        orig_start = idx_map[found]
        orig_end = idx_map[found + len(norm_kw) - 1] + 1
        if _has_word_boundaries(text, orig_start, orig_end):
            spans.append((orig_start, orig_end, text[orig_start:orig_end]))
        pos = found + len(norm_kw)
    return spans


def load_priority_rules(config_dir=None):
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    path = base / "priority_keywords.csv"
    rules = []
    if not path.exists():
        return rules
    with open(path, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            kw = (row.get("keyword") or "").strip()
            if kw:
                rules.append({
                    "rule_id": (row.get("rule_id") or "").strip(),
                    "group": (row.get("group") or "").strip(),
                    "keyword": kw,
                })
    return rules


def save_priority_rules(rules, config_dir=None):
    if not isinstance(rules, list):
        raise ValueError("priority_rules phải là danh sách.")
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    base.mkdir(parents=True, exist_ok=True)
    path = base / "priority_keywords.csv"
    cleaned = []
    seen_ids = set()
    for idx, r in enumerate(rules, start=1):
        if not isinstance(r, dict):
            raise ValueError("Mỗi luật ưu tiên phải là JSON object.")
        kw = (r.get("keyword") or "").strip()
        if not kw:
            continue
        rid = (r.get("rule_id") or f"P{idx:02d}").strip()
        if rid in seen_ids:
            raise ValueError(f"Trùng mã luật ưu tiên: {rid}")
        seen_ids.add(rid)
        grp = (r.get("group") or "safety").strip() or "safety"
        cleaned.append({"rule_id": rid, "group": grp, "keyword": kw})
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["rule_id", "group", "keyword"])
        writer.writeheader()
        writer.writerows(cleaned)
    return cleaned


def _dedupe_words(words):
    seen = set()
    out = []
    for w in words:
        clean = str(w or "").strip()
        key = clean.lower()
        if clean and key not in seen:
            seen.add(key)
            out.append(clean)
    return out


MAX_TAXONOMY_THEMES = 12
MAX_THEMES_BEFORE_REVIEW = 5

NEGATION_CUES = {"không", "chưa", "chẳng", "chả", "ko", "k", "hết", "khong", "chua", "chang"}
SELF_NEGATED_PREFIXES = ("không ", "chưa ", "khong ", "chua ")


def _valid_theme_names(config_dir=None):
    taxonomy = load_taxonomy(config_dir)
    if taxonomy:
        return [t["theme_name"] for t in taxonomy[:MAX_TAXONOMY_THEMES] if t.get("mode") != "manual_only"]
    return list(THEME_KEYWORDS.keys())


def load_keyword_library(config_dir=None):
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    path = base / "keyword_library.json"
    allowed = _valid_theme_names(config_dir)
    defaults = {
        "theme_keywords": {k: list(THEME_KEYWORDS.get(k, [])) for k in allowed},
        "negative_hints": list(NEGATIVE_HINTS),
        "positive_hints": list(POSITIVE_HINTS),
    }
    if not path.exists():
        return defaults
    data = json.loads(path.read_text(encoding="utf-8"))
    theme_kw = {}
    raw_themes = data.get("theme_keywords") if isinstance(data.get("theme_keywords"), dict) else {}
    for k in allowed:
        default_words = defaults["theme_keywords"].get(k, [])
        words = raw_themes.get(k) if isinstance(raw_themes.get(k), list) else default_words
        theme_kw[k] = _dedupe_words(words)
    neg = _dedupe_words(data.get("negative_hints") if isinstance(data.get("negative_hints"), list) else defaults["negative_hints"])
    pos = _dedupe_words(data.get("positive_hints") if isinstance(data.get("positive_hints"), list) else defaults["positive_hints"])
    return {
        "theme_keywords": theme_kw,
        "negative_hints": neg,
        "positive_hints": pos,
    }


def save_keyword_library(library, config_dir=None):
    if not isinstance(library, dict):
        raise ValueError("Dữ liệu thư viện từ ngữ phải là JSON object.")
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    base.mkdir(parents=True, exist_ok=True)
    raw_themes = library.get("theme_keywords")
    if not isinstance(raw_themes, dict):
        raise ValueError("theme_keywords phải là object.")
    allowed = _valid_theme_names(config_dir)
    theme_kw = {}
    for k in allowed:
        words = raw_themes.get(k, [])
        if not isinstance(words, list):
            raise ValueError(f"Danh sách từ khóa của chủ đề {k} không hợp lệ.")
        theme_kw[k] = _dedupe_words(words)
    neg = _dedupe_words(library.get("negative_hints") or [])
    pos = _dedupe_words(library.get("positive_hints") or [])
    payload = {
        "theme_keywords": theme_kw,
        "negative_hints": neg,
        "positive_hints": pos,
    }
    path = base / "keyword_library.json"
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return payload


def load_taxonomy(config_dir=None):
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    path = base / "taxonomy_v0.1.csv"
    themes = []
    if not path.exists():
        return themes
    with open(path, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            name = (row.get("theme_name") or "").strip()
            if name and len(themes) < MAX_TAXONOMY_THEMES:
                themes.append({
                    "theme_id": (row.get("theme_id") or "").strip(),
                    "theme_name": name,
                    "mandatory": (row.get("mandatory") or "").strip().lower() == "yes",
                    "description": (row.get("description") or "").strip(),
                    "exclusions": (row.get("exclusions") or "").strip(),
                    "example": (row.get("example") or "").strip(),
                    # manual_only themes (e.g. T07 spam) are assigned by reviewers, never by keyword rules.
                    "mode": (row.get("mode") or "auto").strip().lower() or "auto",
                })
    return themes


def _is_negated_before(text, span_start):
    """Check if a Vietnamese negation cue appears within 1-3 tokens before span_start in the same clause."""
    before = text[:span_start]
    clause = re.split(r"[.,;!?\n]+|\b(?:nhưng|tuy nhiên|nhung|tuy nhien|but)\b", before, flags=re.IGNORECASE)[-1]
    tokens = re.findall(r"[^\W_]+", clause.lower(), flags=re.UNICODE)
    recent = tokens[-3:]
    return any(tok in NEGATION_CUES for tok in recent)


def _score_sentiment_window(window, negative_hints, positive_hints, counts=None):
    """Score negative/positive hits in a clause with Vietnamese negation handling.

    If ``counts`` (a dict) is given, ``counts["negated"]`` is increased for every negative cue that
    is negated ("không trễ", "không hề chậm"): the rules then know the aspect was addressed and is
    neutral, not that they found nothing.
    """
    neg_hits = 0
    pos_hits = 0
    use_unaccented = not _has_vietnamese_diacritics(window)
    eff_neg = _dedupe_words(list(negative_hints) + (UNACCENTED_NEGATIVE_HINTS if use_unaccented else []))
    eff_pos = _dedupe_words(list(positive_hints) + (UNACCENTED_POSITIVE_HINTS if use_unaccented else []))
    for kw in eff_neg:
        kw_lower = kw.lower().strip()
        spans = _find_all_spans(window, kw)
        if not spans:
            continue
        if kw_lower.startswith(SELF_NEGATED_PREFIXES):
            neg_hits += 1
        else:
            effective = [s for s in spans if not _is_negated_before(window, s[0])]
            if effective:
                neg_hits += 1
            elif counts is not None:
                counts["negated"] = counts.get("negated", 0) + 1
    for kw in eff_pos:
        spans = _find_all_spans(window, kw)
        if not spans:
            continue
        for start, _, _ in spans:
            if _is_negated_before(window, start):
                neg_hits += 1
            else:
                pos_hits += 1
            break
    return neg_hits, pos_hits


def scan_priority_only(text, config_dir=None):
    """Run deterministic priority keyword scan even when full analysis is held (DAT 03, ANL 05)."""
    text = text or ""
    priority_rules = load_priority_rules(config_dir)
    priority_flags = []
    evidence = []
    for rule in priority_rules:
        spans = _find_all_spans(text, rule["keyword"])
        if spans:
            priority_flags.append({
                "rule_id": rule["rule_id"],
                "group": rule["group"],
                "keyword": rule["keyword"],
            })
            for start, end, quote in spans:
                evidence.append({
                    "type": "priority",
                    "label": f"{rule['rule_id']}:{rule['group']}",
                    "start": start,
                    "end": end,
                    "quote": quote,
                })
    evidence.sort(key=lambda e: (e["start"], e["end"]))
    return priority_flags, evidence


# Product identifiers named in SongNhat's catalogue (songnhat.com.vn): brands it represents and the
# ABB motor and drive families it lists. VN 01 asks to preserve exact product identifiers and DAT 04
# to keep product context separate; these mentions are context only and never change a theme or a
# sentiment. Patterns are case-insensitive and need word boundaries.
PRODUCT_PATTERNS = [
    ("model", r"(?:ABB|Baldor|Dodge|RBC|Italvibras|Vortex)[\s-]+(?:AC[SHQ]\s?-?\d{3}|M[23][A-Z]{2,3}|NEMA|SLEEVOIL|Tigear(?:-2)?|Maxum(?:\s+XTR)?|TBB-EED)"),
    ("model", r"AC[SHQ]\s?-?\d{3}"),                       # ABB drives: ACS580, ACH580, ACQ580
    ("model", r"M[23][A-Z]{2,3}"),                          # ABB LV motors: M2BAX, M3BP, M3AA, M2QA
    ("model", r"Tigear(?:-2)?|Maxum(?:\s+XTR)?|TBB-EED"),  # Dodge gear units, ABB geared motors
    ("brand", r"ABB|Baldor|Dodge|RBC|Italvibras|Vortex|MACHsense(?:-P)?"),
    ("efficiency", r"IE[1-5]"),
    ("rating", r"\d+(?:[.,]\d+)?\s?kW"),
]
_PRODUCT_RE = [(kind, re.compile(r"(?<![A-Za-z0-9_])(?:" + pat + r")(?![A-Za-z0-9_])", re.IGNORECASE)) for kind, pat in PRODUCT_PATTERNS]


def extract_product_mentions(text):
    """Return product brands, model codes, efficiency classes and power ratings named in ``text``.

    Each mention keeps the exact source wording and its offsets. Overlaps keep the first pattern.
    """
    text = text or ""
    found = []
    for kind, rx in _PRODUCT_RE:
        for m in rx.finditer(text):
            if any(m.start() < f["end"] and f["start"] < m.end() for f in found):
                continue
            found.append({"kind": kind, "text": m.group(0), "start": m.start(), "end": m.end()})
    found.sort(key=lambda f: f["start"])
    return found


_TRAILING_TEAM_SIG_RE = re.compile(
    r"\s*\(\s*(?:Tổ|To|Nhóm|Nhom|Phòng|Phong|Bộ\s+phận|Bo\s+phan|Ca)\b[^()]*\)\s*$",
    re.IGNORECASE,
)


def _strip_trailing_team_signature(text):
    if not text:
        return ""
    m = _TRAILING_TEAM_SIG_RE.search(text)
    return text[: m.start()] if m else text


def analyze_text(text, config_dir=None):
    """Return rule-based priority flags, themes, exact evidence spans, and sentiment hint."""
    text = text or ""
    analysis_text = _strip_trailing_team_signature(text)
    library = load_keyword_library(config_dir)
    theme_keywords = library["theme_keywords"]
    negative_hints = library["negative_hints"]
    positive_hints = library["positive_hints"]

    priority_flags, evidence = scan_priority_only(analysis_text, config_dir=config_dir)

    themes = []
    for theme_name, keywords in theme_keywords.items():
        matched = False
        for kw in keywords:
            spans = _find_all_spans(analysis_text, kw)
            if spans:
                matched = True
                for start, end, quote in spans:
                    evidence.append({
                        "type": "theme",
                        "label": theme_name,
                        "start": start,
                        "end": end,
                        "quote": quote,
                    })
        if matched:
            themes.append(theme_name)

    clause_break_re = re.compile(r"[.,;!?\n]+|\b(?:nhưng|tuy nhiên|nhung|tuy nhien|but)\b", re.IGNORECASE)
    clauses = [c.strip() for c in clause_break_re.split(analysis_text) if c.strip()] or [analysis_text]
    neg_hits = 0
    pos_hits = 0
    item_counts = {}
    for cl in clauses:
        cn, cp = _score_sentiment_window(cl, negative_hints, positive_hints, item_counts)
        neg_hits += cn
        pos_hits += cp
    no_complaint = any(_find_all_spans(analysis_text, p) for p in NO_COMPLAINT_PATTERNS)

    if priority_flags or (neg_hits > 0 and pos_hits == 0):
        sentiment_hint = "negative"
    elif pos_hits > 0 and neg_hits == 0:
        sentiment_hint = "positive"
    elif pos_hits > 0 and neg_hits > 0:
        sentiment_hint = "mixed"
    else:
        sentiment_hint = "neutral"

    evidence.sort(key=lambda e: (e["start"], e["end"]))

    # Per-aspect sentiment heuristic scoped to the clause containing each theme span
    aspect_sentiments = {}
    # "rule": the clause around the theme had sentiment cues (or a negated cue), so the rule label
    # is grounded and a model must not overwrite it. "fallback": no cue, defaults to neutral.
    aspect_basis = {}
    for theme_name in themes:
        if priority_flags and theme_name == "reported_product_concern":
            aspect_sentiments[theme_name] = "negative"
            aspect_basis[theme_name] = "rule"
            continue
        theme_spans = [e for e in evidence if e["type"] == "theme" and e["label"] == theme_name]
        local_neg = 0
        local_pos = 0
        local_counts = {}
        seen_windows = set()
        for sp in theme_spans:
            before = analysis_text[: sp["start"]]
            after = analysis_text[sp["end"] :]
            prev_breaks = list(clause_break_re.finditer(before))
            win_start = prev_breaks[-1].end() if prev_breaks else 0
            next_break = clause_break_re.search(after)
            win_end = sp["end"] + next_break.start() if next_break else len(analysis_text)
            win_key = (win_start, win_end)
            if win_key in seen_windows:
                continue
            seen_windows.add(win_key)
            window = analysis_text[win_start:win_end]
            wn, wp = _score_sentiment_window(window, negative_hints, positive_hints, local_counts)
            local_neg += wn
            local_pos += wp
        aspect_basis[theme_name] = "rule"
        if local_neg > 0 and local_pos == 0:
            aspect_sentiments[theme_name] = "negative"
        elif local_pos > 0 and local_neg == 0:
            aspect_sentiments[theme_name] = "positive"
        elif local_pos > 0 and local_neg > 0:
            aspect_sentiments[theme_name] = "mixed"
        elif local_counts.get("negated"):
            # "giao hàng không trễ": the aspect is addressed without complaint -> neutral, never
            # positive (ANL 03) and never the item's overall polarity.
            aspect_sentiments[theme_name] = "neutral"
        else:
            aspect_sentiments[theme_name] = "neutral"
            aspect_basis[theme_name] = "fallback"

    if no_complaint and not themes and not priority_flags:
        sentiment_hint = "neutral"
    sentiment_basis = "rule" if (neg_hits or pos_hits or item_counts.get("negated") or priority_flags or no_complaint) else "fallback"
    has_contrast = any(_find_all_spans(analysis_text, c) for c in CONTRAST_CUES)

    needs_review = False
    needs_review_reason = ""
    if len(themes) == 0:
        needs_review = True
        needs_review_reason = "no_complaint_statement" if no_complaint else "no_supported_theme"
    elif len(themes) > MAX_THEMES_BEFORE_REVIEW:
        needs_review = True
        needs_review_reason = "exceeds_five_themes"
    elif pos_hits > 0 and neg_hits > 0 and not has_contrast and not priority_flags:
        needs_review = True
        needs_review_reason = "possible_sarcasm_or_contradiction"

    return {
        "themes": themes,
        "priority_flags": priority_flags,
        "evidence": evidence,
        "sentiment_hint": sentiment_hint,
        "aspect_sentiments": aspect_sentiments,
        "aspect_sentiment_basis": aspect_basis,
        "sentiment_basis": sentiment_basis,
        "no_complaint_statement": bool(no_complaint and not themes),
        "needs_review": needs_review,
        "needs_review_reason": needs_review_reason,
        "product_mentions": extract_product_mentions(text),
    }
