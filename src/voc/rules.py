# Nâng cấp bởi: Minh_Trung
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
        "bắt máy", "nghe máy", "nghe điện thoại", "gọi lại", "im lặng",
        "tổng đài", "hotline", "trực zalo", "trực hotline", "tin nhắn",
        "tư vấn", "kịp thời", "rep", "gửi mail", "giờ làm việc",
    ],
    "quotation_clarity": [
        "báo giá", "bảng giá", "đơn giá", "hạng mục", "chi phí",
        "phần vận chuyển", "phí vận chuyển", "rõ ràng", "vat",
        "điều khoản thanh toán", "cấu hình", "tổng tiền", "giá đã giảm",
        "giá ghi",
    ],
    "delivery_communication": [
        "giao hàng", "lịch giao", "trễ", "báo trước", "có hàng", "2 tuần",
        "delay", "tiến độ giao", "mã vận đơn", "đơn hàng", "đúng hẹn",
        "đúng ngày", "giao sớm", "đóng gói", "tài xế", "thiếu một thùng",
        "thiếu phụ kiện", "thiếu ốc vít", "hối giao", "nhận hàng",
        "giao về", "giao trễ", "giao thiếu", "giao đủ",
        "giao đúng", "giao nhanh", "giao chậm", "giao tận",
    ],
    "product_documentation": [
        "tài liệu", "hướng dẫn", "hdsd", "hd lap dat",
        "catalogue", "catalog", "datasheet", "manual",
        "chứng nhận", "chứng chỉ", "co/cq", "co cq",
        "bản vẽ", "bản vẽ đấu nối", "thông số kỹ thuật",
        "sơ đồ đấu dây", "sai số", "thiếu trang", "tiếng anh",
        # CO (Certificate of Origin — Giấy chứng nhận xuất xứ): Chứng minh hàng hóa được sản xuất tại quốc gia/vùng lãnh thổ nào. Giấy này giúp xác định nguồn gốc hợp pháp và hưởng ưu đãi thuế quan (nếu có).

        # CQ (Certificate of Quality — Giấy chứng nhận chất lượng): Xác nhận hàng hóa đạt tiêu chuẩn chất lượng của nhà sản xuất hoặc tiêu chuẩn quốc tế (như ISO, CE, RoHS...).

    ],
    "service_coordination": [
        "kỹ thuật viên", "kỹ thuật", "thợ", "đội lắp đặt",
        "hẹn lịch", "bảo trì", "lắp đặt", "sửa chữa", "sửa",
        "đúng giờ", "tới trễ", "hẹn trễ", "hẹn lại", "đồ nghề",
        "vận hành", "kiểm tra lại",
    ],
    "reported_product_concern": [
        "nóng bất thường", "nhiệt độ cao", "nhiệt độ tăng", "nóng hơn", "nóng lên",
        "nóng đỏ", "nóng rát", "rò rỉ", "rò dầu", "rỉ nước", "rò điện",
        "nhiễm điện", "rung mạnh", "rung lắc", "hơi rung", "chạy rung",
        "mùi khét", "bốc khói", "có khói", "cháy", "nổ", "xẹt lửa", "tia lửa",
        "chập điện", "bị chập", "giật điện", "điện giật", "bị giật",
        "quá nhiệt", "dừng sản xuất", "ngừng máy", "máy dừng", "đứng máy",
        "đứng chuyền", "ngưng sản xuất", "ngừng chạy", "chuyền dừng",
        "chuyền ngừng", "sự cố", "hỏng", "hư", "lỗi", "báo lỗi",
        "không lên", "không hoạt động", "không bật", "không chạy",
        "không khởi động", "bật có lên đâu", "có chạy được đâu",
        "không ổn định", "không êm", "kêu to", "kêu lạch cạch", "chạy ồn",
        "tiếng hú", "bị kẹt", "trầy sơn", "bị mờ", "tự ngắt", "áp yếu",
        "mất phanh", "chảy nhựa", "nước tràn",
    ],
}

NEGATIVE_HINTS = [
    "chậm", "trễ", "thiếu", "không ai", "chưa ai", "nóng bất thường",
    "nhiệt độ cao", "nhiệt độ tăng", "nóng hơn", "nóng lên",
    "rò rỉ", "rò dầu", "rỉ nước", "rung mạnh", "rung lắc", "hơi rung", "delay",
    "ko ổn", "ko ok", "ko dc", "ko đc", "không ổn", "không ổn định",
    "mùi khét", "bốc khói", "có khói", "cháy", "nổ", "chập điện", "bị chập",
    "giật điện", "điện giật", "bị giật", "rò điện", "nhiễm điện",
    "xẹt lửa", "tia lửa", "chảy nhựa", "nóng rát", "nóng đỏ",
    "quá nhiệt", "dừng sản xuất", "ngừng máy", "máy dừng", "đứng máy",
    "đứng chuyền", "ngưng sản xuất", "ngừng chạy", "chuyền dừng",
    "chuyền ngừng", "lỗi", "báo lỗi", "hỏng", "hư",
    "không lên", "không hoạt động", "không bật", "không chạy",
    "không khởi động", "không êm", "không ăn", "khong an",
    "kém", "tệ", "thất vọng", "không đáng",
    "bận", "máy bận", "im lặng", "mập mờ", "khó hiểu", "khó đọc",
    "sai số", "ghi sai", "gửi sai", "kêu to", "lạch cạch", "chạy ồn",
    "tiếng hú", "bị kẹt", "trầy sơn", "bị mờ", "bừa bộn", "làm ẩu",
    "áp yếu", "tự ngắt", "mất phanh", "bị thương", "thiếu một nửa",
    "giao hàng trễ", "trễ hẹn", "giao trễ", "trả lời chậm", "rep chậm",
    "thiếu co/cq", "thiếu co cq", "thiếu vat", "thiếu phụ kiện", "thiếu trang",
    "không hiểu", "không rõ", "chưa thấy", "vẫn chưa", "hẹn hoài", "không tới",
    "cần xem lại", "máy kêu", "đã kêu", "đã rung", "chạy rung", "móp méo",
    "giải đố", "toàn tiếng anh", "sai hẹn", "bỏ sót",
]

ABBREV_MAP = {
    "ko": "không",
    "k": "không",
    "khg": "không",
    "dc": "được",
    "đc": "được",
    "ktra": "kiểm tra",
    "sp": "sản phẩm",
    "bh": "bảo hành",
    "hdn": "hướng dẫn",
    "hdld": "hướng dẫn",
    "bg": "báo giá",
    "gh": "giao hàng",
    "ktv": "kỹ thuật viên",
    "rep": "trả lời",
    "ok": "ổn",
    "delay": "trễ",
    "catalog": "catalogue",
    "catalogu": "catalogue",
}

POSITIVE_HINTS = [
    "rõ ràng", "dễ hiểu", "dễ đọc", "chi tiết", "minh bạch", "đầy đủ",
    "tốt", "nhanh", "lẹ", "kịp thời", "hài lòng", "chu đáo", "nhiệt tình",
    "tận tình", "cẩn thận", "gọn gàng", "sạch sẽ", "ổn định", "chuyên nghiệp",
    "đúng hẹn", "đúng ngày", "đúng giờ", "yên tâm", "ưng",
    "bắt máy ngay", "rep liền", "rep lẹ", "trả lời ngay", "đàng hoàng",
    "chịu khó", "tay nghề tốt", "trình là duyệt", "trình sếp duyệt",
    "không có gì phải thắc mắc", "chạy êm", "máy êm", "đóng gói kỹ",
    "làm kỹ", "làm tốt", "giao nhanh", "giao đủ", "giao sớm",
    "ổn",
]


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


def _expand_abbreviations_with_map(text):
    """Expand common Vietnamese B2B shorthand while mapping each expanded char back to original text."""
    out_chars = []
    idx_map = []
    for m in re.finditer(r"[A-Za-zÀ-ỹĐđ0-9_/]+|[^A-Za-zÀ-ỹĐđ0-9_/]+", text):
        tok = m.group(0)
        start, end = m.start(), m.end()
        rep = ABBREV_MAP.get(tok.lower())
        if rep:
            for ch in rep:
                out_chars.append(ch)
                idx_map.append(start)
        else:
            for offset, ch in enumerate(tok):
                out_chars.append(ch)
                idx_map.append(start + offset)
    return "".join(out_chars), idx_map


def _find_all_spans(text, keyword):
    """Find whole-word occurrences of keyword with original (start, end) offsets.

    Uses exact-diacritic case-insensitive matching when text contains Vietnamese
    diacritics. Falls back to accent-insensitive matching ONLY for unaccented
    input text and multi-word keywords to avoid homograph false positives
    (e.g. 'nó' vs 'nổ', 'chạy' vs 'cháy', 'không' vs 'hỏng').
    Also supports common B2B shorthand expansion while keeping exact original offsets.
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

    # Check common B2B shorthand expansion while preserving exact offsets in original text
    exp_text, exp_map = _expand_abbreviations_with_map(text)
    if exp_text != text:
        for match in pattern.finditer(exp_text):
            es, ee = match.start(), match.end()
            if _has_word_boundaries(exp_text, es, ee):
                orig_start = exp_map[es]
                # Advance orig_end to cover the full original token
                orig_end = exp_map[ee - 1]
                while orig_end < len(text) and _is_word_char(text[orig_end]):
                    orig_end += 1
                span = (orig_start, orig_end, text[orig_start:orig_end])
                if span not in spans:
                    spans.append(span)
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


# [RFP: Pilot Taxonomy / ANL 01 / ANL 02]
# - Tối đa 12 chủ đề được phê duyệt 
#   (Up to twelve approved themes)
# - Chốt tối thiểu 3 chủ đề bắt buộc cho cổng G1 
#   (Freeze at least three mandatory themes at G1)
# - Tối đa 5 chủ đề/mục; vượt quá 5 phải bật needs_review 
#   (Up to five themes per item)
MAX_TAXONOMY_THEMES = 12
MIN_MANDATORY_THEMES_G1 = 3
MAX_THEMES_BEFORE_REVIEW = 5
VALID_TAXONOMY_MODES = {"auto", "manual_only"}

NEGATION_CUES = {"không", "chưa", "chẳng", "chả", "ko", "k", "hết", "khong", "chua", "chang"}
SELF_NEGATED_PREFIXES = ("không ", "chưa ", "khong ", "chua ")


def _valid_theme_names(config_dir=None):
    taxonomy = load_taxonomy(config_dir)
    if taxonomy:
        return [t["theme_name"] for t in taxonomy[:MAX_TAXONOMY_THEMES]]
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
    """[RFP: ANL 01 / Pilot Taxonomy] Load approved signed taxonomy with metadata, version, and mode."""
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    path = base / "taxonomy_v0.1.csv"
    themes = []
    if not path.exists():
        return themes
    with open(path, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            name = (row.get("theme_name") or "").strip()
            if name and len(themes) < MAX_TAXONOMY_THEMES:
                mode = (row.get("mode") or "auto").strip().lower()
                if mode not in VALID_TAXONOMY_MODES:
                    mode = "auto"
                themes.append({
                    "theme_id": (row.get("theme_id") or "").strip(),
                    "theme_name": name,
                    "mandatory": (row.get("mandatory") or "").strip().lower() == "yes",
                    "mode": mode,
                    "version": (row.get("version") or "v0.1").strip() or "v0.1",
                    "description": (row.get("description") or "").strip(),
                    "inclusions": (row.get("inclusions") or "").strip(),
                    "exclusions": (row.get("exclusions") or "").strip(),
                    "example": (row.get("example") or "").strip(),
                })
    return themes


def save_taxonomy(themes, config_dir=None):
    """[RFP: ANL 01 / Pilot Taxonomy / G1] Save approved taxonomy with max-12 cap and min-3 mandatory lock."""
    if not isinstance(themes, list) or not themes:
        raise ValueError("Danh sách taxonomy không được để trống.")
    if len(themes) > MAX_TAXONOMY_THEMES:
        raise ValueError(
            f"[RFP: Pilot Taxonomy] Vượt quá trần tối đa {MAX_TAXONOMY_THEMES} chủ đề được phê duyệt."
        )

    cleaned = []
    seen_names = set()
    mandatory_count = 0
    for idx, item in enumerate(themes, start=1):
        if not isinstance(item, dict):
            continue
        name = re.sub(r"[^a-z0-9_]+", "_", str(item.get("theme_name") or "").strip().lower()).strip("_")
        if not name:
            raise ValueError(f"Chủ đề dòng {idx} thiếu theme_name hợp lệ.")
        if name in seen_names:
            raise ValueError(f"Trùng tên chủ đề: {name}.")
        seen_names.add(name)
        is_mandatory = bool(item.get("mandatory"))
        if is_mandatory:
            mandatory_count += 1
        mode = str(item.get("mode") or "auto").strip().lower()
        if mode not in VALID_TAXONOMY_MODES:
            raise ValueError(f"Chế độ mode không hợp lệ cho {name} (chỉ nhận auto hoặc manual_only).")
        desc = str(item.get("description") or "").strip()
        if not desc:
            raise ValueError(f"[RFP: ANL 01] Chủ đề {name} phải có mô tả (description).")
        tid = str(item.get("theme_id") or f"T{idx:02d}").strip() or f"T{idx:02d}"
        cleaned.append({
            "theme_id": tid,
            "theme_name": name,
            "mandatory": is_mandatory,
            "mode": mode,
            "version": str(item.get("version") or "v0.1").strip() or "v0.1",
            "description": desc,
            "inclusions": str(item.get("inclusions") or "").strip(),
            "exclusions": str(item.get("exclusions") or "").strip(),
            "example": str(item.get("example") or "").strip(),
        })

    if mandatory_count < MIN_MANDATORY_THEMES_G1:
        raise ValueError(
            f"[RFP: Pilot Taxonomy / G1] Phải chốt tối thiểu {MIN_MANDATORY_THEMES_G1} chủ đề bắt buộc (mandatory=yes) cho cổng G1."
        )

    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    base.mkdir(parents=True, exist_ok=True)
    path = base / "taxonomy_v0.1.csv"
    fieldnames = [
        "theme_id",
        "theme_name",
        "mandatory",
        "mode",
        "version",
        "description",
        "inclusions",
        "exclusions",
        "example",
    ]
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for row in cleaned:
            writer.writerow({**row, "mandatory": "yes" if row["mandatory"] else "no"})
    return cleaned


def load_label_review_backlog(config_dir=None):
    """[RFP: ANL 01 / Pilot Taxonomy] Load unapproved candidate labels proposed by models for review."""
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    path = base / "label_review_backlog.json"
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def record_backlog_label(label, source_text="", source="ai_model", config_dir=None):
    """[RFP: ANL 01 / Pilot Taxonomy] Route model-generated unknown labels to review backlog, never production."""
    cleaned_label = str(label or "").strip().lower()
    if not cleaned_label:
        return None
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    base.mkdir(parents=True, exist_ok=True)
    path = base / "label_review_backlog.json"
    items = load_label_review_backlog(config_dir)
    excerpt = str(source_text or "").strip()[:160]
    for entry in items:
        if entry.get("label") == cleaned_label and entry.get("status") == "pending":
            entry["occurrences"] = int(entry.get("occurrences", 1)) + 1
            if excerpt and not entry.get("sample_text"):
                entry["sample_text"] = excerpt
            path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            return entry
    new_entry = {
        "label": cleaned_label,
        "source": source,
        "status": "pending",
        "occurrences": 1,
        "sample_text": excerpt,
    }
    items.append(new_entry)
    path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return new_entry


def resolve_backlog_label(label, decision, config_dir=None):
    """[RFP: ANL 01] Mark a candidate backlog label as approved_to_add or rejected."""
    cleaned_label = str(label or "").strip().lower()
    dec = str(decision or "").strip().lower()
    if dec not in {"approved", "rejected"}:
        raise ValueError("Quyết định backlog chỉ nhận: approved hoặc rejected.")
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    path = base / "label_review_backlog.json"
    items = load_label_review_backlog(config_dir)
    found = None
    for entry in items:
        if entry.get("label") == cleaned_label:
            entry["status"] = dec
            found = entry
    if not found:
        raise ValueError(f"Không tìm thấy nhãn chờ duyệt: {cleaned_label}.")
    path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return items


def _is_negated_before(text, span_start):
    """Check if a Vietnamese negation cue appears within 1-3 tokens before span_start in the same clause."""
    before = text[:span_start]
    clause = re.split(r"[.,;!?\n]+|\b(?:nhưng|tuy nhiên)\b", before, flags=re.IGNORECASE)[-1]
    tokens = re.findall(r"[^\W_]+", clause.lower(), flags=re.UNICODE)
    recent = tokens[-3:]
    return any(tok in NEGATION_CUES for tok in recent)


_DOUBLE_NEGATION_POS_RE = re.compile(
    r"(?:chưa\s+(?:bao\s+giờ|lần\s+nào|bữa\s+nào)|chua\s+(?:bao\s+gio|lan\s+nao|bua\s+nao))"
    r".*?(?:không|chẳng|chả|khong|chang|cha)"
    r"|(?:không\s+phải|khong\s+phai)\s+(?:gọi\s+lần\s+hai|đợi\s+lâu|hối|lo|goi\s+lan\s+hai|doi\s+lau)",
    re.IGNORECASE,
)

_SARCASM_PATTERNS = [
    re.compile(r"(?:nhanh|lẹ|sớm|đúng\s+hẹn)\s+(?:ghê|quá|dữ\s+thần).*?(?:chờ\s+đúng|mới\s+có|chứ\s+mấy|tuần\s+sau|mới\s+thấy)", re.IGNORECASE),
    re.compile(r"(?:rõ|đẹp)\s+(?:đến\s+mức|lắm).*?(?:chưa\s+hiểu|không\s+biết)", re.IGNORECASE),
    re.compile(r"(?:êm|nhiệt\s+tình|tuyệt\s+vời|giỏi)\s+(?:lắm|quá).*?(?:tiếng\s+hú|hỏng\s+thêm|không\s+quay\s+lại|y\s+như\s+cũ)", re.IGNORECASE),
    re.compile(r"(?:tiết\s+kiệm|trưng\s+cho\s+đẹp).*?(?:có\s+chạy\s+được\s+đâu|bật\s+có\s+lên\s+đâu)", re.IGNORECASE),
    re.compile(r"(?:ngắm\s+máy.*?(?:rồi\s+về|hay\s+thật)|làm\s+kiểng|đúng\s+hẹn\s+của\s+tuần\s+sau|xin\s+phép\s+không\s+quay\s+lại)", re.IGNORECASE),
    re.compile(r"(?:chỉ\s+thiếu\s+một\s+nửa|chi\s+thieu\s+mot\s+nua)", re.IGNORECASE),
]


_INFO_QUESTION_RE = re.compile(
    r"(?:cho\s+(?:tôi|em|mình)\s+hỏi|cho\s+hoi|có\s+ai\s+trực|co\s+ai\s+truc|"
    r"bao\s+lâu|mấy\s+giờ|số\s+nào|ở\s+đâu|không\s+(?:ạ|vậy|shop)\s*\?|"
    r"hỏi\s+.*\s+(?:thì|sẽ|có)\s+.*\?)",
    re.IGNORECASE,
)


def _has_sarcasm_cue(text):
    norm = _normalize_plain(text or "")
    for pat in _SARCASM_PATTERNS:
        if pat.search(text or "") or pat.search(norm):
            return True
    return False


def _score_sentiment_window(window, negative_hints, positive_hints):
    """Score negative/positive hits in a clause with Vietnamese negation handling."""
    if _DOUBLE_NEGATION_POS_RE.search(window):
        return 0, 1
    norm_win = _normalize_plain(window)
    if "đáng lẽ" in window.lower() or "dang le" in norm_win:
        return 1, 0

    neg_hits = 0
    pos_hits = 0
    for kw in negative_hints:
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
            else:
                # Negated defect (e.g. "không thiếu", "chưa trễ", "không mập mờ")
                pos_hits += 1
    for kw in positive_hints:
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


def analyze_text(text, config_dir=None):
    """Return rule-based priority flags, themes, exact evidence spans, and sentiment hint."""
    text = text or ""
    library = load_keyword_library(config_dir)
    theme_keywords = library["theme_keywords"]
    negative_hints = library["negative_hints"]
    positive_hints = library["positive_hints"]

    priority_flags, evidence = scan_priority_only(text, config_dir=config_dir)

    # [RFP: Pilot Taxonomy] Chỉ tự động gắn nhãn các chủ đề đã duyệt ở chế độ auto;
    # các chủ đề manual_only (chưa đủ dữ liệu mẫu) để nhân sự gắn tay ở 02_CLASSIFY.
    taxonomy = load_taxonomy(config_dir)
    manual_only_themes = {t["theme_name"] for t in taxonomy if t.get("mode") == "manual_only"}
    approved_theme_names = {t["theme_name"] for t in taxonomy} if taxonomy else None

    themes = []
    for theme_name, keywords in theme_keywords.items():
        if approved_theme_names is not None and theme_name not in approved_theme_names:
            continue
        if theme_name in manual_only_themes:
            continue
        matched = False
        for kw in keywords:
            spans = _find_all_spans(text, kw)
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

    clause_break_re = re.compile(
        r"[.,;!?\n]+|\b(?:nhưng|nhung|tuy nhiên|tuy nhien|có điều|co dieu|"
        r"tiếc là|tiec la|chỉ tiếc|chi tiec|mỗi tội|moi toi|bù lại|bu lai|"
        r"được cái|duoc cai|trừ khoản|tru khoan|ngoài chuyện|ngoai chuyen|"
        r"mặc dù|mac du|tuy|dù)\b",
        re.IGNORECASE,
    )
    clauses = [c.strip() for c in clause_break_re.split(text) if c.strip()] or [text]
    neg_hits = 0
    pos_hits = 0
    for cl in clauses:
        cn, cp = _score_sentiment_window(cl, negative_hints, positive_hints)
        neg_hits += cn
        pos_hits += cp

    is_sarcastic = _has_sarcasm_cue(text)
    is_info_question = bool(_INFO_QUESTION_RE.search(text)) and "?" in text
    if is_sarcastic or priority_flags or (neg_hits > 0 and pos_hits == 0):
        sentiment_hint = "negative"
    elif is_info_question and neg_hits == 0:
        sentiment_hint = "neutral"
    elif pos_hits > 0 and neg_hits == 0:
        sentiment_hint = "positive"
    elif pos_hits > 0 and neg_hits > 0:
        sentiment_hint = "mixed"
    else:
        sentiment_hint = "neutral"

    evidence.sort(key=lambda e: (e["start"], e["end"]))

    # Per-aspect sentiment heuristic scoped to the clause containing each theme span
    aspect_sentiments = {}
    for theme_name in themes:
        if is_sarcastic or (priority_flags and theme_name == "reported_product_concern"):
            aspect_sentiments[theme_name] = "negative"
            continue
        theme_spans = [e for e in evidence if e["type"] == "theme" and e["label"] == theme_name]
        local_neg = 0
        local_pos = 0
        seen_windows = set()
        for sp in theme_spans:
            before = text[: sp["start"]]
            after = text[sp["end"] :]
            prev_breaks = list(clause_break_re.finditer(before))
            win_start = prev_breaks[-1].end() if prev_breaks else 0
            next_break = clause_break_re.search(after)
            win_end = sp["end"] + next_break.start() if next_break else len(text)
            win_key = (win_start, win_end)
            if win_key in seen_windows:
                continue
            seen_windows.add(win_key)
            window = text[win_start:win_end]
            wn, wp = _score_sentiment_window(window, negative_hints, positive_hints)
            local_neg += wn
            local_pos += wp
        if local_neg > 0 and local_pos == 0:
            aspect_sentiments[theme_name] = "negative"
        elif local_pos > 0 and local_neg == 0:
            aspect_sentiments[theme_name] = "positive"
        elif local_pos > 0 and local_neg > 0:
            aspect_sentiments[theme_name] = "mixed"
        else:
            aspect_sentiments[theme_name] = sentiment_hint

    needs_review = False
    needs_review_reason = ""
    if len(themes) == 0:
        needs_review = True
        needs_review_reason = "no_supported_theme"
    elif len(themes) > MAX_THEMES_BEFORE_REVIEW:
        needs_review = True
        needs_review_reason = "exceeds_five_themes"

    return {
        "themes": themes,
        "priority_flags": priority_flags,
        "evidence": evidence,
        "sentiment_hint": sentiment_hint,
        "aspect_sentiments": aspect_sentiments,
        "needs_review": needs_review,
        "needs_review_reason": needs_review_reason,
    }
