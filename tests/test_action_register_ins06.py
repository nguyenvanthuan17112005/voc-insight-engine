"""SCRUM-69 / RFP INS 06: action register decisions carry a reason and a review date."""
import json
import sqlite3
from datetime import date
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.store import VocStore
from voc.web.app import create_server

ROOT_DIR = Path(__file__).resolve().parents[1]


def _make_store(tmp_dir):
    config_dir = Path(tmp_dir) / "configs"
    config_dir.mkdir(parents=True, exist_ok=True)
    for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
        (config_dir / fname).write_text((ROOT_DIR / "configs" / fname).read_text(encoding="utf-8"), encoding="utf-8")
    return VocStore(db_path=Path(tmp_dir) / "actions.db", config_dir=config_dir)


class ActionRegisterStoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = _make_store(self.tmp.name)
        self.store.ingest_single_feedback(
            {"record_id": "REC_SC_00003", "customer_key": "C1", "text": "Giao hàng trễ."},
            actor="admin",
        )
        self.action = self.store.create_action(
            "Rà soát quy trình báo trễ giao hàng", "delivery_communication", "Tổ trưởng CSKH",
            evidence_ref="REC_SC_00003", review_date="2026-12-20",
        )

    def tearDown(self):
        self.tmp.cleanup()

    def test_new_action_keeps_review_date_and_no_decision(self):
        self.assertEqual(self.action["status"], "proposed")
        self.assertEqual(self.action["review_date"], "2026-12-20")
        self.assertEqual(self.action["decision_reason"], "")
        self.assertEqual(self.action["decided_at"], "")

    def test_each_decision_requires_a_reason(self):
        for status in ("accepted", "deferred", "rejected"):
            for reason in (None, "", "   ", "abc"):
                with self.subTest(status=status, reason=reason):
                    with self.assertRaises(ValueError):
                        self.store.update_action_status(self.action["id"], status, reason=reason)
        unchanged = self.store.list_actions()[0]
        self.assertEqual(unchanged["status"], "proposed")

    def test_accept_records_reason_actor_and_time(self):
        updated = self.store.update_action_status(
            self.action["id"], "accepted", reason="Phản ánh lặp lại ở 3 chi nhánh", actor="reviewer"
        )
        self.assertEqual(updated["status"], "accepted")
        self.assertEqual(updated["decision_reason"], "Phản ánh lặp lại ở 3 chi nhánh")
        self.assertEqual(updated["decided_by"], "reviewer")
        self.assertTrue(updated["decided_at"])
        self.assertEqual(updated["review_date"], "2026-12-20")

    def test_defer_needs_a_review_date(self):
        bare = self.store.create_action("Cập nhật catalogue", "product_documentation", "Phòng kỹ thuật")
        with self.assertRaises(ValueError):
            self.store.update_action_status(bare["id"], "deferred", reason="Chờ ngân sách quý sau")
        deferred = self.store.update_action_status(
            bare["id"], "deferred", reason="Chờ ngân sách quý sau", review_date="2027-01-15"
        )
        self.assertEqual(deferred["status"], "deferred")
        self.assertEqual(deferred["review_date"], "2027-01-15")

    def test_defer_reuses_existing_review_date(self):
        deferred = self.store.update_action_status(self.action["id"], "deferred", reason="Chờ ý kiến quản lý")
        self.assertEqual(deferred["review_date"], "2026-12-20")

    def test_reject_records_reason(self):
        rejected = self.store.update_action_status(
            self.action["id"], "rejected", reason="Trùng với đề xuất số 2", actor="administrator"
        )
        self.assertEqual(rejected["status"], "rejected")
        self.assertEqual(rejected["decision_reason"], "Trùng với đề xuất số 2")

    def test_malformed_review_date_is_refused(self):
        with self.assertRaises(ValueError):
            self.store.create_action("Tiêu đề", "response_time", "Ops", review_date="20/12/2026")
        with self.assertRaises(ValueError):
            self.store.update_action_status(
                self.action["id"], "deferred", reason="Chờ ý kiến quản lý", review_date="2026-13-40"
            )

    def test_later_stages_keep_the_decision_reason(self):
        self.store.update_action_status(self.action["id"], "accepted", reason="Ưu tiên cao trong quý", actor="reviewer")
        implemented = self.store.update_action_status(
            self.action["id"],
            "implemented",
            outcome_note="Đã triển khai quy trình mới",
        )
        self.assertEqual(implemented["decision_reason"], "Ưu tiên cao trong quý")
        self.assertEqual(implemented["decided_by"], "reviewer")

    def test_existing_database_gains_new_columns(self):
        db_path = Path(self.tmp.name) / "legacy.db"
        conn = sqlite3.connect(db_path)
        try:
            conn.execute(
                """CREATE TABLE action_proposals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, theme_name TEXT NOT NULL,
                    owner TEXT NOT NULL, due_date TEXT NOT NULL DEFAULT '', evidence_ref TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'proposed', created_at TEXT NOT NULL)"""
            )
            conn.execute(
                "INSERT INTO action_proposals (title, theme_name, owner, created_at) VALUES ('Cũ', 'response_time', 'Ops', '2026-11-01')"
            )
            conn.commit()
        finally:
            conn.close()
        store = VocStore(db_path=db_path, config_dir=self.store.config_dir)
        old = store.list_actions()[0]
        self.assertEqual(old["review_date"], "")
        updated = store.update_action_status(old["id"], "accepted", reason="Vẫn còn phù hợp")
        self.assertEqual(updated["decision_reason"], "Vẫn còn phù hợp")


class ActionReviewReminderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = _make_store(self.tmp.name)
        self.today = date(2026, 12, 11)

    def tearDown(self):
        self.tmp.cleanup()

    def _action(self, title, review_date, status=None):
        a = self.store.create_action(title, "response_time", "Ops", review_date=review_date)
        if status == "deferred":
            self.store.update_action_status(a["id"], "deferred", reason="Chờ ngân sách quý sau", review_date=review_date)
        elif status == "rejected":
            self.store.update_action_status(a["id"], "rejected", reason="Trùng đề xuất cũ")
        return a

    def test_counts_overdue_and_due_soon_open_actions(self):
        overdue_a = self._action("Quá hạn hôm qua", "2026-12-10", status="deferred")
        self._action("Đến hạn hôm nay", "2026-12-11")
        self._action("Còn 7 ngày", "2026-12-18")
        self._action("Còn 8 ngày", "2026-12-19")
        self._action("Không đặt ngày", "")
        self._action("Đã từ chối, quá hạn", "2026-11-01", status="rejected")

        summary = self.store.action_review_summary(today=self.today)
        self.assertEqual(summary["overdue_review"], 1)
        self.assertEqual(summary["overdue_ids"], [overdue_a["id"]])
        self.assertEqual(summary["due_soon_review"], 2)
        self.assertEqual(summary["open_actions"], 5)
        self.assertEqual(summary["deferred_actions"], 1)
        self.assertEqual(summary["as_of"], "2026-12-11")

    def test_closing_an_overdue_action_clears_the_reminder(self):
        a = self._action("Quá hạn", "2026-12-01", status="deferred")
        self.assertEqual(self.store.action_review_summary(today=self.today)["overdue_review"], 1)
        self.store.update_action_status(a["id"], "rejected", reason="Không còn phù hợp")
        self.assertEqual(self.store.action_review_summary(today=self.today)["overdue_review"], 0)

    def test_overview_payload_exposes_action_review(self):
        from voc.web.adapters import build_overview_payload

        self._action("Quá hạn", "2020-01-01", status="deferred")
        payload = build_overview_payload(self.store, "reviewer", {})
        self.assertIn("action_review", payload)
        self.assertEqual(payload["action_review"]["overdue_review"], 1)


class ActionRegisterApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = _make_store(self.tmp.name)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.base_url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.tokens = {
            "reviewer": self._login("reviewer", "reviewer123"),
            "analyst": self._login("analyst", "analyst123"),
        }

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.tmp.cleanup()

    def _login(self, username, password):
        req = Request(
            f"{self.base_url}/api/auth/login",
            data=json.dumps({"username": username, "password": password}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with self.opener.open(req) as resp:
            return json.loads(resp.read().decode("utf-8"))["token"]

    def _req(self, method, path, role, payload):
        req = Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {self.tokens[role]}"},
            method=method,
        )
        with self.opener.open(req) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_api_flow_with_reason_and_review_date(self):
        status, action = self._req(
            "POST", "/api/actions", "analyst",
            {"title": "Gửi lịch giao trước 24 giờ", "theme_name": "delivery_communication", "owner": "Ops", "review_date": "2026-12-22"},
        )
        self.assertEqual(status, 201)
        self.assertEqual(action["review_date"], "2026-12-22")
        aid = action["id"]

        with self.assertRaises(HTTPError) as ctx:
            self._req("PATCH", f"/api/actions/{aid}", "reviewer", {"decision": "rejected"})
        self.assertEqual(ctx.exception.code, 400)

        status, deferred = self._req(
            "PATCH", f"/api/actions/{aid}", "reviewer",
            {"decision": "deferred", "reason": "Chờ chốt nhà vận chuyển", "review_date": "2027-01-05"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(deferred["status"], "deferred")
        self.assertEqual(deferred["review_date"], "2027-01-05")
        self.assertEqual(deferred["decided_by"], "reviewer")

        with self.assertRaises(HTTPError) as ctx:
            self._req("PATCH", f"/api/actions/{aid}", "analyst", {"decision": "accepted", "reason": "Analyst tự duyệt"})
        self.assertEqual(ctx.exception.code, 403)

        status, legacy = self._req(
            "POST", f"/api/actions/{aid}/status", "reviewer",
            {"status": "accepted", "reason": "Đã chốt nhà vận chuyển mới"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(legacy["decision_reason"], "Đã chốt nhà vận chuyển mới")


if __name__ == "__main__":
    unittest.main()
