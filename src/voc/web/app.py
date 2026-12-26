# Nâng cấp bởi: Minh_Trung
"""Zero-dependency HTTP server for the interactive VoC Insight Workspace.

Run:
    PYTHONPATH=src python -m voc.web.app --host 127.0.0.1 --port 8000
"""
import argparse
import csv
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import socket
import uuid
from urllib.parse import parse_qs, urlparse

from ..ai_client import (
    analyze_with_ai_fallback,
    check_colab_health,
    load_ai_config,
    public_ai_config,
    save_ai_config,
)
from ..auth import default_demo_credentials, demo_accounts_enabled
from ..compliance import (
    DEFAULT_RFP_HTML_PATH,
    DEFAULT_RFP_MD_PATH,
    get_compliance_report,
    set_compliance_signoff,
    update_compliance_item,
)
from ..google_forms import (
    convert_google_form_csv_text,
    fetch_google_sheet_csv,
    is_google_form_csv,
)
from ..operations import apply_retention, create_backup, export_portable_exit
from ..rules import (
    MAX_TAXONOMY_THEMES,
    MIN_MANDATORY_THEMES_G1,
    load_keyword_library,
    load_label_review_backlog,
    load_priority_rules,
    load_taxonomy,
    resolve_backlog_label,
    save_keyword_library,
    save_priority_rules,
    save_taxonomy,
)
from ..schemas import SCHEMAS
from ..simulator import (
    SIM_RECORD_PREFIX,
    SIM_SOURCE_TAG,
    generate_full_bank_bundle,
    generate_simulation_bundle,
    list_presets,
)
from ..store import VocStore


STATIC_DIR = Path(__file__).resolve().parent / "static"
SESSION_COOKIE_NAME = "voc_session"
PAGE_ROUTES = {
    "/": "portal.html",
    "/portal": "portal.html",
    "/portal.html": "portal.html",
    "/employee": "intake.html",
    "/employee/": "intake.html",
    "/employee/intake": "intake.html",
    "/employee/intake.html": "intake.html",
    "/employee/index.html": "intake.html",
    "/employee/sim": "simulation.html",
    "/employee/simulation": "simulation.html",
    "/employee/simulation.html": "simulation.html",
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
    ".md": "text/markdown; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}


def _extract_webhook_payload(body):
    """Accept either flat JSON or Formbricks-like nested {data: {data: {...}}} payloads."""
    if not isinstance(body, dict):
        raise ValueError("Payload phải là JSON object.")

    if "text" in body or "rating" in body:
        rating_val = body.get("rating")
        has_rating = rating_val is not None and str(rating_val).strip() != ""
        return {
            "schema": body.get("schema") or "survey_response",
            "record_id": body.get("record_id") or "",
            "source_system": body.get("source_system") or "webhook",
            "customer_key": body.get("customer_key") or "",
            "case_key": body.get("case_key") or "",
            "author_role": "customer",
            "access_label": "internal",
            "channel": body.get("channel") or "webhook",
            "text": body.get("text") or "",
            "rating": rating_val,
            "rating_scale": body.get("rating_scale") or ("0-10" if has_rating else ""),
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


def make_handler(store):
    class VocRequestHandler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            return

        def _send_json(self, status, payload, extra_headers=None):
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            if extra_headers:
                for k, v in extra_headers:
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(raw)

        def _send_file(self, path):
            if not path.exists() or not path.is_file():
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Không tìm thấy tệp."})
                return
            raw = path.read_bytes()
            ctype = CONTENT_TYPES.get(path.suffix.lower(), "application/octet-stream")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def _read_json(self):
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length <= 0:
                return {}
            if length > 30 * 1024 * 1024:
                raise ValueError("Payload quá lớn (>30MB).")
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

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
            return store.resolve_session(token)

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

        def _send_redirect(self, location):
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", location)
            self.send_header("Content-Length", "0")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()

        def do_GET(self):
            parsed = urlparse(self.path)
            path = parsed.path
            query = parse_qs(parsed.query)

            if path in LEGACY_REDIRECTS:
                self._send_redirect(LEGACY_REDIRECTS[path])
                return

            if path in PAGE_ROUTES:
                self._send_file(STATIC_DIR / PAGE_ROUTES[path])
                return

            if path == "/rfp":
                if DEFAULT_RFP_HTML_PATH.exists():
                    self._send_file(DEFAULT_RFP_HTML_PATH)
                elif DEFAULT_RFP_MD_PATH.exists():
                    self._send_file(DEFAULT_RFP_MD_PATH)
                else:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Không tìm thấy tệp RFP trên máy chủ."})
                return

            if path.startswith("/static/"):
                rel = path[len("/static/"):]
                candidate = (STATIC_DIR / rel).resolve()
                if STATIC_DIR.resolve() not in candidate.parents:
                    self._send_json(HTTPStatus.FORBIDDEN, {"error": "Đường dẫn không hợp lệ."})
                    return
                self._send_file(candidate)
                return

            try:
                # Public auth metadata endpoints
                if path == "/api/auth/demo-accounts":
                    if demo_accounts_enabled():
                        accounts = [
                            {
                                "username": a["username"],
                                "display_name": a["display_name"],
                                "role": a["role"],
                                "demo_password": a["password"],
                            }
                            for a in default_demo_credentials()
                        ]
                        self._send_json(HTTPStatus.OK, {"enabled": True, "accounts": accounts})
                    else:
                        self._send_json(HTTPStatus.OK, {"enabled": False, "accounts": []})
                    return

                if path == "/api/auth/me":
                    sess = self._require_session()
                    if not sess:
                        return
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "username": sess["username"],
                            "display_name": sess["display_name"],
                            "role": sess["role"],
                            "expires_at": sess["expires_at"],
                        },
                    )
                    return

                # All employee workspace APIs require verified session (SEC 01 / SEC 02)
                sess = self._require_session()
                if not sess:
                    return
                role = sess["role"]

                if path == "/api/auth/users":
                    if role != "admin":
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Admin được xem danh sách tài khoản/phiên."})
                        return
                    self._send_json(HTTPStatus.OK, {"users": store.list_users()})
                    return

                if path == "/api/audit":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được xem nhật ký kiểm toán."})
                        return
                    limit = int((query.get("limit") or ["100"])[0])
                    self._send_json(HTTPStatus.OK, {"logs": store.list_audit_logs(limit=limit)})
                    return

                if path == "/api/invalidations":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được xem lịch sử vô hiệu hóa."})
                        return
                    limit = int((query.get("limit") or ["100"])[0])
                    self._send_json(HTTPStatus.OK, {"events": store.list_invalidations(limit=limit)})
                    return

                if path == "/api/summary":
                    view_mode = (query.get("mode") or ["shared"])[0]
                    self._send_json(HTTPStatus.OK, store.get_summary(role=role, view_mode=view_mode))
                    return

                if path == "/api/items":
                    status = (query.get("status") or [None])[0]
                    theme = (query.get("theme") or [None])[0]
                    review_status = (query.get("review_status") or [None])[0]
                    schema_name = (query.get("schema") or [None])[0]
                    search = (query.get("search") or [None])[0]
                    priority_only = (query.get("priority_only") or ["false"])[0].lower() == "true"
                    abstention_only = (query.get("abstention_only") or ["false"])[0].lower() == "true"
                    adjudication_status = (query.get("adjudication_status") or [None])[0]
                    limit_raw = (query.get("limit") or [None])[0]
                    offset_raw = (query.get("offset") or ["0"])[0]
                    limit = int(limit_raw) if limit_raw and limit_raw.isdigit() else None
                    offset = int(offset_raw) if offset_raw and offset_raw.isdigit() else 0
                    items = store.list_items(
                        status=status,
                        theme=theme,
                        priority_only=priority_only,
                        review_status=review_status,
                        search=search,
                        schema_name=schema_name,
                        role=role,
                        abstention_only=abstention_only,
                        adjudication_status=adjudication_status,
                        limit=limit,
                        offset=offset,
                    )
                    self._send_json(HTTPStatus.OK, {"items": items, "count": len(items), "role": role})
                    return

                if path == "/api/evaluation":
                    self._send_json(HTTPStatus.OK, store.get_theme_evaluation(role=role))
                    return

                # [RFP: AT 01 / AT 02] Chạy bộ holdout 600 mẫu độc lập cho AT 01 (Theme F1) & AT 02 (Aspect Sentiment F1)
                if path == "/api/evaluation/at01-at02":
                    from ..evaluation import run_default_at01_at02_suite
                    self._send_json(HTTPStatus.OK, run_default_at01_at02_suite(config_dir=store.config_dir, n_bootstrap=100))
                    return

                if path == "/api/evaluation/at03":
                    from ..evaluation import run_default_at03_suite
                    self._send_json(HTTPStatus.OK, run_default_at03_suite(config_dir=store.config_dir))
                    return

                if path == "/api/reports":
                    self._send_json(HTTPStatus.OK, {"reports": store.list_reports(role=role)})
                    return

                if path == "/api/actions":
                    self._send_json(HTTPStatus.OK, {"actions": store.list_actions()})
                    return

                if path == "/api/groups":
                    include_rev = (query.get("include_reversed") or ["false"])[0].lower() == "true"
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "groups": store.list_groups(include_reversed=include_rev),
                            "suggestions": store.suggest_duplicate_groups(role=role),
                        },
                    )
                    return

                if path == "/api/lexicon":
                    library = load_keyword_library(store.config_dir)
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "priority_rules": load_priority_rules(store.config_dir),
                            "theme_keywords": library["theme_keywords"],
                            "negative_hints": library["negative_hints"],
                            "positive_hints": library["positive_hints"],
                            "taxonomy": load_taxonomy(store.config_dir),
                            "label_review_backlog": load_label_review_backlog(store.config_dir),
                            "taxonomy_limits": {
                                "max_themes": MAX_TAXONOMY_THEMES,
                                "min_mandatory_g1": MIN_MANDATORY_THEMES_G1,
                            },
                        },
                    )
                    return

                if path == "/api/ai/config":
                    self._send_json(HTTPStatus.OK, public_ai_config(load_ai_config(store.config_dir)))
                    return

                if path == "/api/compliance":
                    self._send_json(HTTPStatus.OK, get_compliance_report(db_path=store.db_path))
                    return

                if path == "/api/sim/presets":
                    with store._connect() as conn:
                        sim_count = conn.execute(
                            "SELECT COUNT(*) AS c FROM raw_records WHERE record_id LIKE ?",
                            (f"{SIM_RECORD_PREFIX}%",),
                        ).fetchone()["c"]
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "presets": list_presets(),
                            "current_simulated_raw_count": sim_count,
                            "source_tag": SIM_SOURCE_TAG,
                        },
                    )
                    return

                if path == "/api/sim/download":
                    schema_name = (query.get("schema") or ["service_case_feedback"])[0].strip()
                    if schema_name not in SCHEMAS:
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": f"Schema không hợp lệ: {schema_name}"})
                        return
                    preset = (query.get("preset") or ["standard_pilot"])[0].strip()
                    seed = (query.get("seed") or [None])[0]
                    bundle = generate_simulation_bundle({"preset": preset, "seed": seed}, config_dir=store.config_dir)
                    csv_bytes = bundle["csvs"][schema_name].encode("utf-8-sig")
                    filename = f"sim_{preset}_{schema_name}.csv"
                    self.send_response(HTTPStatus.OK)
                    self.send_header("Content-Type", "text/csv; charset=utf-8")
                    self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                    self.send_header("Content-Length", str(len(csv_bytes)))
                    self.send_header("X-Content-Type-Options", "nosniff")
                    self.end_headers()
                    self.wfile.write(csv_bytes)
                    return

                self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Không tìm thấy đường dẫn: {path}"})
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

        def do_POST(self):
            parsed = urlparse(self.path)
            path = parsed.path

            try:
                # 1. Public Auth Endpoints
                if path == "/api/auth/login":
                    body = self._read_json()
                    sess = store.login(body.get("username") or "", body.get("password") or "")
                    if not sess:
                        self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Sai tên đăng nhập, mật khẩu hoặc tài khoản đã bị thu hồi."})
                        return
                    cookie = f"{SESSION_COOKIE_NAME}={sess['token']}; HttpOnly; SameSite=Lax; Path=/"
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "token": sess["token"],
                            "username": sess["username"],
                            "display_name": sess["display_name"],
                            "role": sess["role"],
                            "expires_at": sess["expires_at"],
                        },
                        extra_headers=[("Set-Cookie", cookie)],
                    )
                    return

                if path == "/api/auth/logout":
                    token = self._extract_token()
                    if token:
                        store.logout(token)
                    clear_cookie = f"{SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"
                    self._send_json(HTTPStatus.OK, {"status": "logged_out"}, extra_headers=[("Set-Cookie", clear_cookie)])
                    return

                # 2. Public Customer Portal submission & Webhook intake
                if path == "/api/intake/single":
                    body = self._read_json()
                    sess = self._current_session()
                    if sess:
                        result = store.ingest_single_feedback(body, source_name="web_form", actor=sess["username"])
                        store.audit(sess["username"], sess["role"], "intake.single", "batch", result["batch_id"], 201)
                    else:
                        # Public customer portal: enforce safe customer-only defaults server-side
                        safe_body = {
                            **body,
                            "author_role": "customer",
                            "access_label": "internal",
                        }
                        result = store.ingest_single_feedback(safe_body, source_name="customer_portal", actor="customer_portal")
                        store.audit("customer_portal", "customer", "intake.customer_portal", "batch", result["batch_id"], 201)
                    self._send_json(HTTPStatus.CREATED, result)
                    return

                # --- Không tự xóa comment tay
                # endpoint POST /api/webhook
                if path == "/api/webhook":
                    expected_wh = os.environ.get("VOC_WEBHOOK_TOKEN", "").strip()
                    if expected_wh:
                        got_wh = (self.headers.get("X-Webhook-Token") or "").strip()
                        if got_wh != expected_wh:
                            self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Webhook token không hợp lệ."})
                            return
                    body = self._read_json()
                    mapped = _extract_webhook_payload(body)
                    result = store.ingest_single_feedback(mapped, source_name="webhook", actor="webhook")
                    store.audit("webhook", "system", "intake.webhook", "batch", result["batch_id"], 201)
                    self._send_json(HTTPStatus.CREATED, result)
                    return

                # 3. Authenticated Employee Workspace Endpoints (SEC 01 / SEC 02)
                sess = self._require_session()
                if not sess:
                    return
                role = sess["role"]
                actor = sess["username"]

                if path == "/api/auth/revoke":
                    if role != "admin":
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Admin được thu hồi phiên/tài khoản (SEC 02)."})
                        return
                    body = self._read_json()
                    target_user = (body.get("username") or "").strip()
                    if not target_user:
                        raise ValueError("Thiếu username cần thu hồi.")
                    res = store.revoke_user(
                        target_user,
                        reason=body.get("reason") or "admin_revoked",
                        deactivate_user=bool(body.get("deactivate_user", False)),
                        actor_username=actor,
                        actor_role=role,
                    )
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/auth/reactivate":
                    if role != "admin":
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Admin được kích hoạt lại tài khoản."})
                        return
                    body = self._read_json()
                    target_user = (body.get("username") or "").strip()
                    if not target_user:
                        raise ValueError("Thiếu username cần kích hoạt lại.")
                    res = store.reactivate_user(target_user, actor_username=actor, actor_role=role)
                    self._send_json(HTTPStatus.OK, res)
                    return

                def _detect_csv_schema(csv_text, filename=""):
                    cleaned = (csv_text or "").lstrip("\ufeff")
                    if is_google_form_csv(cleaned):
                        return "google_form_survey"
                    reader = csv.reader(io.StringIO(cleaned))
                    headers = {h.strip() for h in next(reader, []) if h and h.strip()}
                    for candidate_schema, cols in SCHEMAS.items():
                        if all(c in headers for c in cols):
                            return candidate_schema
                    raise ValueError(f"Không nhận diện được schema từ tiêu đề cột CSV ({filename or 'upload.csv'}).")

                def _ingest_csv_payload(item):
                    if not isinstance(item, dict):
                        raise ValueError("Mỗi phần tử trong danh sách CSV phải là JSON object.")
                    schema_name = (item.get("schema") or "").strip()
                    csv_text = item.get("csv_text") or ""
                    filename = (item.get("filename") or "upload.csv").strip()
                    if schema_name in ("", "auto"):
                        schema_name = _detect_csv_schema(csv_text, filename)
                    tombstones = item.get("tombstones") if isinstance(item.get("tombstones"), list) else None
                    # [RFP: DAT 01 / ANL 07] Tự động chuẩn hóa Google Form CSV sang schema survey_response
                    if schema_name == "google_form_survey" or (
                        schema_name == "survey_response" and is_google_form_csv(csv_text)
                    ):
                        rating_scale = (item.get("rating_scale") or "0-10").strip()
                        csv_text, _ = convert_google_form_csv_text(csv_text, rating_scale=rating_scale)
                        schema_name = "survey_response"
                    result = store.ingest_csv_text(csv_text, schema_name, source_name=filename, tombstones=tombstones, actor=actor)
                    store.audit(actor, role, "intake.csv", "batch", result["batch_id"], 201, {"filename": filename, "schema": schema_name})
                    return result

                if path == "/api/intake/csv":
                    body = self._read_json()
                    result = _ingest_csv_payload(body)
                    self._send_json(HTTPStatus.CREATED, result)
                    return

                if path == "/api/intake/csv-bundle":
                    body = self._read_json()
                    files = body.get("files") if isinstance(body, dict) else None
                    if not isinstance(files, list) or not files:
                        raise ValueError("Cần cung cấp danh sách `files` gồm ít nhất 1 tệp CSV.")
                    results = [_ingest_csv_payload(item) for item in files]
                    summary = {
                        "received": sum(r["manifest"]["received"] for r in results),
                        "accepted": sum(r["manifest"]["accepted"] for r in results),
                        "quarantined": sum(r["manifest"]["quarantined"] for r in results),
                        "duplicate_retries": sum(r["manifest"].get("duplicate_retries", 0) for r in results),
                    }
                    self._send_json(HTTPStatus.CREATED, {"uploaded": len(results), "results": results, "summary": summary})
                    return

                # [RFP: DAT 01 / DAT 02 / ANL 07] Đồng bộ trực tiếp từ link Google Sheet (không cần Apps Script)
                if path == "/api/intake/google-sheet":
                    body = self._read_json()
                    sheet_url = (body.get("sheet_url") or "").strip()
                    rating_scale = (body.get("rating_scale") or "0-10").strip()
                    if rating_scale not in {"0-10", "1-5"}:
                        rating_scale = "0-10"
                    raw_csv, export_url = fetch_google_sheet_csv(sheet_url)
                    if is_google_form_csv(raw_csv):
                        csv_text, _ = convert_google_form_csv_text(raw_csv, rating_scale=rating_scale)
                    else:
                        csv_text = raw_csv
                    result = store.ingest_csv_text(
                        csv_text,
                        "survey_response",
                        source_name="google_sheet_sync",
                        actor=actor,
                    )
                    store.audit(
                        actor,
                        role,
                        "intake.google_sheet",
                        "batch",
                        result["batch_id"],
                        201,
                        {"export_url": export_url, "scale": rating_scale},
                    )
                    self._send_json(HTTPStatus.CREATED, result)
                    return

                if path == "/api/tombstones":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được gửi yêu cầu xóa tombstone (DAT 08)."})
                        return
                    body = self._read_json()
                    res = store.apply_tombstones(
                        body.get("record_ids") or [],
                        reason=body.get("reason") or "",
                        actor=actor,
                        batch_id=body.get("batch_id") or "",
                    )
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/sample/load":
                    results = store.load_sample_data(actor=actor)
                    store.audit(actor, role, "intake.load_sample", "sample", "3_csvs", 201)
                    self._send_json(HTTPStatus.CREATED, {"loaded": len(results), "batches": results})
                    return

                if path == "/api/sim/preview":
                    body = self._read_json()
                    inline_bank = body.get("inline_bank")
                    if inline_bank is not None and not isinstance(inline_bank, dict):
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "File JSON câu mẫu không hợp lệ."})
                        return
                    bundle = generate_simulation_bundle(body, inline_bank=inline_bank)
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "config": bundle["config"],
                            "stats": bundle["stats"],
                            "preview": bundle["preview"],
                            "disclaimer": bundle["disclaimer"],
                        },
                    )
                    return

                if path == "/api/sim/inject":
                    body = self._read_json()
                    reset_before = bool(body.get("reset_before"))
                    use_ai = bool(body.get("use_ai", False))
                    if reset_before:
                        if role != "admin":
                            self._send_json(
                                HTTPStatus.FORBIDDEN,
                                {"error": "Chỉ vai trò Admin được bật tùy chọn xóa dữ liệu trước khi bơm mô phỏng."},
                            )
                            return
                        store.reset(actor_username=actor, actor_role=role)
                    inline_bank = body.get("inline_bank")
                    if inline_bank is not None and not isinstance(inline_bank, dict):
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "File JSON câu mẫu không hợp lệ."})
                        return
                    run_tag = ""
                    if not reset_before:
                        with store._connect() as conn:
                            existing_sim = conn.execute(
                                "SELECT COUNT(*) AS c FROM raw_records WHERE record_id LIKE ?",
                                (f"{SIM_RECORD_PREFIX}%",),
                            ).fetchone()["c"]
                        if existing_sim > 0:
                            run_tag = uuid.uuid4().hex[:4].upper()
                    full_bank_mode = bool(body.get("full_bank_mode"))
                    if full_bank_mode and inline_bank is not None:
                        bundle = generate_full_bank_bundle(inline_bank, raw_config=body, run_tag=run_tag)
                    else:
                        bundle = generate_simulation_bundle(body, inline_bank=inline_bank, run_tag=run_tag)
                    batches = []
                    for schema_name, csv_text in bundle["csvs"].items():
                        res = store.ingest_csv_text(
                            csv_text,
                            schema_name,
                            source_name=f"sim_{bundle['config']['preset']}_{schema_name}.csv",
                            actor=actor,
                            use_ai=use_ai,
                        )
                        batches.append(res)
                    store.audit(
                        actor,
                        role,
                        "sim.inject",
                        "simulation",
                        bundle["config"]["preset"],
                        201,
                        {
                            "seed": bundle["config"]["seed"],
                            "reset_before": reset_before,
                            "use_ai": use_ai,
                            "total_rows": bundle["stats"]["total_rows"],
                        },
                    )
                    self._send_json(
                        HTTPStatus.CREATED,
                        {
                            "config": bundle["config"],
                            "stats": bundle["stats"],
                            "disclaimer": bundle["disclaimer"],
                            "batches": batches,
                        },
                    )
                    return

                if path == "/api/sim/reset":
                    if not demo_accounts_enabled() and role != "admin":
                        self._send_json(
                            HTTPStatus.FORBIDDEN,
                            {"error": "Chỉ vai trò Admin được xóa dữ liệu khi tắt chế độ mô phỏng/demo."},
                        )
                        return
                    store.reset(actor_username=actor, actor_role=role)
                    store.audit(actor, role, "sim.reset", "workspace", "all", 200, {"demo_bypass": demo_accounts_enabled()})
                    self._send_json(HTTPStatus.OK, {"status": "reset"})
                    return

                if path == "/api/reset":
                    if role != "admin":
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ vai trò Admin được xóa dữ liệu phiên."})
                        return
                    store.reset(actor_username=actor, actor_role=role)
                    self._send_json(HTTPStatus.OK, {"status": "reset"})
                    return

                if path.startswith("/api/items/") and path.endswith("/review"):
                    parts = path.strip("/").split("/")
                    if len(parts) == 4 and parts[2].isdigit():
                        if role not in {"reviewer", "admin"}:
                            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được duyệt bản ghi."})
                            return
                        item_id = int(parts[2])
                        body = self._read_json()
                        updated = store.update_review(
                            item_id,
                            (body.get("review_status") or "").strip(),
                            body.get("review_note") or "",
                            role=role,
                        )
                        store.audit(actor, role, "item.review", "item", item_id, 200, {"review_status": updated["review_status"]})
                        self._send_json(HTTPStatus.OK, updated)
                        return

                if path.startswith("/api/items/") and path.endswith("/themes"):
                    parts = path.strip("/").split("/")
                    if len(parts) == 4 and parts[2].isdigit():
                        item_id = int(parts[2])
                        body = self._read_json()
                        updated = store.update_themes(
                            item_id,
                            body.get("themes") if "themes" in body else [],
                            body.get("sentiment_hint"),
                            reason=body.get("reason") or "",
                            role=role,
                            aspect_sentiments=body.get("aspect_sentiments"),
                            adjudication_status=body.get("adjudication_status"),
                            actor_username=actor,
                        )
                        store.audit(actor, role, "item.override_themes", "item", item_id, 200, {"themes": updated["themes"]})
                        self._send_json(HTTPStatus.OK, updated)
                        return

                if path == "/api/reports":
                    body = self._read_json()
                    report = store.create_report(
                        body.get("title") or "",
                        body.get("notes") or "",
                        role=role,
                    )
                    store.audit(actor, role, "report.create", "report", report["id"], 201)
                    self._send_json(HTTPStatus.CREATED, report)
                    return

                if path.startswith("/api/reports/") and path.endswith("/status"):
                    parts = path.strip("/").split("/")
                    if len(parts) == 4 and parts[2].isdigit():
                        body = self._read_json()
                        next_status = (body.get("status") or "").strip()
                        if next_status in {"approved", "rejected", "superseded"} and role not in {"reviewer", "admin"}:
                            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được phê duyệt, từ chối hoặc vô hiệu hóa báo cáo."})
                            return
                        updated = store.update_report_status(
                            int(parts[2]),
                            next_status,
                            body.get("notes"),
                            role=role,
                        )
                        store.audit(actor, role, "report.status", "report", parts[2], 200, {"status": next_status})
                        self._send_json(HTTPStatus.OK, updated)
                        return

                if path == "/api/compliance/status":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(
                            HTTPStatus.FORBIDDEN,
                            {"error": "Chỉ Reviewer hoặc Admin được cập nhật trạng thái đối chiếu RFP."},
                        )
                        return
                    body = self._read_json()
                    req_id = (body.get("req_id") or "").strip()
                    next_status = (body.get("status") or "").strip().lower()
                    updated = set_compliance_signoff(
                        req_id, next_status, actor=actor, role=role, db_path=store.db_path
                    )
                    store.audit(actor, role, "compliance.signoff", "compliance", req_id, 200, updated)
                    self._send_json(HTTPStatus.OK, get_compliance_report(db_path=store.db_path))
                    return

                if path == "/api/compliance/item":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(
                            HTTPStatus.FORBIDDEN,
                            {"error": "Chỉ Reviewer hoặc Admin được chỉnh sửa mục đối chiếu RFP."},
                        )
                        return
                    body = self._read_json()
                    req_id = (body.get("req_id") or "").strip()
                    updated = update_compliance_item(
                        req_id, body, actor=actor, role=role, db_path=store.db_path
                    )
                    store.audit(actor, role, "compliance.update", "compliance", req_id, 200, updated)
                    self._send_json(HTTPStatus.OK, get_compliance_report(db_path=store.db_path))
                    return

                if path == "/api/actions":
                    body = self._read_json()
                    created = store.create_action(
                        body.get("title") or "",
                        body.get("theme_name") or "",
                        body.get("owner") or "",
                        body.get("due_date") or "",
                        body.get("evidence_ref") or "",
                    )
                    store.audit(actor, role, "action.create", "action", created["id"], 201)
                    self._send_json(HTTPStatus.CREATED, created)
                    return

                if path == "/api/groups":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được xác nhận gom nhóm bản ghi (DAT 05)."})
                        return
                    body = self._read_json()
                    created = store.create_group(
                        body.get("item_ids") or [],
                        group_type=body.get("group_type") or "forwarded_duplicate",
                        reason=body.get("reason") or "",
                        actor=actor,
                        role=role,
                    )
                    self._send_json(HTTPStatus.CREATED, created)
                    return

                if path.startswith("/api/groups/") and path.endswith("/reverse"):
                    parts = path.strip("/").split("/")
                    if len(parts) == 4:
                        if role not in {"reviewer", "admin"}:
                            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được hoàn tác gom nhóm (DAT 05)."})
                            return
                        body = self._read_json()
                        updated = store.reverse_group(
                            parts[2],
                            reason=body.get("reason") or "",
                            actor=actor,
                            role=role,
                        )
                        self._send_json(HTTPStatus.OK, updated)
                        return

                if path == "/api/ops/retention":
                    if role != "admin":
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Admin được chạy chính sách retention (SEC 06)."})
                        return
                    body = self._read_json()
                    res = apply_retention(
                        store,
                        raw_days=int(body.get("raw_days", 90)),
                        corpus_days=int(body.get("corpus_days", 365)),
                        dry_run=bool(body.get("dry_run", True)),
                        actor=actor,
                    )
                    self._send_json(HTTPStatus.OK, res)
                    return

                if path == "/api/ops/backup":
                    if role != "admin":
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Admin được tạo bản sao lưu (NFR 07)."})
                        return
                    body = self._read_json()
                    backup_dir = body.get("backup_dir") or str(store.db_path.parent / "backups")
                    res = create_backup(store, backup_dir=backup_dir, actor=actor)
                    self._send_json(HTTPStatus.CREATED, res)
                    return

                if path == "/api/ops/export-exit":
                    if role != "admin":
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Admin được xuất gói thoát hệ thống (DEL 06)."})
                        return
                    body = self._read_json()
                    out_dir = body.get("output_dir") or str(store.db_path.parent / "exit_export")
                    res = export_portable_exit(store, output_dir=out_dir, actor=actor, create_zip=bool(body.get("create_zip", True)))
                    self._send_json(HTTPStatus.CREATED, res)
                    return

                if path.startswith("/api/actions/") and path.endswith("/status"):
                    parts = path.strip("/").split("/")
                    if len(parts) == 4 and parts[2].isdigit():
                        if role not in {"reviewer", "admin"}:
                            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được cập nhật quyết định hành động."})
                            return
                        body = self._read_json()
                        updated = store.update_action_status(
                            int(parts[2]),
                            (body.get("status") or "").strip(),
                            outcome_note=body.get("outcome_note"),
                        )
                        store.audit(actor, role, "action.status", "action", parts[2], 200, {"status": updated["status"]})
                        self._send_json(HTTPStatus.OK, updated)
                        return

                # [RFP: ANL 01 / Pilot Taxonomy] Quản trị bộ chủ đề phê duyệt (tối đa 12, >= 3 bắt buộc G1, chế độ auto/manual_only)
                if path == "/api/taxonomy":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được cập nhật Taxonomy."})
                        return
                    body = self._read_json()
                    saved_tax = save_taxonomy(body.get("taxonomy") or [], store.config_dir)
                    store.audit(actor, role, "taxonomy.save", "config", "taxonomy_v0.1", 200, {"count": len(saved_tax)})
                    self._send_json(HTTPStatus.OK, {"taxonomy": saved_tax})
                    return

                # [RFP: ANL 01] Duyệt hoặc từ chối nhãn lạ do AI đề xuất trong review_backlog
                if path == "/api/taxonomy/backlog":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được xử lý review backlog nhãn."})
                        return
                    body = self._read_json()
                    updated_backlog = resolve_backlog_label(
                        body.get("label") or "",
                        body.get("decision") or "",
                        store.config_dir,
                    )
                    store.audit(
                        actor,
                        role,
                        "taxonomy.backlog_resolve",
                        "config",
                        body.get("label") or "",
                        200,
                        {"decision": body.get("decision") or ""},
                    )
                    self._send_json(HTTPStatus.OK, {"label_review_backlog": updated_backlog})
                    return

                if path == "/api/lexicon":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được cập nhật thư viện từ ngữ."})
                        return
                    body = self._read_json()
                    saved_rules = (
                        save_priority_rules(body["priority_rules"], store.config_dir)
                        if "priority_rules" in body
                        else load_priority_rules(store.config_dir)
                    )
                    saved_lib = save_keyword_library(body, store.config_dir)
                    store.audit(actor, role, "lexicon.save", "config", "keyword_library", 200)
                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "priority_rules": saved_rules,
                            "theme_keywords": saved_lib["theme_keywords"],
                            "negative_hints": saved_lib["negative_hints"],
                            "positive_hints": saved_lib["positive_hints"],
                        },
                    )
                    return

                if path == "/api/lexicon/test":
                    body = self._read_json()
                    use_ai = bool(body.get("use_ai", True))
                    result = analyze_with_ai_fallback(
                        body.get("text") or "",
                        config_dir=store.config_dir,
                        use_ai=use_ai,
                    )
                    self._send_json(HTTPStatus.OK, result)
                    return

                if path == "/api/ai/config":
                    if role not in {"reviewer", "admin"}:
                        self._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Reviewer hoặc Admin được cấu hình kết nối AI."})
                        return
                    body = self._read_json()
                    saved_cfg = save_ai_config(body, store.config_dir)
                    store.audit(actor, role, "ai.config_save", "config", "ai_config", 200, {"enabled": saved_cfg["enabled"]})
                    self._send_json(HTTPStatus.OK, public_ai_config(saved_cfg))
                    return

                if path == "/api/ai/health":
                    try:
                        health = check_colab_health(store.config_dir)
                        self._send_json(HTTPStatus.OK, {"ok": True, "remote": health})
                    except Exception as exc:
                        self._send_json(HTTPStatus.BAD_GATEWAY, {"ok": False, "error": f"Không kết nối được Colab Pro: {exc}"})
                    return

                self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Không tìm thấy đường dẫn: {path}"})
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                return
            except PermissionError as exc:
                self._send_json(HTTPStatus.FORBIDDEN, {"error": str(exc)})
            except KeyError as exc:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": str(exc)})
            except (ValueError, json.JSONDecodeError) as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            except Exception as exc:
                try:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": f"Lỗi máy chủ: {exc}"})
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    return

    return VocRequestHandler


class _ExclusiveThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = not hasattr(socket, "SO_EXCLUSIVEADDRUSE")

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def create_server(host="127.0.0.1", port=8000, store=None):
    active_store = store or VocStore()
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
