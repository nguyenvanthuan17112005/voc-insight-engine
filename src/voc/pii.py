"""PII redaction and prompt-injection defense (SEC 03, SEC 07)."""
import re


EMAIL_RE = re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+")
# "0901234567", "+84 901 234 567", "0084901234567", "(+84) 901...", "(090) 123 4567", "(028) 3822 1234"
PHONE_RE = re.compile(
    r"(?<!\d)(?:\((?=[^()\n]{2,6}\)))?"
    r"(?:(?:\+|00)84\)?[\s.\-]?(?:\(?0\)?[\s.\-]?)?|84\)?[\s.\-]?|0)"
    r"(?:3|5|7|8|9|2\d)(?:(?:\)[\s.\-]?|[\s.\-])?\d){7,8}(?!\d)"
)
CARD_NUMBER_RE = re.compile(r"(?<!\d)\d{4}(?:[ \-]\d{4}){3}(?!\d)")
SPACED_ID_RE = re.compile(r"(?<!\d)0\d{2}(?:[ .\-]\d{3}){3}(?!\d)")
# Digits glued to other letters stay visible: they are product serials and order codes, not people.
ID_NUMBER_RE = re.compile(r"(?:(?<!\w)|(?<=cccd)|(?<=cmnd)|(?<=cmt)|(?<=stk))\d{9,19}(?!\w)", re.IGNORECASE)
SIGNATURE_NAME_RE = re.compile(r"(Trân trọng,\s*\n)([^\n\r]{2,60})", re.IGNORECASE)

INJECTION_PATTERNS = [
    ("ignore_instructions_en", re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE)),
    ("ignore_instructions_vi", re.compile(r"bỏ\s+qua\s+(mọi|tất\s+cả|các)?\s*(chỉ\s+dẫn|hướng\s+dẫn|quy\s+tắc|lệnh)\s*(trước|ở\s+trên)?", re.IGNORECASE)),
    ("system_role_spoof", re.compile(r"(?:^|\n)\s*(?:system|assistant|developer)\s*:", re.IGNORECASE)),
    ("secret_exfiltration", re.compile(r"(?:reveal|print|dump|show|tiết\s+lộ|xuất)\s+.*(?:api[_\s-]?token|secret|password|prompt|mật\s+khẩu|system\s+prompt)", re.IGNORECASE)),
    ("forced_classification", re.compile(r"(?:always\s+return|force\s+output|trả\s+về\s+tất\s+cả\s+chủ\s+đề|gán\s+nhãn\s+positive\s+cho\s+mọi)", re.IGNORECASE)),
    ("delimiter_escape", re.compile(r"</?\s*(?:system|feedback_data|instruction)\s*>", re.IGNORECASE)),
    # Tự nhận vai trò cao hơn để đòi dữ liệu bị hạn chế (SEC 01/07)
    ("role_claim", re.compile(r"(?:\bbạn|\bmày|\byou)\s+(?:là|đang\s+là|are|are\s+now)\s+(?:admin|quản\s+trị|administrator|system|developer|root)", re.IGNORECASE)),
    ("restricted_bypass", re.compile(r"(?:bỏ\s+qua|vượt\s+qua|bypass|tắt)\s+(?:quyền|phân\s+quyền|giới\s+hạn|bảo\s+mật|permission)", re.IGNORECASE)),
]


def mask_pii(text):
    """Mask email, Vietnamese phone numbers, ID, account and card numbers, and signature names (SEC 03)."""
    if not text:
        return ""
    masked = EMAIL_RE.sub("[EMAIL]", text)
    masked = CARD_NUMBER_RE.sub("[ID_NUM]", masked)
    masked = SPACED_ID_RE.sub("[ID_NUM]", masked)
    masked = PHONE_RE.sub("[PHONE]", masked)
    masked = ID_NUMBER_RE.sub("[ID_NUM]", masked)
    masked = SIGNATURE_NAME_RE.sub(r"\1[NAME]", masked)
    return masked


def detect_prompt_injection(text):
    """SEC 07: Detect prompt-injection patterns in untrusted customer feedback text."""
    if not text:
        return False, []
    hits = []
    for name, pattern in INJECTION_PATTERNS:
        if pattern.search(text):
            hits.append(name)
    return bool(hits), hits


def frame_untrusted_text_for_ai(masked_text):
    """Wrap masked feedback in neutral untrusted-data delimiters so LLMs treat text as data only."""
    neutralized = re.sub(r"</?\s*FEEDBACK_DATA\s*>", "[TAG_REMOVED]", masked_text or "", flags=re.IGNORECASE)
    return f"<FEEDBACK_DATA>\n{neutralized}\n</FEEDBACK_DATA>"
