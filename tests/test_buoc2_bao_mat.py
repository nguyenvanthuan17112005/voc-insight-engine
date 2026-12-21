"""Kiểm thử bảo mật Bước 2 (A1–A6): RBAC, production startup/cookie, kill-switch mạng ngoài, rate limit, body limit."""
import http.client
import json
import os
import shutil
import socket
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.ai_client import analyze_with_ai_fallback, check_colab_health, save_ai_config
from voc.auth import EXTERNAL_CALLS_DISABLED_STATUS, LoginRateLimiter, validate_production_security
from voc.google_forms import fetch_google_sheet_csv
from voc.store import VocStore
from voc.web.app import _ExclusiveThreadingHTTPServer, make_handler

CSV_HEADER = (
    "record_id,record_version,source_system,event_time,extraction_time,import_time,"
    "channel,author_role,customer_key,case_key,text,access_label,product_id,site,case_status"
)


class Buoc2SecurityTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "buoc2.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        shutil.copytree(Path(__file__).resolve().parents[1] / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)

        self.fake_now = [1000.0]
        self.limiter = LoginRateLimiter(clock=lambda: self.fake_now[0])
        handler_cls = make_handler(self.store, login_limiter=self.limiter)
        self.server = _ExclusiveThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

        self.tokens = {
            "anonymous": None,
            "analyst": self._login("analyst", "analyst123"),
            "reviewer": self._login("reviewer", "reviewer123"),
            "admin": self._login("admin", "admin123"),
        }

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.tmp.cleanup()

    def _req(self, method, path, payload=None, role="anonymous", raw_body=None, extra_headers=None):
        hdrs = dict(extra_headers or {})
        tok = self.tokens.get(role) if hasattr(self, "tokens") else None
        if tok and "Authorization" not in hdrs:
            hdrs["Authorization"] = f"Bearer {tok}"
        data = raw_body
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
        req = Request(f"{self.base_url}{path}", data=data, headers=hdrs, method=method)
        try:
            with self.opener.open(req) as resp:
                raw = resp.read()
                ctype = resp.headers.get("Content-Type", "")
                body = json.loads(raw.decode("utf-8")) if "application/json" in ctype else raw
                return resp.status, body, resp.headers
        except HTTPError as err:
            raw = err.read().decode("utf-8", errors="replace")
            try:
                body = json.loads(raw)
            except Exception:
                body = {"raw": raw}
            return err.code, body, err.headers

    def _login(self, username, password):
        code, body, _ = self._req("POST", "/api/auth/login", {"username": username, "password": password})
        self.assertEqual(code, 200)
        return body["token"]

    def _item_count(self):
        return len(self.store.list_items(role="admin", limit=1000))

    # ── 1. A2: Ma trận 4 vai trò cho 4 API bị khóa + /api/ai/analyze ──
    def test_a2_rbac_matrix_and_ai_analyze_sandbox(self):
        csv_row_fmt = (
            "{rid},1,crm,2026-11-10T09:00:00,2026-11-10T09:05:00,2026-11-10T09:10:00,"
            "email,customer,C1,K1,Báo giá rõ ràng,internal,P1,HCM,open"
        )
        locked_cases = [
            (
                "/api/intake/csv",
                lambda tag: {
                    "schema": "service_case_feedback",
                    "filename": f"{tag}.csv",
                    "csv_text": f"{CSV_HEADER}\n{csv_row_fmt.format(rid=f'CSV-{tag}')}\n",
                },
            ),
            (
                "/api/intake/ingest",
                lambda tag: {
                    "schema": "service_case_feedback",
                    "record_id": f"ING-{tag}",
                    "customer_key": "C1",
                    "case_key": "K1",
                    "event_time": "2026-11-10T09:00:00",
                    "text": "Kỹ thuật viên hỗ trợ nhanh.",
                },
            ),
            (
                "/api/intake/validate",
                lambda tag: {
                    "schema_name": "service_case_feedback",
                    "csv_text": f"{CSV_HEADER}\n{csv_row_fmt.format(rid=f'VAL-{tag}')}\n",
                },
            ),
            (
                "/api/lexicon/test",
                lambda _tag: {"text": "Báo giá rõ ràng nhưng giao hàng chậm.", "use_ai": False},
            ),
        ]

        for path, make_payload in locked_cases:
            for role in ("anonymous", "analyst", "reviewer", "admin"):
                code, _, _ = self._req("POST", path, make_payload(role), role=role)
                if role == "anonymous":
                    self.assertEqual(code, 401, f"{path} anonymous expected 401, got {code}")
                elif role == "analyst":
                    self.assertEqual(code, 403, f"{path} analyst expected 403, got {code}")
                else:
                    self.assertIn(code, (200, 201), f"{path} {role} expected 200/201, got {code}")

        # /api/ai/analyze: anonymous -> 401; analyst -> 200 and DB unchanged; > 8000 chars -> 400
        code, _, _ = self._req("POST", "/api/ai/analyze", {"text": "Động cơ chạy ổn."}, role="anonymous")
        self.assertEqual(code, 401)

        before_count = self._item_count()
        code, body, _ = self._req("POST", "/api/ai/analyze", {"text": "Động cơ chạy ổn, giao hàng chậm."}, role="analyst")
        self.assertEqual(code, 200)
        self.assertIn("themes", body)
        self.assertEqual(self._item_count(), before_count)

        code, body, _ = self._req("POST", "/api/ai/analyze", {"text": "a" * 8001}, role="analyst")
        self.assertEqual(code, 400)
        self.assertIn("8.000", body.get("error", ""))

    # ── 2. A3: Khởi động production bắt buộc đủ 3 mật khẩu ──
    def test_a3_production_startup_requires_all_passwords(self):
        base_env = {
            "VOC_ENV": "production",
            "VOC_SECRET_KEY": "super-secret-production-key-32chars",
            "VOC_DEMO_ACCOUNTS_ENABLED": "false",
            "VOC_ADMIN_PASSWORD": "StrongAdmin!2026",
            "VOC_REVIEWER_PASSWORD": "StrongReviewer!2026",
            "VOC_ANALYST_PASSWORD": "StrongAnalyst!2026",
        }
        with patch.dict(os.environ, base_env, clear=False):
            validate_production_security()

        for missing_key in ("VOC_ADMIN_PASSWORD", "VOC_REVIEWER_PASSWORD", "VOC_ANALYST_PASSWORD"):
            env_copy = dict(base_env)
            env_copy[missing_key] = ""
            with patch.dict(os.environ, env_copy, clear=False):
                with self.assertRaises(RuntimeError) as ctx:
                    validate_production_security()
                self.assertIn(missing_key, str(ctx.exception))

    # ── 3. A3: Cookie có Secure ở production, không có ở development ──
    def test_a3_session_cookie_secure_flag_by_env(self):
        with patch.dict(os.environ, {"VOC_ENV": "development"}, clear=False):
            code, _, hdrs = self._req("POST", "/api/auth/login", {"username": "analyst", "password": "analyst123"})
            self.assertEqual(code, 200)
            self.assertNotIn("Secure", hdrs.get("Set-Cookie", ""))

        with patch.dict(os.environ, {"VOC_ENV": "production"}, clear=False):
            code, body, hdrs = self._req("POST", "/api/auth/login", {"username": "analyst", "password": "analyst123"})
            self.assertEqual(code, 200)
            self.assertIn("; Secure", hdrs.get("Set-Cookie", ""))

            code, _, out_hdrs = self._req(
                "POST",
                "/api/auth/logout",
                extra_headers={"Authorization": f"Bearer {body['token']}"},
            )
            self.assertEqual(code, 200)
            self.assertIn("; Secure", out_hdrs.get("Set-Cookie", ""))

    # ── 4. A4: Công tắc tổng VOC_ALLOW_EXTERNAL_CALLS chặn mọi gọi mạng ngoài ──
    def test_a4_external_calls_kill_switch_blocks_all_paths(self):
        save_ai_config(
            {"enabled": True, "colab_url": "https://colab-fake.example.com", "api_token": "tok123"},
            config_dir=self.config_dir,
        )
        env_vars = {
            "VOC_ALLOW_EXTERNAL_CALLS": "false",
            "VOC_AI_API_URL": "https://api.example.com/v1/chat/completions",
            "VOC_AI_API_KEY": "sk-fake",
            "VOC_COLAB_URL": "https://colab-fake.example.com",
            "VOC_GOOGLE_SHEET_SYNC_ENABLED": "true",
        }
        with patch.dict(os.environ, env_vars, clear=False):
            with patch("urllib.request.urlopen") as mock_urlopen:
                # 4a. External API provider
                from voc.ai.ai_providers import AIProviderRegistry

                fake_nlp = SimpleNamespace(DeterministicLexiconClassifier=lambda _p: SimpleNamespace(model_version="v1", themes=[]))
                registry = AIProviderRegistry(Path(self.tmp.name), fake_nlp, None)
                with self.assertRaises(RuntimeError):
                    registry._predict_via_external_api("Động cơ ồn")

                # 4b. Colab health & fallback
                with self.assertRaises(RuntimeError):
                    check_colab_health(config_dir=self.config_dir)
                res = analyze_with_ai_fallback("Báo giá rõ ràng.", config_dir=self.config_dir, use_ai=True)
                self.assertFalse(res["ai_used"])
                self.assertEqual(res["ai_held_reason"], "external_calls_disabled")

                # 4c. /api/ai/analyze
                code, _, _ = self._req("POST", "/api/ai/analyze", {"text": "Báo giá rõ ràng."}, role="analyst")
                self.assertEqual(code, 200)

                # 4d. Google Sheet direct & API
                with self.assertRaises(PermissionError):
                    fetch_google_sheet_csv("https://docs.google.com/spreadsheets/d/1234567890abcdef/edit")
                code, gs_body, _ = self._req(
                    "POST",
                    "/api/intake/google-sheet",
                    {"sheet_url": "https://docs.google.com/spreadsheets/d/1234567890abcdef/edit"},
                    role="admin",
                )
                self.assertEqual(code, 403)
                self.assertIn("chính sách cục bộ", gs_body.get("error", ""))

                self.assertEqual(mock_urlopen.call_count, 0)

            # 4e. GET /api/ai/providers reports disabled status
            code, prov_body, _ = self._req("GET", "/api/ai/providers", role="analyst")
            self.assertEqual(code, 200)
            ext_prov = next(p for p in prov_body["providers"] if p["id"] == "external_llm")
            self.assertEqual(ext_prov["status"], EXTERNAL_CALLS_DISABLED_STATUS)

    # ── 5. A5: Giới hạn đăng nhập sai (không dùng sleep) ──
    def test_a5_login_rate_limit_with_mocked_clock(self):
        self.limiter.reset()
        for attempt in range(4):
            code, _, _ = self._req("POST", "/api/auth/login", {"username": "reviewer", "password": "wrong"})
            self.assertEqual(code, 401, f"Attempt {attempt + 1} should return 401")

        # 5th failure locks and returns 429
        code, body, hdrs = self._req("POST", "/api/auth/login", {"username": "reviewer", "password": "wrong"})
        self.assertEqual(code, 429)
        self.assertGreater(body.get("retry_after_seconds", 0), 0)
        self.assertTrue(hdrs.get("Retry-After"))

        # Even correct password is blocked while locked
        code, _, _ = self._req("POST", "/api/auth/login", {"username": "reviewer", "password": "reviewer123"})
        self.assertEqual(code, 429)

        # Advance mocked clock past 5 minutes (300s) -> login succeeds
        self.fake_now[0] += 301.0
        code, body, _ = self._req("POST", "/api/auth/login", {"username": "reviewer", "password": "reviewer123"})
        self.assertEqual(code, 200)
        self.assertTrue(body.get("token"))

        # Demo login also enforces rate limit on repeated invalid attempts
        self.limiter.reset()
        for _ in range(4):
            code, _, _ = self._req("POST", "/api/auth/demo-login", {"username": "nonexistent_demo"})
            self.assertEqual(code, 401)
        code, _, _ = self._req("POST", "/api/auth/demo-login", {"username": "nonexistent_demo"})
        self.assertEqual(code, 429)

    # ── 6. A6: Giới hạn kích thước body (413) & lỗi JSON/Content-Length (400) ──
    def test_a6_body_size_limit_and_json_errors(self):
        # 6a. Oversized Content-Length (> 10MB) returns 413 without reading body
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as sock:
            raw_req = (
                "POST /api/ai/analyze HTTP/1.1\r\n"
                f"Host: 127.0.0.1:{self.port}\r\n"
                f"Authorization: Bearer {self.tokens['analyst']}\r\n"
                "Content-Type: application/json\r\n"
                f"Content-Length: {10 * 1024 * 1024 + 1}\r\n"
                "Connection: close\r\n\r\n"
            ).encode("ascii")
            sock.sendall(raw_req)
            resp = sock.recv(4096).decode("utf-8", errors="replace")
        self.assertTrue(resp.startswith("HTTP/1.0 413") or resp.startswith("HTTP/1.1 413"), resp)

        # 6b. Negative or invalid Content-Length returns 400
        for bad_len in ("-5", "abc"):
            conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
            conn.putrequest("POST", "/api/ai/analyze")
            conn.putheader("Authorization", f"Bearer {self.tokens['analyst']}")
            conn.putheader("Content-Type", "application/json")
            conn.putheader("Content-Length", bad_len)
            conn.endheaders()
            resp = conn.getresponse()
            resp.read()
            conn.close()
            self.assertEqual(resp.status, 400)

        # 6c. Malformed JSON returns 400 in Vietnamese (never 500)
        code, body, _ = self._req(
            "POST",
            "/api/ai/analyze",
            role="analyst",
            raw_body=b"{broken json",
            extra_headers={"Content-Type": "application/json"},
        )
        self.assertEqual(code, 400)
        self.assertIn("JSON", body.get("error", ""))


if __name__ == "__main__":
    unittest.main()
