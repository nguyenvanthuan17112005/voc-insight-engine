"""P0 fixes of the 2026-12-23 audit: double import, write lock during analysis, one-click reset."""
from concurrent.futures import ThreadPoolExecutor
import os
from pathlib import Path
import sqlite3
import threading
import time
from unittest import mock

from tests.test_review_decision_labels import ReviewApiCase
from voc import store as store_module
from voc.schemas import SCHEMAS

SCHEMA = "service_case_feedback"


def _rows(prefix, n):
    base = {k: "" for k in SCHEMAS[SCHEMA]}
    return [
        {**base, "record_id": f"{prefix}{i}", "record_version": "1", "access_label": "internal", "channel": "email",
         "author_role": "customer", "event_time": "2026-11-01", "text": f"Giao hàng trễ {i} ngày"}
        for i in range(n)
    ]


class AuditP0Tests(ReviewApiCase):
    def test_same_file_imported_twice_at_once_is_stored_once(self):
        both_analyzed = threading.Barrier(2, timeout=20)
        real = self.store._precompute_ingest

        def wait_for_other(manifest):
            result = real(manifest)
            both_analyzed.wait()  # both imports have now seen every row as new
            return result

        with mock.patch.object(self.store, "_precompute_ingest", wait_for_other), ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda _: self.store.ingest_rows(_rows("DUP", 20), SCHEMA)["manifest"], range(2)))
        self.assertEqual(sorted(r["accepted"] for r in results), [0, 20])
        self.assertEqual(sorted(r["duplicate_retries"] for r in results), [0, 20])
        stored = [i["record_id"] for i in self.store.list_items(role="admin") if i["record_id"].startswith("DUP")]
        self.assertEqual(len(stored), 20)

    def test_database_itself_refuses_a_second_copy(self):
        self.store.ingest_rows(_rows("ONE", 1), SCHEMA)
        with self.assertRaises(sqlite3.IntegrityError), self.store._connect() as conn:
            cols = ",".join(r["name"] for r in conn.execute("PRAGMA table_info(items)") if r["name"] != "id")
            conn.execute(f"INSERT INTO items ({cols}) SELECT {cols} FROM items WHERE record_id = 'ONE0'")

    def test_others_can_write_while_text_is_analyzed(self):
        analyzing, go_on = threading.Event(), threading.Event()
        real = store_module.analyze_with_ai_fallback

        def slow(*args, **kwargs):
            analyzing.set()
            go_on.wait(20)
            return real(*args, **kwargs)

        with mock.patch.object(store_module, "analyze_with_ai_fallback", slow):
            worker = threading.Thread(target=self.store.ingest_rows, args=(_rows("SLOW", 2), SCHEMA))
            worker.start()
            self.assertTrue(analyzing.wait(10))
            started = time.time()
            self.store.audit("admin", "admin", "test.write", "x", "1", 200)
            self.assertLess(time.time() - started, 2)
            go_on.set()
            worker.join()

    def test_busy_database_answers_503(self):
        with mock.patch.object(self.store, "update_review", side_effect=sqlite3.OperationalError("database is locked")):
            code, body = self._req("POST", "/api/review/decision", {"item_id": self.item_id, "decision": "approved"}, role="reviewer")
        self.assertEqual(code, 503)
        self.assertIn("thử lại", body["error"])

    def test_reset_needs_confirmation_and_makes_a_backup(self):
        self.store.ingest_rows(_rows("GONE", 1), SCHEMA)
        self.store.apply_tombstones(["GONE0"], reason="khách yêu cầu", actor="admin")
        for payload in ({}, {"confirm": "xoa"}):
            self.assertEqual(self._req("POST", "/api/reset", payload, role="admin")[0], 400)
        with mock.patch.dict(os.environ, {"VOC_ENV": "production"}):
            self.assertEqual(self._req("POST", "/api/reset", {"confirm": "XOA"}, role="admin")[0], 403)
        with mock.patch("voc.web.routes.admin.create_backup", side_effect=OSError("disk full")):
            self.assertEqual(self._req("POST", "/api/reset", {"confirm": "XOA"}, role="admin")[0], 500)
        before = len(self.store.list_items(role="admin"))
        self.assertGreater(before, 0)

        code, body = self._req("POST", "/api/reset", {"confirm": "XOA"}, role="admin")
        self.assertEqual(code, 200)
        self.assertEqual(self.store.list_items(role="admin"), [])
        backup = store_module.VocStore(db_path=Path(body["backup_db_path"]), config_dir=self.store.config_dir)
        self.assertEqual(len(backup.list_items(role="admin")), before)
        again = self.store.ingest_rows(_rows("GONE", 1), SCHEMA)["manifest"]
        self.assertEqual((again["accepted"], again["reasons"]), (0, {"tombstoned_record": 1}))


if __name__ == "__main__":
    import unittest

    unittest.main()
