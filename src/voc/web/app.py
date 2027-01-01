"""Zero-dependency HTTP server for the interactive VoC Insight Workspace.

Run:
    PYTHONPATH=src python -m voc.web.app --host 127.0.0.1 --port 8000
"""
import argparse
import base64
import csv
import gzip
import hashlib
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import logging
import math
import os
from pathlib import Path
import re
import socket
import sqlite3
import threading
from urllib.parse import parse_qs, unquote, urlparse

from ..ai_client import analyze_with_ai_fallback, local_model_problem
from ..auth import LoginRateLimiter, demo_accounts_enabled, normalize_role, validate_production_security
from ..compliance import DEFAULT_RFP_HTML_PATH, DEFAULT_RFP_MD_PATH
from ..google_forms import convert_google_form_csv_text, fetch_google_sheet_csv, is_google_form_csv
from ..store import LabelConflictError, VocStore
from .routes import ADMIN_ONLY, EXACT_ROUTES, PREFIX_ROUTES, PUBLIC_ROUTE, REVIEWER_OR_ADMIN

STATIC_DIR = Path(__file__).resolve().parent / "static"
REACT_DIST_DIR = Path(__file__).resolve().parents[3] / "frontend" / "dist"
SESSION_COOKIE_NAME = "voc_session"
PAGE_ROUTES = {
    "/": "portal.html",
    "/portal": "portal.html",
    "/portal.html": "portal.html",
    "/employee": "index.html",
    "/employee/": "index.html",
    "/employee/intake": "index.html",
    "/employee/index.html": "index.html",
    "/employee/classification": "classification.html",
    "/employee/classification.html": "classification.html",
    "/employee/measurement": "measurement.html",
    "/employee/measurement.html": "measurement.html",
    "/employee/reports": "reports.html",
    "/employee/reports.html": "reports.html",
    "/employee/review": "review.html",
    "/employee/review.html": "review.html",
    "/employee/lexicon": "lexicon.html",
    "/employee/lexicon.html": "lexicon.html",
    "/employee/compliance": "compliance.html",
    "/employee/compliance.html": "compliance.html",
    "/customer": "customer.html",
    "/customer/": "customer.html",
    "/customer.html": "customer.html",
}
LEGACY_REDIRECTS = {
    "/index.html": "/employee",
    "/classification": "/employee/classification",
    "/classification.html": "/employee/classification",
    "/measurement": "/employee/measurement",
    "/measurement.html": "/employee/measurement",
    "/reports": "/employee/reports",
    "/reports.html": "/employee/reports",
    "/review": "/employee/review",
    "/review.html": "/employee/review",
}
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".svg": "image/svg+xml",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".mp4": "video/mp4",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
}
_GZIP_TEXT_EXTS = {".js", ".css", ".html", ".svg", ".json", ".map", ".txt"}
_GZIP_CACHE: dict[tuple[str, int, int], bytes] = {}
_BYTE_RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")

MIN_GZIP_JSON_BYTES = 1024
_INLINE_SCRIPT_RE = re.compile(rb"<script(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script>", re.DOTALL | re.IGNORECASE)
_CSP_CACHE: dict[tuple[str, int, int], str] = {}


def _content_security_policy(html=b""):
    """Everything comes from this server. The page's own inline scripts are allowed by their hash."""
    hashes = "".join(
        f" 'sha256-{base64.b64encode(hashlib.sha256(code).digest()).decode()}'"
        for code in _INLINE_SCRIPT_RE.findall(html.replace(b"\r\n", b"\n"))
        if code
    )
    return (
        f"default-src 'self'; script-src 'self'{hashes}; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; "
        "base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    )


DEFAULT_CSP = _content_security_policy()
MAX_CSV_BUNDLE_FILES = 20
# A client that stops sending its request for this long is disconnected. Slow handlers are not affected.
CONNECTION_TIMEOUT_SECONDS = 15
# Sending one whole answer may take longer, for example a large file over a slow line.
SEND_TIMEOUT_SECONDS = 120
MAX_CONNECTIONS = 500
# Request fields that handlers read as text. Anything else in them is the caller's mistake, not a server error.
TEXT_FIELDS = (
    "username", "password", "reason", "notes", "title", "decision", "status", "next_status", "review_status",
    "review_note", "theme_name", "owner", "due_date", "review_date", "evidence_ref", "text", "question", "csv_text",
    "schema", "schema_name", "filename", "source_name", "rating_scale", "record_id", "customer_key", "case_key",
    "event_time", "channel", "outcome_note", "implementation_evidence", "decision_reason", "group_type", "batch_id",
    "sentiment_hint", "adjudication_status", "preset", "sheet_url", "label_version",
)
INTAKE_MANAGER_ROLES = set(REVIEWER_OR_ADMIN)


def _core_strict_enabled():
    return os.environ.get("VOC_CORE_STRICT", "false").strip().lower() in {"1", "true", "yes", "on"}


def _public_intake_enabled():
    return os.environ.get("VOC_PUBLIC_INTAKE_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}


def _google_sheet_sync_enabled():
    """Google Sheet sync downloads from docs.google.com, so it stays off unless explicitly enabled."""
    return os.environ.get("VOC_GOOGLE_SHEET_SYNC_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}


class PayloadTooLargeError(Exception):
    pass


def _max_body_limits():
    raw = os.environ.get("VOC_MAX_BODY_MB", "10").strip()
    try:
        mb = float(raw) if raw else 10.0
    except ValueError:
        mb = 10.0
    if mb <= 0 or math.isnan(mb) or math.isinf(mb):
        mb = 10.0
    return mb, int(mb * 1024 * 1024)


def _session_cookie_header(token: str, *, clear: bool = False) -> str:
    env = os.environ.get("VOC_ENV", "development").strip().lower()
    parts = [f"{SESSION_COOKIE_NAME}={'' if clear else token}", "HttpOnly", "SameSite=Lax", "Path=/"]
    if env == "production":
        parts.append("Secure")
    if clear:
        parts.append("Max-Age=0")
    return "; ".join(parts)


def _detect_csv_schema(csv_text, filename=""):
    """Pick the schema whose required columns all appear in the CSV header."""
    from ..schemas import SCHEMAS

    cleaned = (csv_text or "").lstrip("\ufeff")
    if is_google_form_csv(cleaned):
        return "google_form_survey"
    headers = {h.strip() for h in next(csv.reader(io.StringIO(cleaned)), []) if h and h.strip()}
    for name, cols in sorted(SCHEMAS.items(), key=lambda kv: -len(kv[1])):
        if all(c in headers for c in cols):
            return name
    raise ValueError(f"Không nhận diện được loại dữ liệu từ tiêu đề cột CSV ({filename or 'upload.csv'}).")


def _normalize_csv_delimiter(csv_text):
    """Rewrite ';' or tab separated files with commas: Excel on a Vietnamese Windows saves CSV with ';'."""
    cleaned = (csv_text or "").lstrip("\ufeff") if isinstance(csv_text, str) else ""
    first_line = cleaned.split("\n", 1)[0]
    width = {sep: len(next(csv.reader([first_line], delimiter=sep), [])) for sep in (",", ";", "\t")}
    best = max((";", "\t"), key=width.get)
    if width[best] <= width[","]:
        return csv_text
    out = io.StringIO()
    csv.writer(out, lineterminator="\n").writerows(csv.reader(io.StringIO(cleaned, newline=""), delimiter=best))
    return out.getvalue()


def _prepare_csv_payload(csv_text, schema_name, filename="", rating_scale="0-10"):
    """Resolve 'auto' schema and convert raw Google Forms exports to survey_response CSV."""
    csv_text = _normalize_csv_delimiter(csv_text)
    schema_name = (schema_name or "").strip()
    if schema_name in ("", "auto"):
        schema_name = _detect_csv_schema(csv_text, filename)
    if schema_name == "google_form_survey" or (schema_name == "survey_response" and is_google_form_csv(csv_text)):
        if rating_scale not in {"0-10", "1-5"}:
            rating_scale = "0-10"
        csv_text, _ = convert_google_form_csv_text(csv_text, rating_scale=rating_scale)
        schema_name = "survey_response"
    return csv_text, schema_name


def _extract_webhook_payload(body):
    """Accept either flat JSON or Formbricks-like nested {data: {data: {...}}} payloads."""
    if not isinstance(body, dict):
        raise ValueError("Payload phải là JSON object.")

    if "text" in body or "rating" in body:
        return {
            "schema": body.get("schema") or "survey_response",
            "record_id": body.get("record_id") or "",
            "customer_key": body.get("customer_key") or "",
            "case_key": body.get("case_key") or "",
            "author_role": "customer",
            "access_label": "internal",
            "channel": body.get("channel") or "webhook",
            "text": body.get("text") or "",
            "rating": body.get("rating"),
            "event_time": body.get("event_time") or "",
        }

    nested = body.get("data")
    if isinstance(nested, dict):
        answers = nested.get("data") if isinstance(nested.get("data"), dict) else nested
        text_parts = []
        rating = ""
        for val in answers.values():
            if isinstance(val, (int, float)) and 0 <= val <= 10 and rating == "":
                rating = str(int(val))
            elif isinstance(val, str) and val.strip():
                text_parts.append(val.strip())
        return {
            "schema": "survey_response",
            "record_id": str(nested.get("id") or ""),
            "customer_key": str(nested.get("personId") or ""),
            "case_key": "",
            "author_role": "customer",
            "access_label": "internal",
            "channel": "formbricks_webhook",
            "text": " ".join(text_parts),
            "rating": rating,
            "event_time": str(nested.get("createdAt") or ""),
        }

    raise ValueError("Không nhận diện được định dạng payload webhook.")


def make_handler(store, login_limiter=None):
    limiter = login_limiter or LoginRateLimiter()

    class VocRequestHandler(BaseHTTPRequestHandler):
        login_limiter = limiter
        timeout = CONNECTION_TIMEOUT_SECONDS

        def __init__(self, *args, **kwargs):
            self.store = store
            super().__init__(*args, **kwargs)

        def log_message(self, format, *args):
            return

        def send_response(self, *args, **kwargs):
            self.connection.settimeout(SEND_TIMEOUT_SECONDS)
            super().send_response(*args, **kwargs)

        def end_headers(self):
            self.send_header("Content-Security-Policy", getattr(self, "_csp", DEFAULT_CSP))
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "same-origin")
            super().end_headers()

        def _client_ip(self):
            addr = getattr(self, "client_address", None)
            if isinstance(addr, (tuple, list)) and addr:
                return str(addr[0] or "unknown")
            return "unknown"

        def _send_rate_limited(self, retry_after):
            self._send_json(
                HTTPStatus.TOO_MANY_REQUESTS,
                {
                    "error": f"Đăng nhập sai quá nhiều lần. Tài khoản tạm khóa trong {retry_after} giây.",
                    "retry_after_seconds": int(retry_after),
                },
                extra_headers=[("Retry-After", str(int(retry_after)))],
            )

        def _send_json(self, status, payload, extra_headers=None):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            packed = len(raw) >= MIN_GZIP_JSON_BYTES and "gzip" in (self.headers.get("Accept-Encoding") or "").lower()
            if packed:
                raw = gzip.compress(raw, 3)
            self.send_response(status)
            if packed:
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Vary", "Accept-Encoding")
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            if extra_headers:
                for k, v in extra_headers:
                    self.send_header(k, v)
            self.end_headers()
            if not getattr(self, "_head_only", False):
                self.wfile.write(raw)

        def _send_file(self, path, ctype=""):
            if not path.exists() or not path.is_file():
                self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Không tìm thấy tệp: {path.name}"})
                return
            ext = path.suffix.lower()
            ctype = ctype or CONTENT_TYPES.get(ext, "application/octet-stream")
            stat = path.stat()
            req_path = urlparse(self.path).path
            is_hashed_asset = req_path.startswith("/assets/") or "/assets/" in path.as_posix()
            cache_control = "public, max-age=31536000, immutable" if is_hashed_asset else "no-cache"

            if ext == ".html":
                csp_key = (str(path), stat.st_mtime_ns, stat.st_size)
                if csp_key not in _CSP_CACHE:
                    _CSP_CACHE[csp_key] = _content_security_policy(path.read_bytes())
                self._csp = _CSP_CACHE[csp_key]

            if ext == ".mp4":
                self._send_video(path, stat.st_size, ctype)
                return

            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype)
            self.send_header("Cache-Control", cache_control)

            accept_enc = (self.headers.get("Accept-Encoding") or "").lower()
            if ext in _GZIP_TEXT_EXTS and "gzip" in accept_enc:
                self.send_header("Vary", "Accept-Encoding")
                gz_path = path.with_name(path.name + ".gz")
                if gz_path.is_file():
                    payload = gz_path.read_bytes()
                else:
                    cache_key = (str(path), stat.st_mtime_ns, stat.st_size)
                    payload = _GZIP_CACHE.get(cache_key)
                    if payload is None:
                        payload = gzip.compress(path.read_bytes(), 6)
                        _GZIP_CACHE[cache_key] = payload
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                if not getattr(self, "_head_only", False):
                    self.wfile.write(payload)
                return

            raw = path.read_bytes()
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            if not getattr(self, "_head_only", False):
                self.wfile.write(raw)

        def _send_video(self, path, size, ctype):
            """Players ask for parts of a video: without them they cannot skip ahead, and Safari does not play at all."""
            start, end, status = 0, size - 1, HTTPStatus.OK
            wanted = _BYTE_RANGE_RE.fullmatch((self.headers.get("Range") or "").strip())
            if wanted and any(wanted.groups()):
                first, last = wanted.groups()
                if first:
                    start, end = int(first), min(int(last), size - 1) if last else size - 1
                else:
                    start = max(0, size - int(last))
                status = HTTPStatus.PARTIAL_CONTENT
                if start > end:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Cache-Control", "public, max-age=3600")
            self.send_header("Accept-Ranges", "bytes")
            if status == HTTPStatus.PARTIAL_CONTENT:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(end - start + 1))
            self.end_headers()
            if getattr(self, "_head_only", False):
                return
            with path.open("rb") as video:
                video.seek(start)
                left = end - start + 1
                while left > 0 and (part := video.read(min(left, 256 * 1024))):
                    self.wfile.write(part)
                    left -= len(part)

        def _send_bytes(self, raw, ctype, filename=None):
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(raw)))
            if filename:
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if not getattr(self, "_head_only", False):
                self.wfile.write(raw)

        def _read_json(self):
            raw_len = (self.headers.get("Content-Length") or "").strip()
            if not raw_len:
                length = 0
            else:
                try:
                    length = int(raw_len)
                except ValueError as exc:
                    raise ValueError("Header Content-Length không hợp lệ.") from exc
                if length < 0:
                    raise ValueError("Header Content-Length không hợp lệ.")

            max_mb, max_bytes = _max_body_limits()
            if length > max_bytes:
                raise PayloadTooLargeError(f"Dung lượng yêu cầu vượt quá giới hạn {max_mb:g}MB.")
            if length == 0:
                return {}

            raw = self.rfile.read(length)
            try:
                data = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                raise ValueError("Dữ liệu JSON không hợp lệ.") from exc
            if not isinstance(data, dict):
                raise ValueError("Nội dung yêu cầu phải là JSON object.")
            for field in TEXT_FIELDS:
                if data.get(field) is not None and not isinstance(data[field], str):
                    raise ValueError(f"Trường '{field}' phải là chữ.")
            return data

        def _extract_token(self):
            auth_header = (self.headers.get("Authorization") or "").strip()
            if auth_header.lower().startswith("bearer "):
                tok = auth_header[7:].strip()
                if tok:
                    return tok
            cookie_header = self.headers.get("Cookie") or ""
            if cookie_header:
                jar = SimpleCookie()
                try:
                    jar.load(cookie_header)
                    if SESSION_COOKIE_NAME in jar:
                        return jar[SESSION_COOKIE_NAME].value
                except Exception:
                    return None
            return None

        def _current_session(self):
            token = self._extract_token()
            if not token:
                return None
            return self.store.resolve_session(token)

        def _require_session(self):
            sess = self._current_session()
            if not sess:
                self._send_json(
                    HTTPStatus.UNAUTHORIZED,
                    {
                        "error": "Yêu cầu đăng nhập hợp lệ hoặc phiên đã bị thu hồi (SEC 01/02).",
                        "auth_required": True,
                    },
                )
                return None
            return sess

        def _require_role(self, role, allowed, message):
            if normalize_role(role) not in allowed:
                self._send_json(HTTPStatus.FORBIDDEN, {"error": message})
                return False
            return True

        def _send_redirect(self, location):
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", location)
            self.send_header("Content-Length", "0")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()

        def _serve_static_get(self, path):
            if "\0" in unquote(path):
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Không tìm thấy tệp."})
                return True
            if path in LEGACY_REDIRECTS:
                self._send_redirect(LEGACY_REDIRECTS[path])
                return True
            if path in ("/", "/portal", "/portal.html") and (REACT_DIST_DIR / "index.html").exists():
                self._send_file(REACT_DIST_DIR / "index.html")
                return True
            if (
                path.startswith("/assets/")
                or path.startswith("/songnhat/")
                or path in ("/songnhat-logo.svg", "/og-image.png")
            ) and REACT_DIST_DIR.exists():
                rel = unquote(path).lstrip("/")
                candidate = (REACT_DIST_DIR / rel).resolve()
                if REACT_DIST_DIR.resolve() in candidate.parents and candidate.is_file():
                    self._send_file(candidate)
                    return True
            if path in ("/customer", "/customer/", "/customer.html") and _core_strict_enabled():
                self._send_json(HTTPStatus.FORBIDDEN, {"error": "OPT: Cổng khách hàng trực tiếp nằm ngoài phạm vi Core RFP."})
                return True
            if path in PAGE_ROUTES:
                self._send_file(STATIC_DIR / PAGE_ROUTES[path])
                return True
            if path == "/rfp":
                # An internal document: only for people who are logged in.
                if not self._require_session():
                    return True
                if DEFAULT_RFP_HTML_PATH.exists():
                    self._send_file(DEFAULT_RFP_HTML_PATH)
                elif DEFAULT_RFP_MD_PATH.exists():
                    self._send_file(DEFAULT_RFP_MD_PATH, "text/plain; charset=utf-8")
                else:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Không tìm thấy tệp RFP trên máy chủ."})
                return True
            if path.startswith("/static/"):
                rel = path[len("/static/") :]
                candidate = (STATIC_DIR / rel).resolve()
                if STATIC_DIR.resolve() not in candidate.parents:
                    self._send_json(HTTPStatus.FORBIDDEN, {"error": "Đường dẫn không hợp lệ."})
                    return True
                self._send_file(candidate)
                return True
            return False

        def _dispatch(self, method, path, query):
            spec = EXACT_ROUTES.get((method, path))
            matched_args = ()
            if spec is None:
                for pr in PREFIX_ROUTES:
                    if pr.method == method:
                        m = pr.matcher(path)
                        if m is not None:
                            spec = pr
                            matched_args = m
                            break

            if spec is None:
                if method == "POST":
                    sess = self._require_session()
                    if not sess:
                        return
                else:
                    sess = self._require_session()
                    if not sess:
                        return
                self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Không tìm thấy đường dẫn: {path}"})
                return

            user = None
            if spec.roles is not PUBLIC_ROUTE:
                user = self._require_session()
                if not user:
                    return
                if not self._require_role(user["role"], spec.roles, spec.forbidden_msg):
                    return

            if method == "POST":
                payload = self._read_json() if spec.read_body else {}
                spec.handler(self, payload, user, *matched_args)
            else:
                spec.handler(self, query, user, *matched_args)

        def _send_unexpected(self, method, path, exc):
            if isinstance(exc, (TimeoutError, ConnectionError)):
                self.close_connection = True  # the client is gone or stuck: nobody is left to answer
                return
            if isinstance(exc, OverflowError):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Giá trị số quá lớn."})
                return
            if isinstance(exc, csv.Error):
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"error": "Không đọc được tệp CSV: có ô quá dài hoặc thiếu dấu ngoặc kép đóng."},
                )
                return
            if isinstance(exc, sqlite3.OperationalError) and "locked" in str(exc):
                self._send_json(
                    HTTPStatus.SERVICE_UNAVAILABLE,
                    {"error": "Hệ thống đang bận ghi dữ liệu. Vui lòng thử lại sau vài giây."},
                    extra_headers=[("Retry-After", "3")],
                )
                return
            logging.error("%s %s failed", method, path, exc_info=exc)
            self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "Lỗi máy chủ nội bộ."})

        def do_HEAD(self):
            self._head_only = True
            try:
                self.do_GET()
            finally:
                self._head_only = False

        def do_GET(self):
            parsed = urlparse(self.path)
            path = parsed.path
            query = parse_qs(parsed.query)
            try:
                if self._serve_static_get(path):
                    return
                self._dispatch("GET", path, query)
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            except Exception as exc:
                self._send_unexpected("GET", path, exc)

        def do_PATCH(self):
            self.do_POST()

        def do_POST(self):
            parsed = urlparse(self.path)
            path = parsed.path
            try:
                self._dispatch("POST", path, {})
            except PayloadTooLargeError as exc:
                self._send_json(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, {"error": str(exc)})
            except LabelConflictError as exc:
                self._send_json(HTTPStatus.CONFLICT, {"error": str(exc)})
            except PermissionError as exc:
                self._send_json(HTTPStatus.FORBIDDEN, {"error": str(exc)})
            except KeyError as exc:
                # str(KeyError) wraps the message in quotes.
                self._send_json(HTTPStatus.NOT_FOUND, {"error": str(exc.args[0]) if exc.args else "Không tìm thấy."})
            except (ValueError, json.JSONDecodeError) as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            except RecursionError:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Dữ liệu JSON không hợp lệ."})
            except Exception as exc:
                self._send_unexpected("POST", path, exc)

    return VocRequestHandler


class _ExclusiveThreadingHTTPServer(ThreadingHTTPServer):
    # The default backlog of 5 refuses connections when a few people open the app at the same moment.
    request_queue_size = 128
    allow_reuse_address = not hasattr(socket, "SO_EXCLUSIVEADDRUSE")

    def __init__(self, *args, **kwargs):
        self._slots = threading.BoundedSemaphore(MAX_CONNECTIONS)
        super().__init__(*args, **kwargs)

    def process_request(self, request, client_address):
        if not self._slots.acquire(blocking=False):
            try:
                request.sendall(b"HTTP/1.0 503 Service Unavailable\r\nRetry-After: 5\r\nContent-Length: 0\r\n\r\n")
            except OSError:
                pass
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self._slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._slots.release()

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def _is_exposed(host):
    """True when other machines can reach the server and nobody accepted that risk for a demo."""
    if host in {"localhost", "::1"} or str(host).startswith("127."):
        return False
    return os.environ.get("VOC_ALLOW_PUBLIC_DEMO", "").strip().lower() not in {"1", "true", "yes", "on"}


def create_server(host="127.0.0.1", port=8000, store=None):
    validate_production_security()
    exposed = _is_exposed(host)
    if exposed and demo_accounts_enabled():
        raise RuntimeError(
            f"Từ chối khởi động: máy chủ mở ra ngoài máy này ({host}) trong khi tài khoản demo còn bật, ai vào được cũng "
            "có quyền quản trị. Đặt VOC_ENV=production kèm mật khẩu thật, hoặc chạy với --host 127.0.0.1. Nếu chỉ demo "
            "trong mạng nội bộ và chấp nhận rủi ro, đặt VOC_ALLOW_PUBLIC_DEMO=true."
        )
    active_store = store or VocStore()
    if exposed:
        weak = active_store.accounts_with_default_password()
        if weak:
            raise RuntimeError(
                f"Từ chối khởi động: tài khoản {', '.join(weak)} còn dùng mật khẩu demo mặc định trong khi máy chủ mở ra "
                "ngoài máy này. Đổi bằng: python -m voc.cli create-user --username <tên> --reset-password"
            )
    handler = make_handler(active_store)
    return _ExclusiveThreadingHTTPServer((host, port), handler)


def main(argv=None):
    default_host = "0.0.0.0" if "PORT" in os.environ else "127.0.0.1"
    default_port = int(os.environ.get("PORT", "8000"))
    parser = argparse.ArgumentParser(description="VoC Insight Workspace Web Server")
    parser.add_argument("--host", default=default_host)
    parser.add_argument("--port", type=int, default=default_port)
    args = parser.parse_args(argv)

    server = create_server(host=args.host, port=args.port)
    base_url = f"http://{args.host}:{args.port}"
    print(f"VoC Insight Workspace running at {base_url}")
    problem = local_model_problem()
    if problem:
        print(f"CẢNH BÁO: mô hình AI cục bộ không chạy ({problem}); hệ thống chỉ dùng luật từ khóa.")
    print(f"  Portal:   {base_url}/")
    print(f"  Employee: {base_url}/employee")
    print(f"  Customer: {base_url}/customer")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
