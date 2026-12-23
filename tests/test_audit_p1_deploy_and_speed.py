"""P1 fixes of the 2026-12-23 audit: edit conflicts, safe files, headers, lighter reads, and safe deployment."""
import base64
import gzip
import hashlib
import http.client
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import unittest
from unittest import mock

from tests.test_review_decision_labels import ReviewApiCase
from voc import ai_client, auth, cli, fileio, rules
from voc.schemas import SCHEMAS
from voc.store import VocStore
from voc.web import adapters
from voc.web import app as app_module

SCHEMA = "service_case_feedback"
PRODUCTION = {
    "VOC_ENV": "production", "VOC_SECRET_KEY": "k" * 32, "VOC_ADMIN_PASSWORD": "test-admin-pass",
    "VOC_REVIEWER_PASSWORD": "test-reviewer-pass", "VOC_ANALYST_PASSWORD": "test-analyst-pass",
}


def _rows(*texts, **extra):
    return [
        {c: "" for c in SCHEMAS[SCHEMA]}
        | {"record_id": f"R{i}", "record_version": "1", "text": t, "author_role": "customer", "customer_key": f"K{i}"}
        | extra
        for i, t in enumerate(texts, start=1)
    ]


class StoreCase(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)


class LabelConflictTests(ReviewApiCase):
    def setUp(self):
        super().setUp()
        self.store.ingest_rows(_rows("Báo giá rõ ràng nhưng giao hàng chậm"), SCHEMA)
        self.item = self.store.find_accepted_item("R1", role="admin")

    def _decide(self, **body):
        return self._req("POST", "/api/review/decision", {"item_id": self.item["id"], "reason": "kiểm tra", **body}, role="reviewer")

    def test_second_editor_is_told_instead_of_overwriting(self):
        opened = self.item["label_version"]
        code, first = self._decide(themes=["response_time"], sentiment_hint="negative", label_version=opened)
        self.assertEqual(code, 200)
        for body in ({"themes": ["quotation_clarity"]}, {"decision": "rejected"}):
            code, answer = self._decide(label_version=opened, **body)
            self.assertEqual(code, 409, answer)
            self.assertIn("người khác", answer["error"])
        now = self.store.find_accepted_item("R1", role="admin")
        self.assertEqual((now["themes"], now["review_status"]), (["response_time"], "approved"))
        code, _ = self._decide(themes=["quotation_clarity"], label_version=first["label_version"])
        self.assertEqual(code, 200)

    def test_queue_and_explorer_send_the_version(self):
        for payload in (
            adapters.build_review_queue_payload(self.store, "reviewer", {"record": ["R1"]}),
            adapters.build_explorer_payload(self.store, "reviewer", {}),
        ):
            self.assertEqual(payload["items"][0]["label_version"], self.item["label_version"])

    def test_two_simultaneous_edits_save_once(self):
        codes, gate = [], threading.Barrier(2)

        def edit(theme):
            gate.wait()
            codes.append(self._decide(themes=[theme], label_version=self.item["label_version"])[0])

        threads = [threading.Thread(target=edit, args=(t,)) for t in ("response_time", "quotation_clarity")]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(sorted(codes), [200, 409])


class SafeFileTests(StoreCase):
    def test_broken_config_falls_back_and_can_be_saved_again(self):
        path = self.dir / "ai_config.json"
        path.write_text('{"enabled": true, "loc', encoding="utf-8")
        with self.assertLogs(level="WARNING"):
            self.assertFalse(ai_client.load_ai_config(self.dir)["enabled"])
        self.assertEqual(ai_client.analyze_with_ai_fallback("Báo giá rõ ràng", self.dir)["themes"], ["quotation_clarity"])
        ai_client.save_ai_config({"local_model_enabled": True}, self.dir)
        self.assertTrue(json.loads(path.read_text(encoding="utf-8"))["local_model_enabled"])

    def test_broken_keyword_library_falls_back(self):
        (self.dir / "keyword_library.json").write_text("{", encoding="utf-8")
        with self.assertLogs(level="WARNING"):
            self.assertTrue(rules.load_keyword_library(self.dir)["negative_hints"])

    def test_failed_write_keeps_the_old_file(self):
        path = self.dir / "a.json"
        fileio.write_text_atomic(path, "cũ")
        with mock.patch.object(fileio.os, "replace", side_effect=OSError("disk")), self.assertRaises(OSError):
            fileio.write_text_atomic(path, "mới")
        self.assertEqual(path.read_text(encoding="utf-8"), "cũ")
        self.assertEqual([p.name for p in self.dir.iterdir()], ["a.json"])

    def test_model_files_are_replaced_together(self):
        from voc.ai.local_model import LocalVocModel

        records = [
            {"text": "báo giá rõ ràng", "gold_themes": ["quotation_clarity"], "gold_sentiment": "positive"},
            {"text": "giao hàng chậm", "gold_themes": ["delivery_communication"], "gold_sentiment": "negative"},
        ] * 5
        model = LocalVocModel().fit(records, epochs=5)
        model.save(self.dir)
        before = LocalVocModel.load(self.dir)
        with mock.patch("voc.ai.local_model.write_text_atomic", side_effect=OSError("disk")), self.assertRaises(OSError):
            model.save(self.dir)
        self.assertEqual(LocalVocModel.load(self.dir).meta["files"], before.meta["files"])
        model.save(self.dir)
        self.assertEqual(len(list(self.dir.iterdir())), 3)
        self.assertNotEqual(LocalVocModel.load(self.dir).meta["files"], before.meta["files"])


class RetrainAndModelStatusTests(ReviewApiCase):
    def test_only_one_training_at_a_time(self):
        from voc.web.routes import ai

        with ai._RETRAIN_LOCK:
            code, body = self._req("POST", "/api/ai/local-model/retrain", {}, role="admin")
        self.assertEqual((code, "đang được huấn luyện" in body["error"]), (409, True))

    def test_missing_numpy_is_reported(self):
        with mock.patch.dict(sys.modules, {"voc.ai.local_model": None}):
            code, body = self._req("GET", "/api/ai/local-model", role="admin")
            self.assertEqual((code, body["problem"]), (200, "numpy_missing"))
            self.assertEqual(self._req("POST", "/api/ai/local-model/retrain", {}, role="admin")[0], 503)


class HttpTests(StoreCase):
    def setUp(self):
        super().setUp()
        self.store = VocStore(db_path=self.dir / "a.db", config_dir=self.dir)
        self.store.ingest_rows(_rows(*["Báo giá rõ ràng"] * 20), SCHEMA)
        server = app_module.create_server(port=0, store=self.store)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.port = server.server_address[1]
        self.token = self.store.demo_login("admin")["token"]

    def _get(self, path, **headers):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        self.addCleanup(conn.close)
        conn.request("GET", path, headers={"Cookie": f"voc_session={self.token}", **headers})
        res = conn.getresponse()
        return res, res.read()

    def test_protective_headers_on_every_kind_of_answer(self):
        for path in ("/api/overview", "/api/khong-co", "/static/common.js", "/employee"):
            res, _ = self._get(path)
            self.assertEqual(res.getheader("X-Frame-Options"), "DENY", path)
            self.assertEqual(res.getheader("X-Content-Type-Options"), "nosniff", path)
            self.assertEqual(res.getheader("Referrer-Policy"), "same-origin", path)
            self.assertIn("frame-ancestors 'none'", res.getheader("Content-Security-Policy"), path)

    def test_only_the_pages_own_inline_script_is_allowed(self):
        policy = app_module._content_security_policy(b'<script>\r\nx()\r\n</script><script src="/a.js"></script>')
        digest = base64.b64encode(hashlib.sha256(b"\nx()\n").digest()).decode()
        self.assertIn(f"script-src 'self' 'sha256-{digest}';", policy)

    def test_rfp_opens_for_logged_in_users_only(self):
        res, body = self._get("/rfp")
        self.assertEqual(res.status, 200)
        self.assertIn(b"Request for Proposal", body)
        res, body = self._get("/rfp", Cookie="")
        self.assertEqual(res.status, 401)
        self.assertNotIn(b"Request for Proposal", body)

    def test_large_json_is_compressed_only_when_asked(self):
        plain, raw = self._get("/api/items")
        packed, small = self._get("/api/items", **{"Accept-Encoding": "gzip"})
        self.assertIsNone(plain.getheader("Content-Encoding"))
        self.assertEqual(packed.getheader("Content-Encoding"), "gzip")
        self.assertLess(len(small) * 4, len(raw))
        self.assertEqual(json.loads(gzip.decompress(small)), json.loads(raw))


class LightReadTests(StoreCase):
    def setUp(self):
        super().setUp()
        self.store = VocStore(db_path=self.dir / "a.db", config_dir=self.dir)
        self.store.ingest_rows(_rows("Báo giá rõ ràng", "Giao hàng chậm"), SCHEMA)
        self.store.ingest_rows([{**_rows("Lịch bảo trì tốt")[0], "record_id": "S1"}], SCHEMA)
        with sqlite3.connect(self.store.db_path) as conn:
            conn.execute("UPDATE items SET access_label = 'restricted' WHERE record_id = 'S1'")
        conn.close()

    def test_light_rows_match_full_rows_for_each_role(self):
        for role in ("analyst", "reviewer", "admin"):
            full = self.store.list_items(role=role)
            light = self.store.list_items_light(role=role, with_text=True)
            self.assertEqual(light, [{k: f[k] for k in item} for item, f in zip(light, full, strict=True)], role)

    def test_restricted_items_stay_hidden(self):
        self.assertIsNone(self.store.find_accepted_item("S1", role="analyst"))
        secret = self.store.find_accepted_item("S1", role="reviewer")["id"]
        self.assertEqual(self.store.get_items([secret], role="analyst"), [])
        self.assertEqual(self.store.find_accepted_item(str(secret), role="admin")["record_id"], "S1")
        for odd in ("²", "9" * 30, "0" + str(secret), ""):
            self.assertIsNone(self.store.find_accepted_item(odd, role="admin"))

    def test_report_name_uses_the_date_in_vietnam(self):
        for utc, shown in (("2026-12-22T21:54:00+00:00", "23/12/2026"), ("2026-12-22T16:59:00+00:00", "22/12/2026")):
            with mock.patch("voc.store._utc_now", return_value=utc):
                report = self.store.create_report("", role="reviewer", actor="reviewer")
            self.assertEqual(report["title"], f"Báo cáo VoC ({shown})")

    def test_version_lookup_uses_the_record_index(self):
        with self.store._connect() as conn:
            plan = conn.execute(
                "EXPLAIN QUERY PLAN SELECT id FROM items WHERE record_id = 'R1' AND +status = 'accepted' "
                "AND +is_deleted = 0 AND +is_latest_version = 1"
            ).fetchone()["detail"]
        self.assertIn("record_id=?", plan)


class DeploymentTests(StoreCase):
    def _store(self):
        return VocStore(db_path=self.dir / "a.db", config_dir=self.dir)

    def test_production_creates_accounts_from_the_environment(self):
        with mock.patch.dict(os.environ, PRODUCTION):
            store = self._store()
            for name in ("admin", "reviewer", "analyst"):
                self.assertEqual(store.login(name, PRODUCTION[f"VOC_{name.upper()}_PASSWORD"])["role"], name)

    def test_production_replaces_demo_passwords_but_not_changed_ones(self):
        demo = {k: v for k, v in os.environ.items() if not k.endswith("_PASSWORD") and k != "VOC_ENV"}
        with mock.patch.dict(os.environ, demo, clear=True):
            store = self._store()
            session = store.demo_login("administrator")["token"]
            with store._connect() as conn:
                auth.reset_password(conn, "reviewer", "da-doi-rieng")
        with mock.patch.dict(os.environ, PRODUCTION):
            store = self._store()
            self.assertIsNone(store.login("administrator", "admin123"))
            self.assertIsNone(store.resolve_session(session))
            self.assertTrue(store.login("administrator", PRODUCTION["VOC_ADMIN_PASSWORD"]))
            self.assertTrue(store.login("reviewer", "da-doi-rieng"))

    def test_refuses_to_open_demo_accounts_to_the_network(self):
        clean = {k: v for k, v in os.environ.items() if not k.startswith("VOC_")}
        with mock.patch.dict(os.environ, clean, clear=True):
            store = self._store()
            for host in ("0.0.0.0", "", "192.168.1.5"):
                with self.assertRaisesRegex(RuntimeError, "demo còn bật"):
                    app_module.create_server(host=host, port=0, store=store)
            os.environ["VOC_DEMO_ACCOUNTS_ENABLED"] = "false"
            with self.assertRaisesRegex(RuntimeError, "mật khẩu demo"):
                app_module.create_server(host="0.0.0.0", port=0, store=store)
            self.assertFalse(app_module._is_exposed("127.0.0.1"))
            os.environ["VOC_ALLOW_PUBLIC_DEMO"] = "true"
            self.assertFalse(app_module._is_exposed("0.0.0.0"))

    def test_create_user_command(self):
        store = self._store()
        args = ["create-user", "--db", str(store.db_path), "--username", "lan", "--role", "reviewer"]
        with mock.patch.dict(os.environ, {"VOC_NEW_PASSWORD": "ngan"}), mock.patch("builtins.print"):
            self.assertEqual(cli.main(args), 1)
            os.environ["VOC_NEW_PASSWORD"] = "mat-khau-moi-1"
            self.assertEqual((cli.main(args), cli.main(args)), (0, 1))
            self.assertEqual(store.login("lan", "mat-khau-moi-1")["role"], "reviewer")
            os.environ["VOC_NEW_PASSWORD"] = "mat-khau-moi-2"
            self.assertEqual(cli.main([*args, "--reset-password"]), 0)
        self.assertIsNone(store.login("lan", "mat-khau-moi-1"))
        self.assertTrue(store.login("lan", "mat-khau-moi-2"))


if __name__ == "__main__":
    unittest.main()