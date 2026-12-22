"""Phase 1A RBAC & write-permission regression test suite (SEC-001..SEC-005, SEC-008, BUS-006)."""
import contextlib
import json
import os
import shutil
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.auth import demo_accounts_enabled, hash_token, validate_production_security
from voc.store import VocStore
from voc.web.app import create_server


class Phase1ARbacTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "phase1a_test.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        src_configs = Path(__file__).resolve().parents[1] / "configs"
        shutil.copytree(src_configs, self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.tmp.cleanup()

    def _raw_req(self, method, path, payload=None, headers=None):
        hdrs = dict(headers or {})
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            hdrs["Content-Type"] = "application/json"
        req = Request(f"{self.base_url}{path}", data=data, headers=hdrs, method=method)
        try:
            with self.opener.open(req) as resp:
                raw = resp.read()
                ctype = resp.headers.get("Content-Type", "")
                if "application/json" in ctype:
                    return resp.status, json.loads(raw.decode("utf-8"))
                return resp.status, raw
        except HTTPError as err:
            raw = err.read().decode("utf-8", errors="replace")
            try:
                body = json.loads(raw)
            except Exception:
                body = {"raw": raw}
            return err.code, body

    def _login(self, username, password):
        status, body = self._raw_req("POST", "/api/auth/login", {"username": username, "password": password})
        self.assertEqual(status, 200, f"Login failed for {username}: {body}")
        return body["token"]

    def _auth_hdr(self, token):
        return {"Authorization": f"Bearer {token}"}

    def _seed_one_item(self, token, record_id="P1A-ITEM-1"):
        status, res = self._raw_req(
            "POST",
            "/api/intake/single",
            {
                "schema": "service_case_feedback",
                "record_id": record_id,
                "customer_key": "CUST-P1A-1",
                "case_key": "CASE-P1A-1",
                "event_time": "2026-11-10T09:00:00",
                "text": "Báo giá ghi rõ từng mục, nhưng giao hàng trễ.",
            },
            headers=self._auth_hdr(token),
        )
        self.assertEqual(status, 201, f"Seed item failed: {res}")
        return res["created_items"][0]["id"]

    def _db_counts(self):
        with contextlib.closing(sqlite3.connect(self.db_path)) as conn:
            items = conn.execute("SELECT COUNT(*) FROM items WHERE is_deleted = 0").fetchone()[0]
            batches = conn.execute("SELECT COUNT(*) FROM batches").fetchone()[0]
            reports = conn.execute("SELECT id, status FROM reports ORDER BY id DESC").fetchall()
        return {"items": items, "batches": batches, "reports": reports}

    def _insert_expired_token(self, raw_token="expired-token-phase1a"):
        with contextlib.closing(sqlite3.connect(self.db_path)) as conn:
            conn.execute(
                """
                INSERT INTO sessions (token_hash, username, role, created_at, expires_at, revoked_at, revoked_reason)
                VALUES (?, 'analyst', 'analyst', '2020-01-01T00:00:00+00:00', '2020-01-02T00:00:00+00:00', '', '')
                """,
                (hash_token(raw_token),),
            )
            conn.commit()
        return raw_token

    # ── SEC-001: POST /api/intake/single requires authenticated session ──
    def test_sec001_intake_single_requires_auth_and_preserves_db_on_reject(self):
        admin_tok = self._login("admin", "admin123")
        rev_tok = self._login("reviewer", "reviewer123")
        ana_tok = self._login("analyst", "analyst123")

        # Create an active report to ensure rejected writes do not invalidate it
        rep_status, rep = self._raw_req(
            "POST", "/api/reports", {"title": "Active report", "notes": ""}, headers=self._auth_hdr(rev_tok)
        )
        self.assertEqual(rep_status, 201)
        before = self._db_counts()

        payload = {
            "schema": "service_case_feedback",
            "customer_key": "CUST-UNAUTH-1",
            "text": "Phản hồi thử nghiệm chưa đăng nhập.",
        }

        # Unauthenticated -> 401
        code, _ = self._raw_req("POST", "/api/intake/single", payload)
        self.assertEqual(code, 401)
        self.assertEqual(self._db_counts(), before)

        # Expired session -> 401
        exp_tok = self._insert_expired_token()
        code, _ = self._raw_req("POST", "/api/intake/single", payload, headers=self._auth_hdr(exp_tok))
        self.assertEqual(code, 401)
        self.assertEqual(self._db_counts(), before)

        # Authenticated roles (admin, reviewer, analyst) -> 201
        for idx, tok in enumerate((admin_tok, rev_tok, ana_tok), start=1):
            code, res = self._raw_req(
                "POST",
                "/api/intake/single",
                {**payload, "record_id": f"AUTH-OK-{idx}"},
                headers=self._auth_hdr(tok),
            )
            self.assertEqual(code, 201, f"Expected 201 for role #{idx}, got {res}")

    # ── SEC-002: POST /api/items/{id}/themes role & server-side validation ──
    def test_sec002_item_themes_rbac_and_taxonomy_validation(self):
        admin_tok = self._login("admin", "admin123")
        rev_tok = self._login("reviewer", "reviewer123")
        ana_tok = self._login("analyst", "analyst123")

        item_id = self._seed_one_item(admin_tok, record_id="SEC002-1")
        rep_code, _ = self._raw_req(
            "POST", "/api/reports", {"title": "R1", "notes": ""}, headers=self._auth_hdr(rev_tok)
        )
        self.assertEqual(rep_code, 201)

        with contextlib.closing(sqlite3.connect(self.db_path)) as conn:
            conn.row_factory = sqlite3.Row
            orig = dict(conn.execute("SELECT themes_json, sentiment_hint, review_status FROM items WHERE id = ?", (item_id,)).fetchone())
            orig_reports = conn.execute("SELECT id, status FROM reports ORDER BY id").fetchall()

        # Analyst -> 403, DB & report unchanged
        code, _ = self._raw_req(
            "POST",
            f"/api/items/{item_id}/themes",
            {"themes": ["quotation_clarity"], "sentiment_hint": "negative"},
            headers=self._auth_hdr(ana_tok),
        )
        self.assertEqual(code, 403)

        # Reviewer with invalid theme -> 400, DB & report unchanged
        code, _ = self._raw_req(
            "POST",
            f"/api/items/{item_id}/themes",
            {"themes": ["quotation_clarity", "made_up_theme"], "sentiment_hint": "negative"},
            headers=self._auth_hdr(rev_tok),
        )
        self.assertEqual(code, 400)

        # Admin with invalid sentiment_hint -> 400, DB & report unchanged
        code, _ = self._raw_req(
            "POST",
            f"/api/items/{item_id}/themes",
            {"themes": ["quotation_clarity"], "sentiment_hint": "super_bad"},
            headers=self._auth_hdr(admin_tok),
        )
        self.assertEqual(code, 400)

        # Admin with invalid aspect_sentiments key -> 400, DB & report unchanged
        code, _ = self._raw_req(
            "POST",
            f"/api/items/{item_id}/themes",
            {"themes": ["quotation_clarity"], "aspect_sentiments": {"made_up_theme": "negative"}},
            headers=self._auth_hdr(admin_tok),
        )
        self.assertEqual(code, 400)

        with contextlib.closing(sqlite3.connect(self.db_path)) as conn:
            conn.row_factory = sqlite3.Row
            after_err = dict(conn.execute("SELECT themes_json, sentiment_hint, review_status FROM items WHERE id = ?", (item_id,)).fetchone())
            after_reports = conn.execute("SELECT id, status FROM reports ORDER BY id").fetchall()
        self.assertEqual(after_err, orig)
        self.assertEqual(after_reports, orig_reports)

        # Reviewer valid update -> 200
        code, updated = self._raw_req(
            "POST",
            f"/api/items/{item_id}/themes",
            {
                "themes": ["quotation_clarity"],
                "sentiment_hint": "positive",
                "aspect_sentiments": {"quotation_clarity": "positive"},
                "reason": "valid override",
            },
            headers=self._auth_hdr(rev_tok),
        )
        self.assertEqual(code, 200)
        self.assertEqual(updated["themes"], ["quotation_clarity"])

    # ── SEC-003 & SEC-008: Report creation RBAC & export no auto-create ──
    def test_sec003_and_sec008_reports_rbac_and_export_404(self):
        admin_tok = self._login("admin", "admin123")
        rev_tok = self._login("reviewer", "reviewer123")
        ana_tok = self._login("analyst", "analyst123")

        # No reports yet -> GET /api/reports/export MUST return 404 and NOT create a draft
        for tok in (ana_tok, rev_tok, admin_tok):
            code, _ = self._raw_req("GET", "/api/reports/export?format=json", headers=self._auth_hdr(tok))
            self.assertEqual(code, 404)
        self.assertEqual(self.store.list_reports(role="admin"), [])

        # Analyst cannot create via POST /api/reports or POST /api/reports/generate -> 403
        for endpoint in ("/api/reports", "/api/reports/generate"):
            code, _ = self._raw_req("POST", endpoint, {"title": "Blocked", "notes": ""}, headers=self._auth_hdr(ana_tok))
            self.assertEqual(code, 403)
        self.assertEqual(self.store.list_reports(role="admin"), [])

        # Reviewer & Admin can create via both paths -> 201
        code, rep1 = self._raw_req("POST", "/api/reports", {"title": "Rev Report", "notes": ""}, headers=self._auth_hdr(rev_tok))
        self.assertEqual(code, 201)
        code, rep2 = self._raw_req("POST", "/api/reports/generate", {"title": "Admin Report", "notes": ""}, headers=self._auth_hdr(admin_tok))
        self.assertEqual(code, 201)

        # H5: Draft report can be exported by Reviewer/Admin (200), blocked for Analyst (403) until approved
        code, _ = self._raw_req(
            "GET", f"/api/reports/export?format=json&report_id={rep1['id']}", headers=self._auth_hdr(ana_tok)
        )
        self.assertEqual(code, 403)
        for tok in (rev_tok, admin_tok):
            code, exported = self._raw_req(
                "GET", f"/api/reports/export?format=json&report_id={rep1['id']}", headers=self._auth_hdr(tok)
            )
            self.assertEqual(code, 200)
            self.assertEqual(exported["title"], "Rev Report")

        # Approve rep1 -> Analyst can now export -> 200
        self._raw_req(
            "POST", f"/api/reports/{rep1['id']}/transition", {"status": "under_review"}, headers=self._auth_hdr(rev_tok)
        )
        self._raw_req(
            "POST",
            f"/api/reports/{rep1['id']}/transition",
            {"status": "approved", "notes": "Duyệt để phân tích viên xuất"},
            headers=self._auth_hdr(admin_tok),
        )
        code, exported = self._raw_req(
            "GET", f"/api/reports/export?format=json&report_id={rep1['id']}", headers=self._auth_hdr(ana_tok)
        )
        self.assertEqual(code, 200)
        self.assertEqual(exported["title"], "Rev Report")

    # ── SEC-004: Demo password disclosure & production guard ──
    def test_sec004_demo_accounts_no_password_and_production_guard(self):
        code, body = self._raw_req("GET", "/api/auth/demo-accounts")
        self.assertEqual(code, 200)
        for acct in body.get("accounts", []):
            self.assertNotIn("demo_password", acct)
            self.assertNotIn("password", acct)

        # Production mode forces demo off even if VOC_DEMO_ACCOUNTS_ENABLED=true
        with patch.dict(
            os.environ,
            {
                "VOC_ENV": "production",
                "VOC_DEMO_ACCOUNTS_ENABLED": "true",
                "VOC_SECRET_KEY": "a-very-strong-production-secret-key-1234",
            },
            clear=False,
        ):
            self.assertFalse(demo_accounts_enabled())
            code, _ = self._raw_req("POST", "/api/auth/demo-login", {"username": "admin"})
            self.assertIn(code, (403, 404))
            with self.assertRaises(RuntimeError):
                validate_production_security()

            # Fresh store in production must NOT seed demo users
            prod_db = Path(self.tmp.name) / "prod_no_demo.db"
            prod_store = VocStore(db_path=prod_db, config_dir=self.config_dir)
            with contextlib.closing(sqlite3.connect(prod_db)) as conn:
                user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            self.assertEqual(user_count, 0)
            del prod_store

        # Production with demo disabled but default weak password in env -> RuntimeError
        with patch.dict(
            os.environ,
            {
                "VOC_ENV": "production",
                "VOC_DEMO_ACCOUNTS_ENABLED": "false",
                "VOC_SECRET_KEY": "a-very-strong-production-secret-key-1234",
                "VOC_ADMIN_PASSWORD": "admin123",
            },
            clear=False,
        ):
            with self.assertRaises(RuntimeError):
                validate_production_security()

    # ── SEC-005: Admin/demo restrictions & lexicon test default use_ai=False ──
    def test_sec005_admin_and_demo_endpoints_and_lexicon_default(self):
        admin_tok = self._login("admin", "admin123")
        rev_tok = self._login("reviewer", "reviewer123")
        ana_tok = self._login("analyst", "analyst123")

        # POST /api/ai/config -> admin only
        for tok in (ana_tok, rev_tok):
            code, _ = self._raw_req("POST", "/api/ai/config", {"enabled": False}, headers=self._auth_hdr(tok))
            self.assertEqual(code, 403)
        code, _ = self._raw_req("POST", "/api/ai/config", {"enabled": False}, headers=self._auth_hdr(admin_tok))
        self.assertEqual(code, 200)

        # POST /api/sample/load -> admin only AND demo_accounts_enabled()
        for tok in (ana_tok, rev_tok):
            code, _ = self._raw_req("POST", "/api/sample/load", {}, headers=self._auth_hdr(tok))
            self.assertEqual(code, 403)
        with patch.dict(os.environ, {"VOC_DEMO_ACCOUNTS_ENABLED": "false"}, clear=False):
            code, _ = self._raw_req("POST", "/api/sample/load", {}, headers=self._auth_hdr(admin_tok))
            self.assertEqual(code, 403)
        with patch.dict(os.environ, {"VOC_DEMO_ACCOUNTS_ENABLED": "true"}, clear=False):
            code, _ = self._raw_req("POST", "/api/sample/load", {}, headers=self._auth_hdr(admin_tok))
            self.assertEqual(code, 201)

        # POST /api/lexicon/test -> default use_ai=False
        captured = {}
        from voc.web import app as web_app

        orig_fn = web_app.analyze_with_ai_fallback

        def spy_analyze(text, config_dir=None, use_ai=True):
            captured["use_ai"] = use_ai
            return orig_fn(text, config_dir=config_dir, use_ai=use_ai)

        with patch.object(web_app, "analyze_with_ai_fallback", side_effect=spy_analyze):
            code, _ = self._raw_req(
                "POST", "/api/lexicon/test", {"text": "Báo giá rõ ràng"}, headers=self._auth_hdr(rev_tok)
            )
            self.assertEqual(code, 200)
        self.assertIs(captured.get("use_ai"), False)

    # ── Preserved behaviors & BUS-006 check ──
    def test_preserved_action_and_analyst_csv_intake(self):
        rev_tok = self._login("reviewer", "reviewer123")
        ana_tok = self._login("analyst", "analyst123")

        # Analyst can create action (201)
        code, act = self._raw_req(
            "POST",
            "/api/actions",
            {"title": "Follow up delivery", "theme_name": "delivery_communication", "owner": "CSKH", "due_date": "2026-12-30"},
            headers=self._auth_hdr(ana_tok),
        )
        self.assertEqual(code, 201)

        # Analyst CANNOT change action status (403); Reviewer CAN (200)
        code, _ = self._raw_req(
            "POST",
            f"/api/actions/{act['id']}/status",
            {"status": "accepted", "reason": "Confirmed"},
            headers=self._auth_hdr(ana_tok),
        )
        self.assertEqual(code, 403)
        code, _ = self._raw_req(
            "POST",
            f"/api/actions/{act['id']}/status",
            {"status": "accepted", "reason": "Confirmed"},
            headers=self._auth_hdr(rev_tok),
        )
        self.assertEqual(code, 200)

        # Analyst CSV validate is now locked to Reviewer/Admin in Buoc 2 (A2)
        csv_header = (
            "record_id,record_version,source_system,event_time,extraction_time,import_time,"
            "channel,author_role,customer_key,case_key,text,access_label,product_id,site,case_status"
        )
        csv_row = "R1,1,crm,2026-11-10T09:00:00,2026-11-10T09:05:00,2026-11-10T09:10:00,email,customer,C1,K1,Báo giá rõ ràng,internal,P1,HCM,open"
        validate_payload = {
            "schema_name": "service_case_feedback",
            "csv_text": f"{csv_header}\n{csv_row}\n",
        }
        code, _ = self._raw_req(
            "POST",
            "/api/intake/validate",
            validate_payload,
            headers=self._auth_hdr(ana_tok),
        )
        self.assertEqual(code, 403)
        code, _ = self._raw_req(
            "POST",
            "/api/intake/validate",
            validate_payload,
            headers=self._auth_hdr(rev_tok),
        )
        self.assertEqual(code, 200)


if __name__ == "__main__":
    unittest.main()
