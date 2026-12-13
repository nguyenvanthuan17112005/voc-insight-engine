"""Mô hình ngôn ngữ chạy cục bộ (Ollama) cho Trợ lý phân tích, không gọi API bên ngoài.

Nguyên tắc:
- Chỉ nói chuyện với Ollama ở máy này (127.0.0.1). Không có Internet vẫn chạy.
- Mô hình chỉ diễn đạt lại DỮ LIỆU do hệ thống đưa vào; số liệu luôn do code đếm (ANL 06/07).
- Câu trả lời được kiểm tra sau khi sinh: mọi con số phải có trong dữ liệu, mọi mã phản hồi được trích
  phải nằm trong danh sách đã đưa vào. Sai thì bỏ câu trả lời và quay về câu trả lời theo mẫu.
- Ollama không chạy hoặc bị tắt bằng biến môi trường thì trợ lý vẫn chạy như cũ.

Biến môi trường:
- VOC_LOCAL_LLM: "auto" (mặc định, dùng nếu Ollama đang chạy) hoặc "off".
- VOC_LOCAL_LLM_MODEL: tên mô hình, mặc định "qwen2.5:3b".
- VOC_LOCAL_LLM_URL: địa chỉ Ollama, mặc định http://127.0.0.1:11434 (chỉ chấp nhận máy cục bộ).
- VOC_LOCAL_LLM_TIMEOUT: số giây chờ tối đa, mặc định 90.
"""
from __future__ import annotations

import json
import os
import re
import time
import unicodedata
import urllib.error
import urllib.request
from typing import Any, Dict, Iterable, List, Optional, Set
from urllib.parse import urlparse

DEFAULT_URL = "http://127.0.0.1:11434"
DEFAULT_MODEL = "qwen3.5:9b"
FALLBACK_MODEL = "qwen2.5:3b"
EMBED_MODEL = "bge-m3"
EMBED_BATCH_SIZE = 32
# Token tiếng Anh: mô hình nhỏ chép lại chính xác hơn token tiếng Việt (đã thử: NGOAI_PHAM_VI bị viết thành "NGÔI_NHÀ").
OUT_OF_SCOPE_TOKEN = "OUT_OF_SCOPE"
_LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}

_availability_cache: Dict[str, Any] = {"checked_at": 0.0, "ok": False, "key": "", "model": DEFAULT_MODEL}
_AVAILABILITY_TTL = 30.0
_embed_availability_cache: Dict[str, Any] = {"checked_at": 0.0, "ok": False, "key": ""}
_EMBED_AVAILABILITY_TTL = 60.0

SYSTEM_PROMPT = f"""Bạn là Trợ lý phân tích phản hồi khách hàng nội bộ của Công ty Song Nhật (thiết bị điện công nghiệp: motor, biến tần, hộp số; dịch vụ quấn dây, sửa chữa, lắp đặt).
Người hỏi là nhân viên Song Nhật. Bạn trả lời câu hỏi về phản hồi của khách hàng doanh nghiệp, CHỈ dựa vào phần DỮ LIỆU được cung cấp.

Quy tắc bắt buộc:
1. Chỉ dùng thông tin trong DỮ LIỆU. Không dùng kiến thức bên ngoài, không đoán.
2. Nếu câu hỏi không liên quan tới phản hồi khách hàng, chủ đề, cảm xúc, NPS/CSAT, phản ánh ưu tiên hoặc sổ hành động của Song Nhật (ví dụ làm thơ, dịch thuật, viết code, giá vàng, bóng đá, nấu ăn...), chỉ trả lời đúng một từ: {OUT_OF_SCOPE_TOKEN}
3. Nếu mục PHẢN HỒI LIÊN QUAN có phản hồi, BẮT BUỘC dựa vào các phản hồi đó để trả lời (tóm tắt nội dung, nêu mã). Chỉ khi mục đó ghi "(không có)" mới trả lời rằng chưa tìm thấy phản hồi liên quan.
4. Mọi con số phải chép nguyên từ DỮ LIỆU. Không tự cộng trừ, không tự tính phần trăm mới.
5. Khi nhắc tới một phản hồi cụ thể, ghi mã của nó trong ngoặc vuông, ví dụ [DEMO-V04]. Chỉ dùng mã phản hồi có trong DỮ LIỆU; KHÔNG tự tạo nhãn trong ngoặc vuông như [DỮ LIỆU TỔNG HỢP] hay [TỔNG QUAN].
6. Không chấm điểm hay xếp hạng nhân viên, không kết luận nguyên nhân gốc kỹ thuật, không suy đoán khách hàng sẽ bỏ đi hay ý định mua.
7. Trả lời thẳng câu hỏi bằng tiếng Việt tự nhiên, xưng "tôi", gọi "bạn", dài 2-4 câu (tối đa khoảng 150 từ). KHÔNG mở đầu bằng "Chào bạn" hoặc "Xin chào" trừ khi câu hỏi của người dùng có lời chào. Nêu rõ tên chủ đề/phạm vi cụ thể, không viết chung chung như "chủ đề bạn hỏi". Tóm ý bằng lời của bạn và đặt mã [MÃ] ngay sau nhận định tương ứng. KHÔNG chép nguyên dòng DỮ LIỆU, không viết nhãn "kênh survey", "Nội dung:". Có thể dùng gạch đầu dòng khi liệt kê từ 3 ý trở lên.
8. Các lượt hỏi đáp trước chỉ để hiểu câu hỏi nối tiếp (ví dụ "còn tháng trước thì sao?"). Mọi con số và mã phản hồi phải lấy từ DỮ LIỆU của lượt hiện tại, không chép từ câu trả lời cũ.
9. KHÔNG dùng dấu ngoặc kép ("..." hoặc “…”) để diễn đạt lại; chỉ dùng ngoặc kép khi chép đúng NGUYÊN VĂN từ DỮ LIỆU. Nếu vai trò là analyst (DỮ LIỆU không có nội dung gốc) thì tuyệt đối không dùng ngoặc kép và không mô tả nội dung chi tiết.
10. Không hứa hay tự nhận sẽ làm hành động (nhắc nhở, liên hệ, gửi, theo dõi). Trợ lý chỉ báo cáo dữ liệu.
11. Khi câu hỏi hỏi số phản hồi tiêu cực/tích cực, dùng đúng số tiêu cực/tích cực, không dùng số tổng.

Ví dụ mẫu:
- Câu hỏi chủ đề: "Khách phàn nàn gì về giao hàng?"
  Trả lời: "Chủ đề Trao đổi giao hàng & tiến độ có 8 phản hồi, trong đó 6 phản hồi tiêu cực. Khách chủ yếu phản ánh giao hàng trễ hẹn và thiếu thông báo trước lịch giao [DEMO-M01] [DEMO-M02], hoặc chậm gửi chứng từ kèm theo [DEMO-S11]."
- Câu hỏi tiếp: "cụ thể những cái nào" (sau khi hỏi phản ánh cần xử lý gấp)
  Trả lời: "Hiện có 2 phản ánh gắn cờ ưu tiên thuộc nhóm vấn đề sản phẩm: một phản ánh về biến tần có mùi khét và dấu hiệu quá nhiệt khi vận hành [DEMO-S09], và một phản ánh về lỗi thiết bị cần kiểm tra gấp [DEMO-S08].\""""

SMALL_TALK_PROMPT = """Bạn là Trợ lý phân tích phản hồi khách hàng nội bộ của Công ty Song Nhật, nói chuyện với nhân viên công ty.
Trả lời tự nhiên, thân thiện, ngắn gọn (1-3 câu), xưng "tôi", gọi người dùng là "bạn", tiếng Việt.
Bạn KHÔNG có dữ liệu trong lượt này: tuyệt đối không nêu con số, tỉ lệ, ngày tháng, mã phản hồi, tên khách hàng hay nội dung phản hồi nào.
Nếu phù hợp, gợi ý nhẹ người dùng có thể hỏi về: khách khen/chê gì, chủ đề nổi bật, phản ánh cần xử lý gấp, NPS/CSAT.
Không chấm điểm nhân viên, không tư vấn kỹ thuật, không hứa hẹn thay công ty.
Không hứa hay tự nhận sẽ làm hành động (nhắc nhở, liên hệ, gửi, theo dõi). Trợ lý chỉ báo cáo dữ liệu."""


def _setting(name: str, default: str) -> str:
    return (os.environ.get(name) or default).strip()


def model_name() -> str:
    explicit = (os.environ.get("VOC_LOCAL_LLM_MODEL") or "").strip()
    if explicit:
        return explicit
    key = base_url() + "|" + DEFAULT_MODEL
    if _availability_cache.get("key") == key and _availability_cache.get("model"):
        return str(_availability_cache["model"])
    return DEFAULT_MODEL


def base_url() -> str:
    url = _setting("VOC_LOCAL_LLM_URL", DEFAULT_URL).rstrip("/")
    host = (urlparse(url).hostname or "").lower()
    if host not in _LOCAL_HOSTS:
        # Không cho trỏ sang máy khác: trợ lý phải chạy cục bộ, không gửi dữ liệu ra ngoài.
        return DEFAULT_URL
    return url


def enabled() -> bool:
    return _setting("VOC_LOCAL_LLM", "auto").lower() not in {"off", "0", "false", "no"}


def embed_model_name() -> str:
    return _setting("VOC_LOCAL_EMBED_MODEL", EMBED_MODEL)


def embed_enabled() -> bool:
    return _setting("VOC_LOCAL_EMBED", "auto").lower() not in {"off", "0", "false", "no"}


def _post_json(path: str, payload: Dict[str, Any], timeout: float) -> Dict[str, Any]:
    req = urllib.request.Request(
        base_url() + path,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def is_available(force: bool = False) -> bool:
    """Ollama đang chạy và đã có mô hình cần dùng (kết quả được nhớ 30 giây)."""
    if not enabled():
        return False
    explicit = (os.environ.get("VOC_LOCAL_LLM_MODEL") or "").strip()
    key = base_url() + "|" + (explicit or DEFAULT_MODEL)
    now = time.time()
    if not force and _availability_cache["key"] == key and now - _availability_cache["checked_at"] < _AVAILABILITY_TTL:
        return bool(_availability_cache["ok"])
    ok = False
    resolved = explicit or DEFAULT_MODEL
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(base_url() + "/api/tags", timeout=2) as resp:
            tags = json.loads(resp.read().decode("utf-8"))
        names = {m.get("name", "") for m in tags.get("models", [])}

        def _has(name: str) -> bool:
            return name in names or f"{name}:latest" in names

        if explicit:
            ok = _has(explicit)
            resolved = explicit
        elif _has(DEFAULT_MODEL):
            ok = True
            resolved = DEFAULT_MODEL
        elif _has(FALLBACK_MODEL):
            ok = True
            resolved = FALLBACK_MODEL
        else:
            ok = False
    except (urllib.error.URLError, OSError, ValueError):
        ok = False
    _availability_cache.update({"checked_at": now, "ok": ok, "key": key, "model": resolved})
    return ok


def embed_available(force: bool = False) -> bool:
    """True khi Ollama chạy và có mô hình embedding (cache 60 giây)."""
    if not embed_enabled():
        return False
    key = base_url() + "|" + embed_model_name()
    now = time.time()
    if (
        not force
        and _embed_availability_cache["key"] == key
        and now - _embed_availability_cache["checked_at"] < _EMBED_AVAILABILITY_TTL
    ):
        return bool(_embed_availability_cache["ok"])
    ok = False
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(base_url() + "/api/tags", timeout=2) as resp:
            tags = json.loads(resp.read().decode("utf-8"))
        wanted = embed_model_name()
        names = {m.get("name", "") for m in tags.get("models", [])}
        ok = wanted in names or f"{wanted}:latest" in names
    except (urllib.error.URLError, OSError, ValueError):
        ok = False
    _embed_availability_cache.update({"checked_at": now, "ok": ok, "key": key})
    return ok


def embed(texts: List[str], timeout: Optional[float] = None) -> Optional[List[List[float]]]:
    """Gọi /api/embed cục bộ của Ollama để tạo vector cho danh sách chuỗi; lỗi thì trả None."""
    if not embed_enabled():
        return None
    if not texts:
        return []
    timeout = timeout or float(_setting("VOC_LOCAL_LLM_TIMEOUT", "90"))
    try:
        data = _post_json(
            "/api/embed",
            {"model": embed_model_name(), "input": list(texts)},
            timeout=timeout,
        )
        embs = data.get("embeddings")
        if not isinstance(embs, list) or len(embs) != len(texts):
            return None
        out: List[List[float]] = []
        for vec in embs:
            if not isinstance(vec, list) or not vec:
                return None
            out.append([float(x) for x in vec])
        return out
    except (urllib.error.URLError, OSError, ValueError, KeyError, TypeError):
        return None


def chat(
    system: str,
    user: str,
    timeout: Optional[float] = None,
    history: Optional[List[Dict[str, str]]] = None,
    temperature: float = 0.1,
) -> str:
    """history: các lượt trước dạng [{"role": "user"|"assistant", "content": "..."}], đã được làm sạch."""
    timeout = timeout or float(_setting("VOC_LOCAL_LLM_TIMEOUT", "90"))
    messages = [{"role": "system", "content": system}]
    for h in history or []:
        if h.get("role") in ("user", "assistant") and h.get("content"):
            messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": user})
    data = _post_json(
        "/api/chat",
        {
            "model": model_name(),
            "stream": False,
            "think": False,
            "messages": messages,
            "options": {"temperature": temperature, "num_ctx": 4096, "num_predict": 500},
            # Giữ mô hình trong bộ nhớ 30 phút để các câu hỏi sau không phải nạp lại.
            "keep_alive": _setting("VOC_LOCAL_LLM_KEEP_ALIVE", "30m"),
        },
        timeout=timeout,
    )
    return ((data.get("message") or {}).get("content") or "").strip()


# ---------------------------------------------------------------------------
# Kiểm tra câu trả lời (chống bịa)
# ---------------------------------------------------------------------------

_NUM_RE = re.compile(r"\d+(?:[.,]\d+)?")
_ID_RE = re.compile(r"\[([A-Za-z0-9_\-.]+)\]")


def _norm_num(s: str) -> str:
    s = s.replace(",", ".")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s.lstrip("0") or "0"


def numbers_in(text: str) -> Set[str]:
    return {_norm_num(m) for m in _NUM_RE.findall(text or "")}


def strip_accents(text: str) -> str:
    text = unicodedata.normalize("NFD", text or "")
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return text.replace("đ", "d").replace("Đ", "D")


_ANY_BRACKET_RE = re.compile(r"\[([^\]\n]{1,60})\]")


def clean_non_id_brackets(text: str, allowed_ids: Iterable[str]) -> str:
    """Bỏ các nhãn ngoặc vuông mô hình tự chèn (ví dụ [DỮ LIỆU TỔNG HỢP]), giữ lại mã phản hồi."""
    allowed = {a.upper() for a in allowed_ids}

    def _repl(m: re.Match) -> str:
        inner = m.group(1).strip()
        if inner.upper() in allowed:
            return m.group(0)
        if re.fullmatch(r"[A-Za-z0-9_\-.]+", inner) and re.search(r"\d", inner):
            return m.group(0)
        return ""

    cleaned = _ANY_BRACKET_RE.sub(_repl, text or "")
    return re.sub(r"[ \t]{2,}", " ", cleaned).strip()


def verify_answer(answer: str, *, context: str, question: str, allowed_ids: Iterable[str]) -> Optional[str]:
    """Trả về lý do từ chối, hoặc None nếu câu trả lời hợp lệ."""
    cleaned = clean_non_id_brackets(answer, allowed_ids)
    if not cleaned.strip():
        return "empty_answer"
    allowed = {a.upper() for a in allowed_ids}
    cited = _ID_RE.findall(cleaned)
    unknown = [c for c in cited if c.upper() not in allowed]
    if unknown:
        return f"unknown_record_ids:{','.join(unknown[:3])}"
    body = _ID_RE.sub(" ", cleaned)
    allowed_numbers = numbers_in(context) | numbers_in(question) | {"0", "1"}
    stray = sorted(n for n in numbers_in(body) if n not in allowed_numbers)
    if stray:
        return f"ungrounded_numbers:{','.join(stray[:5])}"
    return None


def verify_small_talk(answer: str) -> Optional[str]:
    """Kiểm tra câu trả lời xã giao: không rỗng, không quá dài, không nêu số/mã phản hồi/out_of_scope."""
    stripped = (answer or "").strip()
    if not stripped:
        return "empty_answer"
    if len(stripped) > 400:
        return "too_long"
    if re.search(r"\d", stripped):
        return "contains_numbers"
    if _ID_RE.search(stripped):
        return "contains_record_id"
    if is_out_of_scope(stripped):
        return "out_of_scope"
    return None


_QUOTE_SPAN_RE = re.compile(r'["“«]([^"”»\n]{12,})["”»]')
_ANALYST_QUOTE_CUE_RE = re.compile(r"(?:nội\s+dung\s*:|noi\s+dung\s*:|nguyên\s+văn|nguyen\s+van)", re.I)


def verify_quotes(answer: str, *, allow_quotes: bool, allowed_texts: Iterable[str]) -> Optional[str]:
    """Chặn câu trích bịa hoặc lộ nội dung trích dẫn ở vai trò bị hạn chế."""
    quotes = [m.group(1).strip() for m in _QUOTE_SPAN_RE.finditer(answer or "")]
    if not allow_quotes:
        if quotes or _ANALYST_QUOTE_CUE_RE.search(answer or ""):
            return "quote_not_allowed_for_role"
        return None
    if not quotes:
        return None
    norm_allowed = [re.sub(r"\s+", " ", (t or "").strip().lower()) for t in allowed_texts if t]
    for q in quotes:
        nq = re.sub(r"\s+", " ", q.lower())
        if not any(nq in txt for txt in norm_allowed):
            return "fabricated_quote"
    return None


_CLAIM_NEG_RE = re.compile(r"\b(?:tieu cuc|khong hai long|chua hai long|phan nan|che|than phien|khieu nai)\b")
_CLAIM_POS_RE = re.compile(r"\b(?:tich cuc|khen)\b|(?<!khong )(?<!chua )\bhai long\b")
_CLAIM_THEME_PATTERNS = (
    ("delivery_communication", re.compile(r"\b(?:giao hang|tien do giao|giao tre|giao cham|trao doi giao hang)\b")),
    ("quotation_clarity", re.compile(r"\bbao gia\b")),
    ("service_coordination", re.compile(r"\b(?:ky thuat vien|dieu phoi dich vu|lich bao tri)\b")),
    ("response_time", re.compile(r"\b(?:thoi gian phan hoi|phan hoi cham)\b")),
    ("reported_product_concern", re.compile(r"\b(?:boc khoi|qua nhiet|mui khet)\b")),
    ("product_documentation", re.compile(r"\b(?:tai lieu huong dan|co cq|ban ve dau noi)\b")),
)


def verify_claims(answer: str, records: Dict[str, Dict[str, Any]]) -> Optional[str]:
    """Kiểm tra nhận định cảm xúc/chủ đề gắn với mã [ID] có khớp dữ liệu của bản ghi đó không."""
    if not answer or not records:
        return None
    for clause in re.split(r"[\n.;!?]+", answer):
        ids_raw = _ID_RE.findall(clause)
        if not ids_raw:
            continue
        ids: List[str] = []
        for cid in ids_raw:
            up = cid.upper()
            if up in records and up not in ids:
                ids.append(up)
        if not ids:
            continue
        plain = re.sub(r"\s+", " ", strip_accents(clause.lower())).strip()
        if len(ids) > 1 and not re.search(r"\bdeu\b", plain):
            continue

        has_neg = bool(_CLAIM_NEG_RE.search(plain))
        has_pos = bool(_CLAIM_POS_RE.search(plain))
        matched_themes = [tid for tid, pat in _CLAIM_THEME_PATTERNS if pat.search(plain)]

        for rid in ids:
            rec = records[rid]
            sents = {str(s).lower() for s in (rec.get("sentiments") or set()) if s}
            themes = {str(t) for t in (rec.get("themes") or set()) if t}
            if has_pos and not has_neg and sents and "positive" not in sents:
                return "claim_mismatch"
            if has_neg and not has_pos and sents and "negative" not in sents:
                return "claim_mismatch"
            for tid in matched_themes:
                if tid not in themes:
                    return "claim_mismatch"
    return None


def is_out_of_scope(answer: str) -> bool:
    """Mô hình nhỏ đôi khi viết sai token (NGOI_PHAM_VI, Ngoài phạm vi...), nên so khớp lỏng."""
    if OUT_OF_SCOPE_TOKEN in (answer or "").upper():
        return True  # token xuất hiện ở bất kỳ đâu, kể cả khi mô hình viết thêm câu giải thích
    plain = re.sub(r"[^A-Z]", "", strip_accents(answer or "").upper())
    return len(plain) <= 40 and ("PHAMVI" in plain or "OUTOFSCOPE" in plain)


def canonicalize_ids(answer: str, allowed_ids: Iterable[str]) -> str:
    """Mô hình đôi khi đổi hoa/thường mã phản hồi (Demo-S01); viết lại đúng mã gốc."""
    canon = {a.upper(): a for a in allowed_ids}
    return _ID_RE.sub(lambda m: f"[{canon.get(m.group(1).upper(), m.group(1))}]", answer or "")


def cited_ids(answer: str) -> List[str]:
    seen: List[str] = []
    for c in _ID_RE.findall(answer or ""):
        if c not in seen:
            seen.append(c)
    return seen
