"""Regression tests for the three bugs found in the QA pass of 2026-12-11 (docs/evidence/qa-2026-12-11.md).

L1  Themes view crashed on suppressed themes (sentiment_breakdown is null); the copilot chart read it too.
L2  The "administrator" demo account got 403 on seven admin/reviewer endpoints (raw role check).
L3  CSV intake from the React view: /api/intake/validate and /api/intake/ingest could not process csv_text.
"""

from __future__ import annotations

import json
from contextlib import closing
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.store import VocStore
from voc.web.app import create_server

ROOT = Path(__file__).resolve().parents[1]
SAMPLE_CSV = ROOT / "data" / "sample" / "service_case_feedback.csv"


class QaFixTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        tmp = Path(self.tmp.name)
        self.config_dir = tmp / "configs"
        self.config_dir.mkdir(parents=True, exist_ok=True)
        for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
            (self.config_dir / fname).write_text((ROOT / "configs" / fname).read_text(encoding="utf-8"), encoding="utf-8")
        self.db_path = tmp / "qa_fixes.db"
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.base_url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.tokens = {
            "administrator": self._login("administrator", "admin123"),
            "reviewer": self._login("reviewer", "reviewer123"),
            "analyst": self._login("analyst", "analyst123"),
        }
        self.csv_text = SAMPLE_CSV.read_text(encoding="utf-8-sig")

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.tmp.cleanup()

    def _login(self, username, password):
        status, body = self._call("POST", "/api/auth/login", payload={"username": username, "password": password})
        self.assertEqual(status, 200, body)
        return body["token"]

    def _call(self, method, path, role=None, payload=None):
        headers = {}
        if role:
            headers["Authorization"] = f"Bearer {self.tokens[role]}"
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        try:
            with self.opener.open(Request(self.base_url + path, data=data, headers=headers, method=method)) as resp:
                return resp.status, json.loads(resp.read() or b"{}")
        except HTTPError as exc:
            return exc.code, json.loads(exc.read() or b"{}")

    def _item_count(self):
        with closing(sqlite3.connect(self.db_path)) as conn:
            return conn.execute("SELECT COUNT(*) FROM items").fetchone()[0]

    # ---- L2: administrator account -------------------------------------------------

    def test_administrator_account_is_not_forbidden_on_admin_endpoints(self):
        self.store.ingest_csv_text(self.csv_text, "service_case_feedback", source_name="t.csv")
        with closing(sqlite3.connect(self.db_path)) as conn:
            item_id = conn.execute("SELECT id FROM items WHERE is_deleted = 0 LIMIT 1").fetchone()[0]

        status, body = self._call("POST", f"/api/items/{item_id}/review", "administrator",
                                  {"review_status": "approved", "review_note": "admin check"})
        self.assertEqual(status, 200, body)
        status, body = self._call("POST", "/api/ai/config", "administrator", {"enabled": False})
        self.assertEqual(status, 200, body)
        status, body = self._call("GET", "/api/lexicon", "administrator")
        self.assertEqual(status, 200, body)
        status, body = self._call("POST", "/api/lexicon", "administrator", body)
        self.assertEqual(status, 200, body)

        # These reject an empty request with 400, but must not refuse the administrator with 403.
        for path, payload in (("/api/tombstones", {"record_ids": [], "reason": "x"}),
                              ("/api/groups", {"item_ids": [], "reason": "x"})):
            status, body = self._call("POST", path, "administrator", payload)
            self.assertNotEqual(status, 403, f"{path}: {body}")

    def test_analyst_still_forbidden_on_admin_endpoints(self):
        for path, payload in (("/api/ai/config", {"enabled": False}),
                              ("/api/tombstones", {"record_ids": ["X"], "reason": "x"}),
                              ("/api/reset", {})):
            status, _ = self._call("POST", path, "analyst", payload)
            self.assertEqual(status, 403, path)

    # ---- L3: CSV intake from the React view ----------------------------------------

    def test_validate_csv_text_is_a_dry_run(self):
        before = self._item_count()
        status, body = self._call("POST", "/api/intake/validate", "reviewer",
                                  {"schema_name": "service_case_feedback", "csv_text": self.csv_text, "filename": "s.csv"})
        self.assertEqual(status, 200, body)
        expected_rows = len(self.csv_text.strip().splitlines()) - 1
        self.assertEqual(body["report"]["received"], expected_rows)
        self.assertTrue(body["reconciled"])
        self.assertEqual(self._item_count(), before, "validate must not write items")

    def test_validate_auto_detects_the_source(self):
        before = self._item_count()
        status, body = self._call("POST", "/api/intake/validate", "reviewer",
                                  {"schema_name": "auto", "csv_text": self.csv_text, "filename": "s.csv"})
        self.assertEqual(status, 200, body)
        self.assertEqual(body["schema"], "service_case_feedback")
        self.assertEqual(self._item_count(), before, "validate must not write items")
        status, body = self._call("POST", "/api/intake/validate", "reviewer",
                                  {"schema_name": "auto", "csv_text": "a,b\n1,2\n", "filename": "la.csv"})
        self.assertEqual(status, 400)
        self.assertIn("la.csv", body.get("error", ""))

    def test_validate_reports_missing_columns(self):
        status, body = self._call("POST", "/api/intake/validate", "reviewer",
                                  {"schema_name": "service_case_feedback", "csv_text": "record_id,text\nA,xin chao\n"})
        self.assertEqual(status, 400)
        self.assertIn("Thiếu cột", body.get("error", ""))

    def test_ingest_csv_text_writes_items_and_returns_report(self):
        before = self._item_count()
        status, body = self._call("POST", "/api/intake/ingest", "reviewer",
                                  {"schema_name": "service_case_feedback", "csv_text": self.csv_text, "filename": "s.csv"})
        self.assertEqual(status, 201, body)
        self.assertGreater(body["report"]["accepted"], 0)
        self.assertEqual(body["schema"], "service_case_feedback")
        self.assertGreater(self._item_count(), before)

    # ---- L1: suppressed themes in the copilot chart ---------------------------------

    def test_copilot_chart_survives_suppressed_themes(self):
        # A single CSV gives fewer than 5 customers per theme, so themes come back suppressed for analysts.
        self.store.ingest_csv_text(self.csv_text, "service_case_feedback", source_name="t.csv")
        status, overview = self._call("GET", "/api/overview", "analyst")
        self.assertEqual(status, 200, overview)
        metrics = overview.get("theme_metrics") or []
        self.assertTrue(any(m.get("sentiment_breakdown") is None for m in metrics),
                        "fixture should produce at least one suppressed theme")
        status, body = self._call("POST", "/api/copilot/ask", "analyst", {"question": "Vẽ biểu đồ chủ đề"})
        self.assertEqual(status, 200, body)



# Trợ lý có thể dùng mô hình Ollama nếu máy đang chạy Ollama; các test này kiểm tra câu trả lời
# theo mẫu nên tắt mô hình cục bộ để kết quả không phụ thuộc máy chạy test.
_LOCAL_LLM_OFF = None


def setUpModule():
    global _LOCAL_LLM_OFF
    from unittest import mock as _mock

    _LOCAL_LLM_OFF = _mock.patch.dict("os.environ", {"VOC_LOCAL_LLM": "off"})
    _LOCAL_LLM_OFF.start()


def tearDownModule():
    if _LOCAL_LLM_OFF is not None:
        _LOCAL_LLM_OFF.stop()

if __name__ == "__main__":
    unittest.main()
