"""Multi-file CSV intake, Google Sheet sync and the manual-only T07 spam theme (ported from the Google Form branch)."""
import csv
import io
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

from voc.google_forms import convert_google_form_csv_text, extract_google_sheet_export_url, is_google_form_csv
from voc.rules import load_keyword_library, load_taxonomy
from voc.schemas import SCHEMAS
from voc.store import VocStore
from voc.web.app import create_server


def _service_csv(rows):
    cols = SCHEMAS["service_case_feedback"]
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=cols)
    writer.writeheader()
    for rid, text in rows:
        row = {c: "" for c in cols}
        row.update(
            {
                "record_id": rid,
                "record_version": "1",
                "source_system": "test",
                "event_time": "2026-12-01T09:00:00Z",
                "channel": "email",
                "author_role": "customer",
                "customer_key": "CUST-B1",
                "case_key": f"CASE-{rid}",
                "text": text,
                "access_label": "internal",
            }
        )
        writer.writerow(row)
    return buf.getvalue()


GOOGLE_FORM_CSV = (
    "Dấu thời gian,Mã khách hàng,Điểm,Ý kiến của bạn\n"
    "12/01/2026 10:15:00,CUST-GF1,3,Giao hàng trễ mà không ai báo trước.\n"
    "12/02/2026 11:00:00,CUST-GF2,9,Báo giá rõ ràng.\n"
)


class GoogleFormsModuleTests(unittest.TestCase):
    def test_detects_and_converts_google_form_export(self):
        self.assertTrue(is_google_form_csv(GOOGLE_FORM_CSV))
        self.assertFalse(is_google_form_csv(_service_csv([("R1", "x")])))
        out, n = convert_google_form_csv_text(GOOGLE_FORM_CSV, rating_scale="0-10")
        self.assertEqual(n, 2)
        rows = list(csv.DictReader(io.StringIO(out)))
        self.assertEqual(list(rows[0].keys()), SCHEMAS["survey_response"])
        self.assertTrue(rows[0]["record_id"].startswith("GF_"))
        self.assertEqual(rows[0]["event_time"], "2026-12-01T10:15:00Z")
        # Same input gives the same ids, so re-importing a sheet does not duplicate records.
        again, _ = convert_google_form_csv_text(GOOGLE_FORM_CSV, rating_scale="0-10")
        self.assertEqual([r["record_id"] for r in rows], [r["record_id"] for r in csv.DictReader(io.StringIO(again))])

    def test_sheet_url_only_allows_google_docs(self):
        url = extract_google_sheet_export_url("https://docs.google.com/spreadsheets/d/AbC_123/edit#gid=42")
        self.assertEqual(url, "https://docs.google.com/spreadsheets/d/AbC_123/export?format=csv&gid=42")
        for bad in ("http://docs.google.com/spreadsheets/d/x", "https://evil.example/spreadsheets/d/x", "https://docs.google.com/forms/d/x", ""):
            with self.assertRaises(ValueError):
                extract_google_sheet_export_url(bad)


class SpamThemeTests(unittest.TestCase):
    def test_t07_is_in_taxonomy_but_never_auto_assigned(self):
        config_dir = Path(__file__).resolve().parents[1] / "configs"
        themes = {t["theme_name"]: t for t in load_taxonomy(config_dir)}
        self.assertEqual(themes["spam"]["mode"], "manual_only")
        self.assertEqual(themes["response_time"]["mode"], "auto")
        self.assertNotIn("spam", load_keyword_library(config_dir)["theme_keywords"])


class IntakeBundleApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "bundle.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        shutil.copytree(Path(__file__).resolve().parents[1] / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.base_url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.tokens = {
            "analyst": self._login("analyst", "analyst123"),
            "reviewer": self._login("reviewer", "reviewer123"),
            "admin": self._login("admin", "admin123"),
        }

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.tmp.cleanup()

    def _req(self, method, path, payload=None, role=None):
        hdrs = {}
        if role:
            hdrs["Authorization"] = f"Bearer {self.tokens[role]}"
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            hdrs["Content-Type"] = "application/json"
        req = Request(f"{self.base_url}{path}", data=data, headers=hdrs, method=method)
        try:
            with self.opener.open(req) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def _login(self, username, password):
        code, body = self._req("POST", "/api/auth/login", {"username": username, "password": password})
        self.assertEqual(code, 200)
        return body["token"]

    def _raw_count(self):
        conn = sqlite3.connect(self.db_path)
        try:
            return conn.execute("SELECT COUNT(*) FROM raw_records").fetchone()[0]
        finally:
            conn.close()

    def test_bundle_auto_detects_schemas_and_converts_google_form(self):
        files = [
            {"filename": "phieu-dich-vu.csv", "schema": "auto", "csv_text": _service_csv([("B-1", "Báo giá rõ ràng."), ("B-2", "Chờ quá lâu.")])},
            {"filename": "google-form.csv", "csv_text": GOOGLE_FORM_CSV, "rating_scale": "0-10"},
        ]
        code, body = self._req("POST", "/api/intake/csv-bundle", {"files": files}, role="reviewer")
        self.assertEqual(code, 201, body)
        self.assertEqual(body["uploaded"], 2)
        self.assertEqual([r["schema"] for r in body["results"]], ["service_case_feedback", "survey_response"])
        self.assertEqual(body["summary"]["accepted"], 4)

    def test_bundle_is_checked_before_anything_is_written(self):
        files = [
            {"filename": "ok.csv", "csv_text": _service_csv([("C-1", "Báo giá rõ ràng.")])},
            {"filename": "sai-cot.csv", "csv_text": "foo,bar\n1,2\n"},
        ]
        before = self._raw_count()
        code, body = self._req("POST", "/api/intake/csv-bundle", {"files": files}, role="admin")
        self.assertEqual(code, 400)
        self.assertIn("sai-cot.csv", body["error"])
        self.assertEqual(self._raw_count(), before)

    def test_bundle_and_sheet_sync_are_closed_to_analyst(self):
        payload = {"files": [{"csv_text": _service_csv([("D-1", "x")])}]}
        self.assertEqual(self._req("POST", "/api/intake/csv-bundle", payload, role="analyst")[0], 403)
        self.assertEqual(self._req("POST", "/api/intake/csv-bundle", payload)[0], 401)
        self.assertEqual(self._req("POST", "/api/intake/google-sheet", {"sheet_url": "x"}, role="analyst")[0], 403)

    def test_bundle_limits_file_count(self):
        files = [{"csv_text": _service_csv([(f"E-{i}", "x")])} for i in range(21)]
        self.assertEqual(self._req("POST", "/api/intake/csv-bundle", {"files": files}, role="admin")[0], 400)

    def test_single_csv_accepts_auto_schema(self):
        code, body = self._req("POST", "/api/intake/csv", {"schema": "auto", "csv_text": GOOGLE_FORM_CSV}, role="reviewer")
        self.assertEqual(code, 201, body)
        self.assertEqual(body["schema"], "survey_response")

    def test_google_sheet_sync_is_off_by_default(self):
        with patch.dict(os.environ, {"VOC_GOOGLE_SHEET_SYNC_ENABLED": "false"}):
            with patch("voc.web.app.fetch_google_sheet_csv") as fetch:
                code, body = self._req("POST", "/api/intake/google-sheet", {"sheet_url": "https://docs.google.com/spreadsheets/d/X/edit"}, role="admin")
        self.assertEqual(code, 403)
        fetch.assert_not_called()

    def test_google_sheet_sync_when_enabled(self):
        fake = (GOOGLE_FORM_CSV, "https://docs.google.com/spreadsheets/d/X/export?format=csv")
        with patch.dict(os.environ, {"VOC_GOOGLE_SHEET_SYNC_ENABLED": "true", "VOC_ALLOW_EXTERNAL_CALLS": "true"}):
            with patch("voc.web.app.fetch_google_sheet_csv", return_value=fake) as fetch:
                code, body = self._req(
                    "POST", "/api/intake/google-sheet",
                    {"sheet_url": "https://docs.google.com/spreadsheets/d/X/edit", "rating_scale": "0-10"},
                    role="reviewer",
                )
        self.assertEqual(code, 201, body)
        fetch.assert_called_once()
        self.assertEqual(body["schema"], "survey_response")
        self.assertEqual(body["manifest"]["accepted"], 2)

    def test_reviewer_can_mark_item_as_spam(self):
        code, res = self._req(
            "POST", "/api/intake/single",
            {"schema": "service_case_feedback", "record_id": "SPAM-1", "text": "Vay vốn lãi suất 0%, liên hệ ngay!"},
            role="admin",
        )
        self.assertEqual(code, 201)
        item_id = res["created_items"][0]["id"]
        self.assertNotIn("spam", res["created_items"][0].get("themes") or [])
        code, body = self._req("POST", f"/api/items/{item_id}/themes", {"themes": ["spam"], "sentiment_hint": "neutral", "reason": "tin rác"}, role="reviewer")
        self.assertEqual(code, 200, body)


if __name__ == "__main__":
    unittest.main()
