"""Rule-based priority flagging, theme tagging, and citation span extraction.

Follows core principles:
- Every theme or priority flag includes exact character offsets in the source text.
- Priority flags are strictly rule-based from configs/priority_keywords.csv.
- Sentiment is a heuristic hint only and never replaces NPS/CSAT.
"""
import csv
from functools import lru_cache
import io
import json
from pathlib import Path
import re
import unicodedata

from .fileio import warn_broken_config, write_text_atomic


DEFAULT_CONFIG_DIR = Path(__file__).resolve().parents[2] / "configs"

THEME_KEYWORDS = {
    "response_time": [
        "trả lời", "phản hồi", "chậm", "lâu", "chưa ai", "hỗ trợ",
        # SongNhat draft (pending sales/service owner approval): hotline and Zalo follow-up
        "chưa phản hồi", "không nghe máy", "không ai nghe máy", "gọi hotline", "nhắn zalo",
        # English word mixed into Vietnamese (RFP: mixed technical terms)
        "support",
        # How customers put it on the phone and in chat
        "hotline", "nghe máy", "bắt máy", "gọi lại", "tổng đài", "bat may",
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
        "nhận hàng", "đặt hàng", "thời gian giao", "lead time", "lúc giao", "được giao", "giao sai",
    ],
    "product_documentation": [
        "tài liệu", "hướng dẫn", "catalogue", "chứng nhận",
        # SongNhat draft: certificates and technical documents asked for with ABB/Baldor/Dodge goods
        "co/cq", "co cq", "chứng chỉ", "datasheet", "data sheet", "bản vẽ",
        "thông số kỹ thuật", "manual", "chứng từ xuất xưởng", "giấy bảo hành",
    ],
    "service_coordination": [
        "kỹ thuật viên", "hẹn lịch", "bảo trì", "lắp đặt", "đội dịch vụ",
        # SongNhat draft: workshop and field services listed on songnhat.com.vn (rewinding, repair,
        # bearing replacement, brake/encoder/fan fitting, control cabinets, advice, training, diagnosis)
        "quấn dây", "quấn lại", "sửa chữa", "thay bạc đạn", "thay vòng bi", "lắp encoder",
        "lắp thắng", "lắp quạt", "lắp tủ điện", "đào tạo", "chẩn đoán", "đo rung",
        "trễ hẹn", "lỡ hẹn",
        "kỹ thuật hẹn", "kỹ thuật tới", "kỹ thuật xuống", "kỹ thuật làm", "kỹ thuật nhiệt tình", "kỹ thuật hướng dẫn",
        "team kỹ thuật", "đội kỹ thuật", "anh kỹ thuật", "anh em kỹ thuật", "thợ",
        # Left out on purpose after measuring: "tủ điện" (usually a location, "mùi khét ở tủ điện"),
        # "đúng hẹn" (mostly about delivery) and "tư vấn" (sales advice, not service coordination).
        # "bảo hành" is left out too: RFP §1 keeps reported equipment issues apart from warranty
        # entitlement, so the word alone must not pull an equipment report into this theme.
    ],
    "reported_product_concern": [
        "nóng bất thường", "mùi khét", "bốc khói", "cháy", "nổ",
        "chập điện", "giật điện", "quá nhiệt", "dừng sản xuất",
        "rò điện", "rò rỉ điện", "nhiễm điện", "điện giật", "tia lửa điện",
        "ngừng máy", "máy dừng", "sự cố", "hỏng", "lỗi",
        "không lên", "không hoạt động", "không bật", "không chạy",
        # SongNhat draft: symptoms customers report on motors, drives, gearboxes and bearings.
        # Recorded as reported concerns only, never as a diagnosis (taxonomy T06).
        "rung mạnh", "rung bất thường", "vẫn rung", "độ rung cao", "kêu to", "tiếng kêu", "đã kêu",
        "bị kêu", "quá dòng", "quá áp", "mất pha", "chạm vỏ", "rò dầu", "chảy dầu", "báo lỗi", "mã lỗi",
        "overheating", "không online",
        # The equipment runs well, or a past symptom is gone (T06 records its state either way)
        "chạy êm", "chạy tốt", "kéo tải", "hết rung", "hết kêu", "không còn rung", "không còn kêu", "phải dừng",
        "kêu lạch cạch", "kêu rè", "chạy ồn", "tự ngắt", "rò nước", "rỉ nước", "chạy yếu", "trầy sơn", "tróc sơn",
    ],
}

NEGATIVE_HINTS = [
    "chậm", "trễ", "thiếu", "không ai", "chưa ai", "nóng bất thường",
    "mùi khét", "bốc khói", "cháy", "nổ", "chập điện", "giật điện",
    "rò điện", "rò rỉ điện", "nhiễm điện", "điện giật", "tia lửa điện",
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
    # Bước 4E (K2): cụm từ chê rút từ tập train & từ thông dụng
    "không khớp", "không báo trước", "khó hiểu", "còn hạn chế", "không ghi", "chưa bao gồm",
    "rò rỉ", "không thấy ai nghe máy", "sai mã hàng", "chưa được chốt", "bị sai",
    "chờ cả tuần", "chờ gần một tuần", "không hề đến", "đều bị dời", "giao hàng trễ",
    "cẩu thả", "sơ sài", "thất vọng",
    # Lời nhắc cải thiện là chê nhẹ, không phải trung tính
    "cần được cải thiện", "cần cải thiện", "cần phải cải thiện",
    # Cụm từ chê thông dụng, rút từ phần train của phiếu gán nhãn (không lấy từ phần test)
    "dịch sai", "không đọc được", "không hiểu", "mập mờ", "bị móp", "chung chung", "chưa giải quyết",
    "hỏi lại mấy lần", "hơi nóng", "dời lịch", "không để lại", "thiếu thốn",
    "overheating", "không online",
    # Rút từ 40 câu "train" của phieu_100_cau_moi.csv (không lấy từ phần test)
    "nhầm", "im lặng", "mất hút", "bị đơ", "bị dời", "để trống", "bị ướt", "sai số", "giao sai", "sai hàng",
    "không nói trước", "chẳng ai", "không thấy kèm", "xin mãi", "hồi lâu", "phải dừng", "outdated",
    # Lời nói thường ngày
    "chờ lâu", "đợi lâu", "chờ mãi", "đợi mãi", "gọi mãi", "gọi hoài", "hẹn hoài", "bừa bộn", "làm ẩu", "quên mang", "khó đọc", "không kèm", "không tách", "không ai bắt máy", "không ai nghe", "ko ai", "kêu lạch cạch", "kêu rè", "chạy ồn", "tự ngắt", "rò nước", "rỉ nước", "chạy yếu",
]

POSITIVE_HINTS = [
    "rõ ràng", "tốt", "nhanh", "hài lòng", "chu đáo", "nhiệt tình",
    "ổn định", "chuyên nghiệp", "ổn", "ok",
    "tận tình", "đúng hẹn", "đầy đủ",
    "minh bạch", "dễ đối chiếu", "dễ hiểu", "nhanh chóng",
    "kịp thời", "chi tiết", "hợp lý", "đúng hạn",
    # Bước 4E (K2): cụm từ khen rút từ tập train & từ thông dụng
    "đúng trọng tâm", "tách rõ", "gửi sớm", "hữu ích", "khớp nhau", "trả lời ngay",
    "nhận đủ", "sớm hơn dự kiến",
    # Rút từ phần train của phiếu gán nhãn (không lấy từ phần test)
    "đúng lịch", "chạy êm", "chạy khỏe", "đánh giá cao", "tiện lợi", "rất tiện", "cẩn thận", "về sớm",
    # Rút từ 40 câu "train" của phieu_100_cau_moi.csv (không lấy từ phần test)
    "giỏi", "trả lời liền", "giao liền", "đúng ngày", "rất rõ", "tải khỏe", "tiết kiệm điện", "gửi đúng",
    # Lời nói thường ngày
    "gọn gàng", "sạch sẽ", "làm kỹ", "rất kỹ", "đóng gói kỹ", "trả lời luôn", "rep liền", "rep lẹ", "bắt máy ngay", "dễ đọc", "dễ làm theo", "dễ tra", "đúng giờ", "rất ưng",
]

# Cụm không dấu nhiều chữ an toàn cho văn bản không có dấu (tránh trùng chữ đơn như "chăm"/"chậm", "chạy"/"cháy")
UNACCENTED_NEGATIVE_HINTS = [
    "phan hoi cham", "tra loi cham", "xu ly cham", "rat cham", "qua cham",
    "cham tre", "cham tien do", "giao tre", "giao cham", "tre hen",
    "khong ro rang", "chua ro rang", "thieu thong tin", "khong hai long",
    "chua hai long", "khong minh bach", "chua kip thoi", "qua lau", "lau qua",
    "khong dung hen", "khong ai tra loi", "chua thay phan hoi",
    "chua thay ai phan hoi", "chua ai phan hoi", "chua nhan duoc phan hoi",
    "giao hang tre", "giao hang cham", "khong bao truoc", "tu mo mam",
    "khong khop", "kho hieu", "con han che", "chua duoc chot",
    "thieu phan", "khong co tai lieu",
    "can duoc cai thien", "can cai thien", "can phai cai thien",
    "den tre", "lam au", "rep cham", "giao thieu", "cho lau", "doi lau", "cho mai", "goi mai", "khong ai bat may", "khong ai nghe", "ko ai",
]

UNACCENTED_POSITIVE_HINTS = [
    "ro rang", "minh bach", "de doi chieu", "de hieu", "nhiet tinh",
    "hai long", "chuyen nghiep", "dung hen", "dung han", "on dinh",
    "chu dao", "tan tinh", "nhanh chong", "kip thoi", "hop ly", "day du",
    "rat tot", "phan hoi nhanh", "giao nhanh",
    "dung trong tam", "tach ro", "huu ich", "tra loi ngay", "nhan du", "khop nhau",
    "rep nhanh", "rep le", "tra loi nhanh", "lam ky", "rat ky", "dong goi ky", "gon gang", "dung ngay", "dung gio",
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


# Every keyword is tried on the same text in turn, so the last few texts are worth remembering.
@lru_cache(maxsize=32)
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


@lru_cache(maxsize=32)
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


# "*" in a keyword stands for up to eight words of the same clause, none of them a negation:
# "chuyền * ngừng" finds "chuyền số 2 bị ngừng" but not "chuyền không ngừng".
_GAP = r"(?:(?!(?:không|chưa|chẳng|ko|khong|chua|chang)\b)[^\s.,;:!?]+\s+){0,8}?"


@lru_cache(maxsize=4096)
def _prepare_keyword(kw):
    def pattern(phrase):
        # Any run of spaces or a line break may stand between two words.
        parts = [r"\s+".join(re.escape(word) for word in part.split()) for part in phrase.split("*")]
        return re.compile((r"\s+" + _GAP).join(parts), re.IGNORECASE)

    if "*" in kw:
        # No accent-free fallback: "van chuyen dung hen" must not read as "chuyền ... dừng".
        return pattern(kw), None
    norm_kw = _normalize_plain(kw)
    return pattern(kw), pattern(norm_kw) if norm_kw.strip() else None


# Shorthand that stands for a whole theme keyword. The match keeps the offsets and the words the
# customer typed, so evidence still quotes the source. A token glued to "-", "/" or "#" is left
# alone because it is part of a product code.
ABBREVIATIONS = {
    "gh": "giao hàng",
    "bg": "báo giá",
    "ktv": "kỹ thuật viên",
    "hdsd": "hướng dẫn",
    "rep": "trả lời",
}
_ABBREVIATION_RE = re.compile(
    r"(?<![\w\-/#])(?:" + "|".join(ABBREVIATIONS) + r")(?![\w\-/])", re.IGNORECASE
)


# Certificates of origin/quality, upper case only: "co" is also "có" typed without diacritics.
_CERTIFICATE_RE = re.compile(r"(?<![\w\-/])(?:CO|CQ)(?![\w\-/])")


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
    pattern, norm_kw = _prepare_keyword(kw)
    for match in pattern.finditer(text):
        start, end = match.start(), match.end()
        if _has_word_boundaries(text, start, end):
            spans.append((start, end, text[start:end]))
    for match in _ABBREVIATION_RE.finditer(text):
        if ABBREVIATIONS[match.group(0).lower()] == kw.lower():
            spans.append((match.start(), match.end(), match.group(0)))
    if kw.lower() == "chứng nhận" and not text.isupper():
        spans.extend((m.start(), m.end(), m.group(0)) for m in _CERTIFICATE_RE.finditer(text))
    if spans:
        return sorted(spans)

    if _has_vietnamese_diacritics(text):
        return []

    if " " not in kw:
        return []

    norm_text, idx_map = _normalize_with_map(text)
    if norm_kw is None:
        return []
    for match in norm_kw.finditer(norm_text):
        orig_start = idx_map[match.start()]
        orig_end = idx_map[match.end() - 1] + 1
        if _has_word_boundaries(text, orig_start, orig_end):
            spans.append((orig_start, orig_end, text[orig_start:orig_end]))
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
    out = io.StringIO(newline="")
    writer = csv.DictWriter(out, fieldnames=["rule_id", "group", "keyword"])
    writer.writeheader()
    writer.writerows(cleaned)
    write_text_atomic(path, out.getvalue())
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
SELF_NEGATED_PREFIXES = ("không ", "chưa ", "khong ", "chua ", "ko ")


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
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            raise ValueError("không phải JSON object")
    except (OSError, ValueError) as exc:
        warn_broken_config(path, exc)
        return defaults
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
    write_text_atomic(path, json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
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


# "cần được cải thiện nhanh chóng" asks for speed, it does not praise it.
_IMPROVE_FAST_RE = re.compile(
    r"(\b(?:cần|can)\s+(?:(?:được|duoc|phải|phai)\s+)?(?:cải\s+thiện|cai\s+thien))\s+(?:một\s+cách\s+|mot\s+cach\s+)?nhanh(?:\s+(?:chóng|chong))?\b",
    re.IGNORECASE,
)


# "Chưa bao giờ giao sai", "không trễ lần nào": a complaint that never happened is praise.
_NEVER_RE = re.compile(
    r"\b(?:chưa|không)\s+bao\s+giờ\b|\b(?:chưa|không)\b[^.,;!?\n]*\blần\s+nào\b|"
    r"\b(?:chua|khong)\s+bao\s+gio\b|\b(?:chua|khong)\b[^.,;!?\n]*\blan\s+nao\b",
    re.IGNORECASE,
)


def _score_sentiment_window(window, negative_hints, positive_hints, counts=None):
    """Score negative/positive hits in a clause with Vietnamese negation handling.

    If ``counts`` (a dict) is given, ``counts["negated"]`` is increased for every negative cue that
    is negated ("không trễ", "không hề chậm"): the rules then know the aspect was addressed and is
    neutral, not that they found nothing.
    """
    window = _IMPROVE_FAST_RE.sub(r"\1", window)
    neg_hits = 0
    pos_hits = 0
    use_unaccented = not _has_vietnamese_diacritics(window)
    never = _NEVER_RE.search(window)
    eff_neg = _dedupe_words(list(negative_hints) + (UNACCENTED_NEGATIVE_HINTS if use_unaccented else []))
    eff_pos = _dedupe_words(list(positive_hints) + (UNACCENTED_POSITIVE_HINTS if use_unaccented else []))
    for kw in eff_neg:
        kw_lower = kw.lower().strip()
        spans = _find_all_spans(window, kw)
        if not spans:
            continue
        if kw_lower.startswith(SELF_NEGATED_PREFIXES):
            # "Chưa bao giờ gọi mà không ai nghe": the never comes first, so it denies the complaint.
            if never and all(s[0] >= never.end() for s in spans):
                pos_hits += 1
            else:
                neg_hits += 1
        elif never and any(s[0] >= never.start() for s in spans):
            pos_hits += 1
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


_CLAUSE_BREAK_RE = re.compile(r"[.,;!?\n]+|\b(?:nhưng|tuy nhiên|nhung|tuy nhien|but)\b", re.IGNORECASE)
_DELIVERY_CONTEXT_RE = re.compile(
    r"\b(?:giao|hàng|hang|vận\s+chuyển|van\s+chuyen|lô|lo|đơn|don|ship|shipping|kho|phụ\s+tùng|phu\s+tung|linh\s+kiện|linh\s+kien|vật\s+tư|vat\s+tu|nhận|nhan|về|ve|tiến\s+độ|tien\s+do|tồn\s+kho|ton\s+kho)\b",
    re.IGNORECASE,
)
# Planned stops only. "Tạm dừng hoàn toàn" alone may be a real outage and must keep its flag (ANL 05).
_MAINTENANCE_STOP_CONTEXT_RE = re.compile(
    r"(?:lịch\s+bảo\s+trì|lich\s+bao\s+tri|bảo\s+trì\s+định\s+kỳ|bao\s+tri\s+dinh\s+ky|nghỉ\s+tết|nghi\s+tet|theo\s+thông\s+báo|theo\s+thong\s+bao|dịp\s+tết|dip\s+tet|nghỉ\s+lễ|nghi\s+le)",
    re.IGNORECASE,
)
# K4: naming the repair is not enough. "đề nghị xử lý", "không ai khắc phục" are open complaints, so a
# clause counts as resolved only when it says the work is done, or praises the person who did it.
_FIX_VERB = r"(?:xử\s+lý|xu\s+ly|khắc\s+phục|khac\s+phuc|sửa(?:\s+chữa)?|sua(?:\s+chua)?)"
_FIX_VERB_RE = re.compile(r"\b" + _FIX_VERB + r"\b", re.IGNORECASE)
_FIX_DONE_RE = re.compile(
    r"\b(?:đã|da)\s+(?:(?:được|duoc|kịp\s+thời|kip\s+thoi|nhanh\s+chóng|nhanh\s+chong|hoàn\s+tất|hoan\s+tat)\s+){0,2}" + _FIX_VERB + r"\b"
    r"|\b" + _FIX_VERB + r"\s+(?:\w+\s+){0,4}?(?:xong|thành\s+công|thanh\s+cong|triệt\s+để|triet\s+de|dứt\s+điểm|dut\s+diem)\b"
    r"|\b" + _FIX_VERB + r"\s+được\b"
    r"|\b" + _FIX_VERB + r"\b.*\b(?:trong|sau)\s+(?:vòng\s+|vong\s+)?\d+\s*(?:phút|phut|giờ|gio|tiếng|tieng|ngày|ngay)\b"
    r"|\b(?:mất|mat)\s+\d+\s*(?:phút|phut|giờ|gio|tiếng|tieng|ngày|ngay)\s+(?:để|de)\s+" + _FIX_VERB + r"\b",
    re.IGNORECASE,
)
_FIX_NOT_DONE_RE = re.compile(
    r"\b(?:đề\s+nghị|de\s+nghi|yêu\s+cầu|yeu\s+cau|cần|can|mong|nhờ|nho|vui\s+lòng|vui\s+long|hãy|hay|phải|phai|sẽ|se|hứa|hua|cam\s+kết|cam\s+ket"
    r"|đang|dang|chờ|đợi|không|khong|chưa|chua|chẳng|chả|bao\s+giờ|bao\s+gio|khi\s+nào|khi\s+nao|tạm\s+thời|tam\s+thoi|nếu|neu|giùm|dùm"
    r"|(?:giúp|giup)\s+(?:em|tôi|toi|mình|minh|chúng|chung|bên|ben|với|voi))\b",
    re.IGNORECASE,
)
_FIX_ACTOR_RE = re.compile(
    r"\b(?:kỹ\s+thuật|ky\s+thuat|kỹ\s+sư|ky\s+su|nhân\s+viên|nhan\s+vien|đội|thợ|anh\s+em|bảo\s+trì|bao\s+tri)\b", re.IGNORECASE
)
_FIX_PRAISE_RE = re.compile(r"\bnhanh\b", re.IGNORECASE)
_FAULT_NOUN_RE = re.compile(r"\b(?:lỗi|loi|sự\s+cố|su\s+co|tình\s+trạng|tinh\s+trang|hiện\s+tượng|hien\s+tuong)\b", re.IGNORECASE)
_FIX_DONE_WORD_RE = re.compile(r"\b(?:xong|thành\s+công|thanh\s+cong)\b", re.IGNORECASE)
_INCIDENT_ONGOING_RE = re.compile(
    r"\b(?:vẫn|van\s+(?:con|rung|keu|loi|hong|bi|chua|nong|ro)|lại\s+(?:báo|gặp|phát\s+sinh)|lai\s+(?:bao|gap|phat\s+sinh)|lại\s+hỏng|lai\s+hong|lại\s+bị|lai\s+bi|lại\s+kêu|lai\s+keu|lại\s+rung|lai\s+rung|lại\s+lỗi|lai\s+loi|tái\s+phát|tai\s+phat|chưa\s+khắc\s+phục|chua\s+khac\s+phuc|chưa\s+xử\s+lý|chua\s+xu\s+ly|chưa\s+sửa|chua\s+sua|chưa\s+xong|chua\s+xong|không\s+hết|khong\s+het)\b",
    re.IGNORECASE,
)
_EQUIPMENT_DIRECT_PRAISE_RE = re.compile(
    r"\b(?:máy\s+chạy\s+êm|may\s+chay\s+em|chạy\s+êm|chay\s+em|chạy\s+ổn\s+định|chay\s+on\s+dinh|hoạt\s+động\s+tốt|hoat\s+dong\s+tot|vận\s+hành\s+ổn\s+định|van\s+hanh\s+on\s+dinh|thiết\s+bị\s+tốt|thiet\s+bi\s+tot|máy\s+tốt|may\s+tot|chạy\s+mượt|chay\s+muot)\b",
    re.IGNORECASE,
)


# Invoicing is outside the six themes (HUONG_DAN_GAN_NHAN.md): "xuất hóa đơn chậm" is neither an unclear
# quotation nor a slow reply. The complaint keeps its sentiment and goes to a reviewer.
_INVOICE_RE = re.compile(r"\b(?:h[óo]a\s+đơn|ho[áa]\s+đơn|hoa\s+don|invoice)\b", re.IGNORECASE)
_QUOTE_TERM_RE = re.compile(
    r"\b(?:báo\s+giá|bao\s+gia|chào\s+giá|chao\s+gia|đơn\s+giá|don\s+gia|hạng\s+mục|hang\s+muc|chi\s+phí|chi\s+phi"
    r"|điều\s+khoản|dieu\s+khoan|quotation|quote)\b",
    re.IGNORECASE,
)
# A real complaint about being answered, even when the subject is an invoice.
_REPLY_DELAY_RE = re.compile(
    r"\b(?:trả\s+lời|tra\s+loi|nghe\s+máy|nghe\s+may|chưa\s+ai|chua\s+ai|không\s+ai|khong\s+ai|hotline|zalo)\b"
    r"|\b(?:chậm|cham|lâu|lau|chưa|chua|không|khong|chờ|cho|đợi|doi)\s+(?:\w+\s+){0,2}(?:phản\s+hồi|phan\s+hoi|hỗ\s+trợ|ho\s+tro)\b"
    r"|\b(?:phản\s+hồi|phan\s+hoi|hỗ\s+trợ|ho\s+tro)\s+(?:\w+\s+){0,2}(?:chậm|cham|lâu|lau)\b",
    re.IGNORECASE,
)
# "Hiện chưa có phản hồi mới về ABB-..." only says there is no new remark.
_NO_NEW_REMARK_RE = re.compile(
    r"\b(?:chưa|chua|không|khong)\s+có\s+(?:phản\s+hồi)\s+(?:(?:gì|nào|mới|thêm|cụ\s+thể)\s+)+(?:về|cho)\b",
    re.IGNORECASE,
)
# "Tổ bảo trì A #118" names the customer's team; it says nothing about our service.
_TEAM_NAME_RE = re.compile(r"\btổ\s+(bảo\s+trì)\s+(?:[A-ZĐ]\b|#)", re.IGNORECASE)


def _is_off_theme_span(text, theme_name, start, end, mentions_invoice):
    """True when a theme keyword does not address its theme (invoicing remark or a team's name)."""
    if theme_name == "response_time" and mentions_invoice:
        clause = _clause_for_span(text, start, end)
        if _NO_NEW_REMARK_RE.search(clause):
            return True
        return bool(_INVOICE_RE.search(clause)) and not _REPLY_DELAY_RE.search(clause)
    if theme_name == "service_coordination":
        return any(m.start(1) <= start and end <= m.end(1) for m in _TEAM_NAME_RE.finditer(text))
    return False


def _clause_for_span(text, start, end):
    before = text[:start]
    after = text[end:]
    prev_breaks = list(_CLAUSE_BREAK_RE.finditer(before))
    win_start = prev_breaks[-1].end() if prev_breaks else 0
    next_break = _CLAUSE_BREAK_RE.search(after)
    win_end = end + next_break.start() if next_break else len(text)
    return text[win_start:win_end]


_DIRECTLY_NEGATED_RE = re.compile(
    r"\b(?:không|chưa|chẳng|ko|khong|chua|chang)(?:\s+(?:phải|phai|bị|bi|hề|he|còn|con|cần|can|để|de|cảnh|canh|làm|lam))*\s*$",
    re.IGNORECASE,
)


def scan_priority_only(text, config_dir=None):
    """Run deterministic priority keyword scan even when full analysis is held (DAT 03, ANL 05)."""
    text = text or ""
    priority_rules = load_priority_rules(config_dir)
    priority_flags = []
    evidence = []
    for rule in priority_rules:
        spans = _find_all_spans(text, rule["keyword"])
        if rule["rule_id"] == "P15" or rule["keyword"].strip().lower() == "dừng hoàn toàn":
            filtered_spans = []
            for start, end, quote in spans:
                clause = _clause_for_span(text, start, end)
                if _MAINTENANCE_STOP_CONTEXT_RE.search(clause):
                    continue
                filtered_spans.append((start, end, quote))
            spans = filtered_spans
        if "*" in rule["keyword"]:
            spans = [
                (start, end, quote) for start, end, quote in spans
                if not _DIRECTLY_NEGATED_RE.search(text[:start])
                and not (rule["group"] == "service_interruption"
                         and _MAINTENANCE_STOP_CONTEXT_RE.search(_clause_for_span(text, start, end)))
            ]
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
    ("model", r"(?:ABB|Baldor|Dodge|RBC|Italvibras|Vortex)[\s-]+(?:AC[SHQ]\s?-?\d{3}|M[23][A-Z]{2,3}|NEMA|SLEEVOIL|Tigear(?:-2)?|Maxum(?:[\s-]+XTR)?|TBB-EED)"),
    ("model", r"AC[SHQ]\s?-?\d{3}"),                       # ABB drives: ACS580, ACH580, ACQ580
    ("model", r"M[23][A-Z]{2,3}"),                          # ABB LV motors: M2BAX, M3BP, M3AA, M2QA
    ("model", r"Tigear(?:-2)?|Maxum(?:[\s-]+XTR)?|TBB-EED"),  # Dodge gear units, ABB geared motors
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


def _incident_resolved(clauses, negative_hints, positive_hints):
    """True when the text says the incident was fixed and reports no open or new fault.

    ``clauses`` is a list of (clause text, clause names the product). Any doubt returns False, so the
    normal negative label stays: a missed complaint costs more than a missed "neutral".
    """
    resolved = False
    for window, has_product in clauses:
        if _FIX_VERB_RE.search(window):
            if _FIX_NOT_DONE_RE.search(window):
                return False
            praised = _FIX_ACTOR_RE.search(window) and (
                _FIX_PRAISE_RE.search(window) or _score_sentiment_window(window, [], positive_hints)[1] > 0
            )
            if not (_FIX_DONE_RE.search(window) or praised):
                continue
            resolved = True
            done = _FIX_DONE_WORD_RE.search(window)
            tail = window[done.end():] if done else ""
            # "sửa xong máy kêu to" is a new fault; "sửa xong lỗi rò dầu" names the fixed one.
            if tail and not _FAULT_NOUN_RE.search(tail) and _score_sentiment_window(tail, negative_hints, [])[0] > 0:
                return False
        elif resolved and has_product:
            if _score_sentiment_window(_FAULT_NOUN_RE.sub(" ", window), negative_hints, [])[0] > 0:
                return False
    return resolved


# "Giao đúng hẹn, mỗi tội một thùng bị ướt": the word that turns the sentence tells the polarity of
# a clause that has no praise or complaint word of its own.
_CONTRAST_RE = re.compile(
    r"\b(?:nhưng|tuy\s+nhiên|tuy\s+vậy|song|chỉ\s+tiếc|tiếc\s+là|tiếc\s+rằng|mỗi\s+tội|có\s+điều|chỉ\s+là|"
    r"đổi\s+lại|bù\s+lại|vậy\s+mà|thế\s+mà|nhung|tuy\s+nhien|tiec\s+la|moi\s+toi|co\s+dieu|but)\b",
    re.IGNORECASE,
)
# These only turn the sentence when they open a clause ("..., riêng phí vận chuyển thì để trống").
_CONTRAST_START_RE = re.compile(r"\s*(?:còn|riêng|chỉ\s+có|tiếc|mà\s+lại)\b", re.IGNORECASE)
_NO_OPINION_RE = re.compile(
    r"\b(?:xin|nhờ|vui\s+lòng|cho\s+(?:hỏi|em|tôi|mình)|mong|đề\s+nghị|cần\s+(?:thêm|gửi)|gửi\s+giúp|chưa\s+có\s+nhận\s+xét)\b",
    re.IGNORECASE,
)
_SUB_CLAUSE_RE = re.compile(
    r"[,;]+|\b(?:nhưng|tuy\s+nhiên|tuy\s+vậy|song|mặc\s+dù|riêng|chỉ\s+tiếc|mỗi\s+tội|có\s+điều|vậy\s+mà|thế\s+mà|"
    r"nhung|tuy\s+nhien|but)\b",
    re.IGNORECASE,
)
_SENTENCE_RE = re.compile(r"[.!?\n]+")
# A question or a "nếu ... thì" sentence asks; it does not report.
_ASKING_RE = re.compile(
    r"^\s*nếu\b.*\bthì\b|\b(?:khi\s+nào|bao\s+giờ|bao\s+lâu|chỗ\s+nào|ở\s+đâu|được\s+chưa|cho\s+hỏi)\b|\bcó\b.*\bkhông(?:\s+(?:ạ|vậy|shop|em|anh|chị|nhỉ|ad))*\s*$|"
    r"\b(?:mấy\s+giờ|số\s+nào|cho\s+hoi|bao\s+lau|khi\s+nao|may\s+gio)\b|\bco\b.*\bkhong(?:\s+(?:a|vay|shop|em|anh|chi))*\s*$",
    re.IGNORECASE,
)


# "đảm bảo hoạt động ổn định" is an aim, not praise.
_AIM_RE = re.compile(r"\b(?:đảm\s+bảo|bảo\s+đảm|nhằm)\b", re.IGNORECASE)


def _split_spans(text, start, end, rx):
    """Non-empty (start, end) pieces of text[start:end] between the matches of rx."""
    parts = []
    pos = start
    for m in rx.finditer(text, start, end):
        if m.start() > pos:
            parts.append((pos, m.start()))
        pos = m.end()
    if pos < end:
        parts.append((pos, end))
    return [(s, e) for s, e in parts if text[s:e].strip()]


def sentence_clauses(text, negative_hints=None, positive_hints=None):
    """Clauses of each sentence as dicts: start, end, neg, pos, negated, inferred, asking.

    ``inferred`` marks a clause without any cue whose polarity is the opposite of the clause before
    it, across a contrast word; neg/pos then already hold that polarity.
    """
    negative_hints = NEGATIVE_HINTS if negative_hints is None else negative_hints
    positive_hints = POSITIVE_HINTS if positive_hints is None else positive_hints
    sentences = []
    for s_start, s_end in _split_spans(text, 0, len(text), _SENTENCE_RE):
        asking = bool(_ASKING_RE.search(text[s_start:s_end])) and (
            text[s_end:s_end + 1] == "?" or text[s_start:s_end].strip().lower().startswith("nếu")
        )
        clauses = []
        prev_end = s_start
        for start, end in _split_spans(text, s_start, s_end, _SUB_CLAUSE_RE):
            window = text[start:end]
            counts = {}
            neg, pos = (0, 0) if asking else _score_sentiment_window(
                _AIM_RE.split(window)[0], negative_hints, positive_hints, counts
            )
            clauses.append({
                "start": start, "end": end, "neg": neg, "pos": pos,
                "negated": counts.get("negated", 0), "inferred": False, "asking": asking,
                "turn": bool(clauses) and bool(
                    _CONTRAST_RE.search(text[prev_end:start]) or _CONTRAST_START_RE.match(window)
                    or _CONTRAST_RE.match(window.lstrip()) or re.search(r"\briêng\b", text[prev_end:start], re.IGNORECASE)
                ),
            })
            prev_end = end

        def silent(c):
            return not (c["neg"] or c["pos"] or c["negated"] or c["inferred"] or c["asking"]) and not _NO_OPINION_RE.search(
                text[c["start"]:c["end"]]
            )

        def set_opposite(target, source):
            if bool(source["neg"]) != bool(source["pos"]):
                target["neg"], target["pos"], target["inferred"] = (0, 1, True) if source["neg"] else (1, 0, True)

        for i in range(1, len(clauses)):
            # Only forwards: "Tài liệu đã gửi, nhưng giao hàng trễ" states a fact first, not praise.
            # analyze_text looks backwards itself when both clauses are about the same theme.
            if clauses[i]["turn"]:
                clauses[i]["after_silent"] = silent(clauses[i - 1])
                if silent(clauses[i]):
                    set_opposite(clauses[i], clauses[i - 1])
        sentences.append(clauses)
    return sentences


def analyze_text(text, config_dir=None):
    """Return rule-based priority flags, themes, exact evidence spans, and sentiment hint."""
    text = text or ""
    analysis_text = _strip_trailing_team_signature(text)
    library = load_keyword_library(config_dir)
    theme_keywords = library["theme_keywords"]
    negative_hints = library["negative_hints"]
    positive_hints = library["positive_hints"]

    priority_flags, evidence = scan_priority_only(analysis_text, config_dir=config_dir)

    mentions_invoice = bool(_INVOICE_RE.search(analysis_text))
    themes = []
    for theme_name, keywords in theme_keywords.items():
        matched = False
        for kw in keywords:
            spans = _find_all_spans(analysis_text, kw)
            if theme_name == "delivery_communication" and kw.strip().lower() == "trễ" and spans:
                spans = [
                    sp for sp in spans
                    if _DELIVERY_CONTEXT_RE.search(_clause_for_span(analysis_text, sp[0], sp[1]))
                ]
            spans = [
                sp for sp in spans
                if not _is_off_theme_span(analysis_text, theme_name, sp[0], sp[1], mentions_invoice)
            ]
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

    # Per-aspect sentiment heuristic scoped to the clause containing each theme span,
    # plus propagation from a theme-less trailing clause to the nearest preceding theme
    # within the same sentence (Bước 4E K3).
    theme_acc = {t: {"neg": 0, "pos": 0, "negated": 0, "inferred": False, "asking": False} for t in themes}
    theme_ev_spans = [e for e in evidence if e["type"] == "theme"]
    incident_clauses = []

    for clause_list in sentence_clauses(analysis_text, negative_hints, positive_hints):
        last_theme = None
        for clause in clause_list:
            c_start, c_end = clause["start"], clause["end"]
            window = analysis_text[c_start:c_end]
            clause_spans = [
                e for e in theme_ev_spans
                if e["start"] >= c_start and e["end"] <= c_end
            ]
            # Preserve order of appearance; nearest-to-end theme becomes last_theme for next clause
            clause_themes = []
            for e in sorted(clause_spans, key=lambda x: (x["end"], x["start"])):
                if e["label"] not in clause_themes:
                    clause_themes.append(e["label"])
            incident_clauses.append((window, "reported_product_concern" in clause_themes))
            wn, wp, c_counts = clause["neg"], clause["pos"], {"negated": clause["negated"]}
            if clause_themes:
                for tname in clause_themes:
                    if tname in theme_acc:
                        theme_acc[tname]["neg"] += wn
                        theme_acc[tname]["pos"] += wp
                        theme_acc[tname]["negated"] += c_counts.get("negated", 0)
                        theme_acc[tname]["inferred"] |= clause["inferred"]
                        theme_acc[tname]["asking"] |= clause["asking"]
                last_theme = clause_themes[-1]
            elif last_theme and not _INVOICE_RE.search(window) and (wn > 0 or wp > 0 or c_counts.get("negated", 0) > 0):
                theme_acc[last_theme]["neg"] += wn
                theme_acc[last_theme]["pos"] += wp
                theme_acc[last_theme]["negated"] += c_counts.get("negated", 0)
                theme_acc[last_theme]["inferred"] |= clause["inferred"]
                if clause.get("after_silent") and bool(wn) != bool(wp):
                    # "Thợ làm gọn, mỗi tội đến trễ": same subject, so the first half is the other side.
                    theme_acc[last_theme]["pos" if wn else "neg"] += 1
                    theme_acc[last_theme]["inferred"] = True

    aspect_sentiments = {}
    aspect_basis = {}
    for theme_name in themes:
        if priority_flags and theme_name == "reported_product_concern":
            aspect_sentiments[theme_name] = "negative"
            aspect_basis[theme_name] = "rule"
            continue
        acc = theme_acc[theme_name]
        local_neg = acc["neg"]
        local_pos = acc["pos"]
        aspect_basis[theme_name] = "rule"
        if local_neg > 0 and local_pos == 0:
            aspect_sentiments[theme_name] = "negative"
        elif local_pos > 0 and local_neg == 0:
            aspect_sentiments[theme_name] = "positive"
        elif local_pos > 0 and local_neg > 0:
            aspect_sentiments[theme_name] = "mixed"
        elif acc["negated"] > 0 or acc["asking"]:
            aspect_sentiments[theme_name] = "neutral"
        else:
            aspect_sentiments[theme_name] = "neutral"
            aspect_basis[theme_name] = "fallback"
        if acc["inferred"]:
            aspect_basis[theme_name] = "contrast"

    # Bước 4E (K4): Sự cố đã xử lý xong, khách chỉ nhắc tới sự cố mà không còn phàn nàn thiết bị
    # và không có cờ ưu tiên -> reported_product_concern = neutral (basis='rule' để mô hình không ghi đè).
    if (
        "reported_product_concern" in themes
        and not priority_flags
        and _incident_resolved(incident_clauses, negative_hints, positive_hints)
        and not _INCIDENT_ONGOING_RE.search(analysis_text)
        and not _EQUIPMENT_DIRECT_PRAISE_RE.search(analysis_text)
    ):
        aspect_sentiments["reported_product_concern"] = "neutral"
        aspect_basis["reported_product_concern"] = "rule"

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
        # Themes the model may not add: nothing in an invoicing remark supports them.
        "model_blocked_themes": [
            t for t, supported in (
                ("quotation_clarity", _QUOTE_TERM_RE.search(analysis_text)),
                ("response_time", _REPLY_DELAY_RE.search(analysis_text)),
            ) if mentions_invoice and not supported and t not in themes
        ],
        "no_complaint_statement": bool(no_complaint and not themes),
        "needs_review": needs_review,
        "needs_review_reason": needs_review_reason,
        "product_mentions": extract_product_mentions(text),
    }
