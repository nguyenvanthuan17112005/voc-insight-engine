"""QA-001: Role-based access control matrix & API-001 error handling tests."""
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

from voc.store import VocStore
from voc.web.app import create_server


class RbacMatrixTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "rbac_matrix.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        shutil.copytree(Path(__file__).resolve().parents[1] / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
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
        # Seed one item so /api/items/{id}/themes has a valid target
        code, res = self._req(
            "POST",
            "/api/intake/single",
            {
                "schema": "service_case_feedback",
                "record_id": "MTX-SEED-1",
                "customer_key": "CUST-MTX-1",
                "case_key": "CASE-MTX-1",
                "event_time": "2026-11-10T09:00:00",
                "text": "Báo giá rõ ràng.",
            },
            role="admin",
        )
        self.assertEqual(code, 201)
        self.item_id = res["created_items"][0]["id"]

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.tmp.cleanup()

    def _req(self, method, path, payload=None, role="anonymous"):
        hdrs = {}
        tok = self.tokens.get(role) if hasattr(self, "tokens") else None
        if tok:
            hdrs["Authorization"] = f"Bearer {tok}"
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
                return err.code, json.loads(raw)
            except Exception:
                return err.code, {"raw": raw}

    def _login(self, username, password):
        code, body = self._req("POST", "/api/auth/login", {"username": username, "password": password})
        self.assertEqual(code, 200)
        return body["token"]

    def test_role_endpoint_matrix(self):
        matrix = [
            # (method, path, payload, {role: expected_http_status})
            (
                "POST",
                "/api/intake/single",
                {"schema": "service_case_feedback", "customer_key": "C1", "text": "Giao hàng đúng hẹn."},
                {"anonymous": 401, "analyst": 201, "reviewer": 201, "admin": 201},
            ),
            (
                "POST",
                f"/api/items/{self.item_id}/themes",
                {"themes": ["quotation_clarity"], "sentiment_hint": "positive", "reason": "matrix"},
                {"anonymous": 401, "analyst": 403, "reviewer": 200, "admin": 200},
            ),
            (
                "POST",
                f"/api/items/{self.item_id}/themes",
                {"themes": ["unknown_theme_xyz"], "sentiment_hint": "positive"},
                {"anonymous": 401, "analyst": 403, "reviewer": 400, "admin": 400},
            ),
            (
                "GET",
                "/api/reports/export?format=json",
                None,
                {"anonymous": 401, "analyst": 404, "reviewer": 404, "admin": 404},
            ),
            (
                "POST",
                "/api/reports",
                {"title": "Matrix Report", "notes": ""},
                {"anonymous": 401, "analyst": 403, "reviewer": 201, "admin": 201},
            ),
            (
                "POST",
                "/api/reports/generate",
                {"title": "Matrix Report 2", "notes": ""},
                {"anonymous": 401, "analyst": 403, "reviewer": 201, "admin": 201},
            ),
            (
                "POST",
                "/api/ai/config",
                {"enabled": False},
                {"anonymous": 401, "analyst": 403, "reviewer": 403, "admin": 200},
            ),
            (
                "POST",
                "/api/sample/load",
                {},
                {"anonymous": 401, "analyst": 403, "reviewer": 403, "admin": 201},
            ),
            (
                "POST",
                "/api/actions",
                {"title": "Matrix Action", "theme_name": "quotation_clarity", "owner": "CSKH", "due_date": "2026-12-30"},
                {"anonymous": 401, "analyst": 201, "reviewer": 201, "admin": 201},
            ),
        ]
        for method, path, payload, expected in matrix:
            for role, exp_code in expected.items():
                with self.subTest(method=method, path=path, role=role):
                    code, body = self._req(method, path, payload, role=role)
                    self.assertEqual(code, exp_code, f"{method} {path} as {role}: got {code} {body}")

    def test_sec001_public_intake_flag_cannot_overwrite_existing_record_version(self):
        with patch.dict(os.environ, {"VOC_PUBLIC_INTAKE_ENABLED": "true"}, clear=False):
            code, res = self._req(
                "POST",
                "/api/intake/single",
                {
                    "schema": "service_case_feedback",
                    "record_id": "MTX-SEED-1",
                    "record_version": 999,
                    "customer_key": "SPOOF-CUST",
                    "extraction_time": "2099-01-01T00:00:00",
                    "text": "Phản hồi từ cổng khách hàng.",
                },
                role="anonymous",
            )
            self.assertEqual(code, 201)
            created = res["created_items"][0]
            self.assertTrue(created["record_id"].startswith("PUB-"))
            self.assertEqual(str(created["record_version"]), "1")
            self.assertEqual(created["customer_key"], "")

        with contextlib.closing(sqlite3.connect(self.db_path)) as conn:
            orig_latest = conn.execute(
                "SELECT is_latest_version, record_version FROM items WHERE record_id = 'MTX-SEED-1'"
            ).fetchall()
        self.assertEqual(len(orig_latest), 1)
        self.assertEqual(orig_latest[0][0], 1)
        self.assertEqual(str(orig_latest[0][1]), "1")

    def test_api001_do_get_unexpected_exception_returns_500_json(self):
        with patch.object(self.store, "get_summary", side_effect=RuntimeError("boom-secret-detail")):
            code, body = self._req("GET", "/api/summary", role="admin")
        self.assertEqual(code, 500)
        self.assertIn("error", body)
        self.assertNotIn("boom-secret-detail", body["error"])


if __name__ == "__main__":
    unittest.main()
