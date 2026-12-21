"""[RFP: DAT 01 / DAT 02 / ANL 07 / SEC 05] Google Forms CSV adapter -> VoC survey_response schema."""
import csv
from datetime import datetime, timezone
import hashlib
import io
import re
import urllib.error
import urllib.parse
import urllib.request

from .auth import EXTERNAL_CALLS_BLOCKED_REASON, external_calls_allowed

from .schemas import SCHEMAS


TIMESTAMP_KEYS = ("timestamp", "dấu thời gian", "event_time")
CUSTOMER_KEYS = ("mã khách hàng", "customer_key", "customer")
CASE_KEYS = ("mã sự vụ", "mã vụ việc", "case_key", "case")
RATING_KEYS = ("mức độ", "điểm", "rating", "nps", "csat")
TEXT_KEYS = ("ý kiến", "phản hồi", "góp ý", "comment", "text")


def _find_col(fieldnames, candidates):
    lowered = [(f, (f or "").strip().lower()) for f in (fieldnames or [])]
    for cand in candidates:
        for orig, low in lowered:
            if cand in low:
                return orig
    return None


def _parse_gform_time(raw):
    val = (raw or "").strip()
    if not val:
        return ""
    for fmt in (
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%d %H:%M:%S",
        "%m/%d/%Y %H:%M:%S",
        "%d/%m/%Y %H:%M:%S",
        "%Y/%m/%d %H:%M:%S",
    ):
        try:
            dt = datetime.strptime(val, fmt)
            return dt.replace(tzinfo=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        except ValueError:
            continue
    return ""


def is_google_form_csv(csv_text):
    """Return True if CSV looks like a raw Google Forms/Sheets export rather than VoC schema."""
    reader = csv.reader(io.StringIO((csv_text or "").lstrip("\ufeff")))
    try:
        header = next(reader)
    except StopIteration:
        return False
    lowered = [(h or "").strip().lower() for h in header]
    if "record_id" in lowered:
        return False
    return any(any(k in h for k in TIMESTAMP_KEYS) for h in lowered)


def convert_google_form_csv_text(csv_text, rating_scale="0-10", question_id="Q_NPS_01"):
    """Convert raw Google Forms CSV text into valid VoC `survey_response` CSV text."""
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    out_cols = SCHEMAS["survey_response"]
    converted = []

    reader = csv.DictReader(io.StringIO((csv_text or "").lstrip("\ufeff")))
    fields = reader.fieldnames or []
    col_ts = _find_col(fields, TIMESTAMP_KEYS)
    col_cust = _find_col(fields, CUSTOMER_KEYS)
    col_case = _find_col(fields, CASE_KEYS)
    col_rating = _find_col(fields, RATING_KEYS)
    col_text = _find_col(fields, TEXT_KEYS)

    for idx, row in enumerate(reader, start=1):
        ts_raw = (row.get(col_ts) or "").strip() if col_ts else ""
        cust = (row.get(col_cust) or "").strip() if col_cust else ""
        case = (row.get(col_case) or "").strip() if col_case else ""
        rating = (row.get(col_rating) or "").strip() if col_rating else ""
        text = (row.get(col_text) or "").strip() if col_text else ""

        # [RFP: DAT 02] Deterministic stable record_id for idempotent re-imports
        digest = hashlib.sha256(
            f"{idx}|{ts_raw}|{cust}|{case}|{rating}|{text}".encode("utf-8")
        ).hexdigest()[:10].upper()

        converted.append({
            "record_id": f"GF_{digest}",
            "record_version": "v1",
            "source_system": "google_forms",
            "event_time": _parse_gform_time(ts_raw),
            "extraction_time": now_iso,
            "import_time": now_iso,
            "channel": "survey_google_form",
            "author_role": "customer",
            "customer_key": cust,
            "case_key": case,
            "text": text,
            "access_label": "internal",
            "question_id": question_id,
            "rating": rating,
            "rating_scale": rating_scale if rating else "",
        })

    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=out_cols)
    writer.writeheader()
    writer.writerows(converted)
    return buf.getvalue(), len(converted)


def extract_google_sheet_export_url(sheet_url):
    """[RFP: DAT 01 / SEC 07] Validate Google Sheets URL (anti-SSRF) and return CSV export URL."""
    raw = (sheet_url or "").strip()
    if not raw:
        raise ValueError("Vui lòng dán link Google Sheet.")
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme != "https" or parsed.netloc.lower() != "docs.google.com":
        raise ValueError("Chỉ chấp nhận đường link https://docs.google.com/spreadsheets/...")
    if not parsed.path.startswith("/spreadsheets/d/"):
        raise ValueError("Link không đúng định dạng Google Sheet (/spreadsheets/d/...).")

    # Already a published CSV link (/spreadsheets/d/e/.../pub?output=csv)
    if "/pub" in parsed.path:
        qs = urllib.parse.parse_qs(parsed.query)
        qs["output"] = ["csv"]
        return urllib.parse.urlunparse(
            (parsed.scheme, parsed.netloc, parsed.path, "", urllib.parse.urlencode(qs, doseq=True), "")
        )

    m = re.match(r"^/spreadsheets/d/([a-zA-Z0-9_-]+)", parsed.path)
    if not m:
        raise ValueError("Không đọc được mã Sheet ID từ đường link.")
    sheet_id = m.group(1)

    gid = ""
    for part in (parsed.query, parsed.fragment):
        gm = re.search(r"gid=(\d+)", part or "")
        if gm:
            gid = gm.group(1)
            break

    export_url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv"
    if gid:
        export_url += f"&gid={gid}"
    return export_url


def fetch_google_sheet_csv(sheet_url, timeout=15):
    """Download CSV text from a public/link-shared Google Sheet."""
    if not external_calls_allowed():
        raise PermissionError(EXTERNAL_CALLS_BLOCKED_REASON)
    export_url = extract_google_sheet_export_url(sheet_url)
    req = urllib.request.Request(
        export_url,
        headers={"User-Agent": "SongNhat-VoC-Engine/1.0"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8-sig", errors="replace")
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            raise ValueError(
                "Google Sheet chưa mở quyền xem công khai (hãy bật Chia sẻ -> Bất kỳ ai có đường liên kết -> Người xem)."
            ) from exc
        raise ValueError(f"Không tải được Google Sheet (HTTP {exc.code}).") from exc
    except Exception as exc:
        raise ValueError(f"Lỗi kết nối Google Sheet: {exc}") from exc

    head = raw.lstrip()[:200].lower()
    if head.startswith("<!doctype html") or head.startswith("<html"):
        raise ValueError(
            "Google Sheet đang yêu cầu đăng nhập Google. Hãy bật Chia sẻ -> Bất kỳ ai có đường liên kết (Người xem) rồi thử lại."
        )
    return raw, export_url
