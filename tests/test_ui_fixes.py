"""Regression unit tests for UI/UX & API adapter fixes."""

from __future__ import annotations

import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.ai import answer_copilot_safe
from voc.store import VocStore
from voc.web import adapters
from voc.web.app import create_server


class UiFixesRegressionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "ui_fixes.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        self.config_dir.mkdir(parents=True, exist_ok=True)
        src_configs = Path(__file__).resolve().parents[1] / "configs"
        for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
            (self.config_dir / fname).write_text(
                (src_configs / fname).read_text(encoding="utf-8"), encoding="utf-8"
            )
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
        self.tmp.cleanup()

    def _post_json(self, path: str, payload: dict):
        req = Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with self.opener.open(req, timeout=10) as resp:
                return resp.status, dict(resp.headers), json.loads(resp.read().decode("utf-8"))
        except HTTPError as err:
            return err.code, dict(err.headers), json.loads(err.read().decode("utf-8"))

    def test_demo_login_development_and_production_guards(self):
        # Succeeds in development for all 3 roles + sets HttpOnly cookie
        for uname, expected_role in [
            ("administrator", "administrator"),
            ("reviewer", "reviewer"),
            ("analyst", "analyst"),
        ]:
            status, headers, data = self._post_json("/api/auth/demo-login", {"username": uname})
            self.assertEqual(status, 200)
            self.assertEqual(data["role"], expected_role)
            self.assertTrue(data["token"])
            cookie_hdr = headers.get("Set-Cookie") or headers.get("set-cookie") or ""
            self.assertIn("HttpOnly", cookie_hdr)

        # Rejects unknown username
        status, _, _ = self._post_json("/api/auth/demo-login", {"username": "stranger"})
        self.assertEqual(status, 401)

        # Returns 404 when VOC_ENV=production
        with patch.dict(os.environ, {"VOC_ENV": "production"}):
            status, _, _ = self._post_json("/api/auth/demo-login", {"username": "administrator"})
            self.assertEqual(status, 404)

        # Returns 404 when VOC_DEMO_ACCOUNTS_ENABLED=false
        with patch.dict(os.environ, {"VOC_ENV": "development", "VOC_DEMO_ACCOUNTS_ENABLED": "false"}):
            status, _, _ = self._post_json("/api/auth/demo-login", {"username": "administrator"})
            self.assertEqual(status, 404)

    def test_overview_review_intake_and_copilot_consistency(self):
        csv_text = (
            "record_id,record_version,source_system,event_time,extraction_time,import_time,channel,author_role,customer_key,case_key,text,rating,access_label,product_id,site,case_status\n"
            "R1,1,synthetic_pilot,2026-11-10T09:00:00Z,2026-11-11T00:00:00Z,2026-11-11T00:00:00Z,ticket,customer,C1,CASE1,Phản hồi chậm quá 3 ngày chưa có kỹ thuật viên liên hệ.,,internal,ABB-ACS580,HN,open\n"
            "R2,1,synthetic_pilot,2026-11-10T10:00:00Z,2026-11-11T00:00:00Z,2026-11-11T00:00:00Z,ticket,customer,C2,CASE2,Phản hồi chậm khi motor quá nhiệt và có mùi khét nhẹ cần kiểm tra gấp.,,internal,ABB-M3BP,HP,open\n"
            "R3,1,synthetic_pilot,2026-11-10T11:00:00Z,2026-11-11T00:00:00Z,2026-11-11T00:00:00Z,ticket,customer,C3,CASE3,Trả lời chậm trễ làm ảnh hưởng tiến độ bảo trì.,,internal,ABB-ACS580,HN,open\n"
            "R4,1,synthetic_pilot,2026-11-10T12:00:00Z,2026-11-11T00:00:00Z,2026-11-11T00:00:00Z,ticket,customer,C4,CASE4,Chờ phản hồi từ bộ phận hỗ trợ rất lâu.,,internal,ABB-ACS580,HN,open\n"
            "R5,1,synthetic_pilot,2026-11-10T13:00:00Z,2026-11-11T00:00:00Z,2026-11-11T00:00:00Z,ticket,customer,C5,CASE5,Báo giá rõ ràng nhưng phản hồi hơi chậm.,,internal,ABB-ACS580,HN,open\n"
            "R6,1,synthetic_pilot,2026-11-10T14:00:00Z,2026-11-11T00:00:00Z,2026-11-11T00:00:00Z,ticket,customer,C6,CASE6,,,internal,ABB-M3BP,HP,open\n"
        )
        self.store.ingest_csv_text(csv_text, schema_name="service_case_feedback", source_name="ui_fix_test.csv", actor="administrator")

        ov = adapters.build_overview_payload(self.store, "administrator")
        rq = adapters.build_review_queue_payload(self.store, "administrator", {})
        intake = adapters.build_intake_payload(self.store, "administrator")
        copilot = answer_copilot_safe(self.store, role="administrator", question="Tổng quan số lượng phản hồi và ưu tiên")

        # Bug #5a + BUS-002: Overview needs_review matches Review Queue total_matching, and unreviewed_items == 5
        self.assertEqual(ov["units"]["needs_review_items"], rq["total_matching"])
        self.assertEqual(ov["units"]["unreviewed_items"], rq["unreviewed_total"])
        self.assertEqual(ov["units"]["unreviewed_items"], 5)

        # Bug #3: Intake reconciliation & quarantine_rows populated
        self.assertEqual(intake["quarantine_count"], 1)
        self.assertEqual(len(intake["quarantine_rows"]), 1)
        self.assertEqual(intake["coverage"]["reconciliation"][0]["rows_expected"], 6)
        self.assertEqual(intake["coverage"]["reconciliation"][0]["rows_accepted"], 5)
        self.assertEqual(intake["coverage"]["reconciliation"][0]["rows_quarantined"], 1)

        # The progress strip on the import screen uses the same counts as the overview and the review queue.
        pipe = intake["pipeline"]
        self.assertEqual((pipe["received"], pipe["valid"], pipe["errors"]), (6, 5, 1))
        self.assertEqual(pipe["usable"] + pipe["spam"], pipe["valid"])
        self.assertEqual(pipe["usable"], ov["units"]["item_count"])
        self.assertEqual(pipe["needs_review"], rq["total_matching"])
        self.assertEqual(pipe["reviewed"], ov["units"]["reviewed_items"])

        # Bug #4 / A1: Copilot priority count and Vietnamese theme labels/counts match overview
        self.assertEqual(copilot["grounded_metrics"]["priority_items"], ov["units"]["priority_flagged_items"])
        self.assertEqual(copilot["grounded_metrics"]["priority_flagged_items"], ov["units"]["priority_flagged_items"])
        self.assertEqual(copilot["grounded_metrics"]["priority_flagged_items"], 1)
        self.assertIn("Chưa có dữ liệu", copilot["answer"])
        visible_ov_themes = sorted([t for t in ov["themes"] if not t["suppressed"] and (t.get("item_count") or 0) > 0], key=lambda x: -x["item_count"])
        self.assertTrue(len(visible_ov_themes) >= 1)
        top_theme = visible_ov_themes[0]
        self.assertIn(f"{top_theme['theme_label']} ({top_theme['item_count']} phản hồi)", copilot["answer"])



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
