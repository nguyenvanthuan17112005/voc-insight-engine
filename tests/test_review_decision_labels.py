"""Review decisions: a label correction keeps every theme and counts as reviewed."""
import json
import shutil
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.store import VocStore
from voc.web.app import create_server


class ReviewApiCase(unittest.TestCase):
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
        code, res = self._req(
            "POST",
            "/api/intake/single",
            {
                "schema": "service_case_feedback",
                "record_id": "RVD-1",
                "customer_key": "CUST-RVD-1",
                "case_key": "CASE-RVD-1",
                "event_time": "2026-11-10T09:00:00",
                "text": "Tủ điện bị chập điện, kỹ thuật viên hỗ trợ tận tình.",
            },
            role="admin",
        )
        self.assertEqual(code, 201)
        self.item_id = res["created_items"][0]["id"]
        self.assertTrue(res["created_items"][0]["priority_flags"])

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


class ReviewDecisionLabelTests(ReviewApiCase):
    def _queue_ids(self):
        code, body = self._req("GET", "/api/review/queue?mode=needs_review", role="reviewer")
        self.assertEqual(code, 200)
        return [i["record_id"] for i in body["items"]]

    def _edit(self, themes, sentiments, **extra):
        return self._req(
            "POST",
            "/api/review/decision",
            {
                "item_id": self.item_id,
                "decision": "approved",
                "reason": "kiểm tra nhãn",
                "themes": themes,
                "aspect_sentiments": sentiments,
                **extra,
            },
            role="reviewer",
        )

    def test_edit_keeps_every_theme_and_leaves_queue(self):
        self.assertIn("RVD-1", self._queue_ids())
        labels = {"service_coordination": "positive", "reported_product_concern": "negative"}
        code, item = self._edit(list(labels), labels, sentiment_hint="mixed")
        self.assertEqual(code, 200)
        self.assertEqual(item["themes"], list(labels))
        self.assertEqual(item["aspect_sentiments"], labels)
        self.assertEqual(item["sentiment_hint"], "mixed")
        self.assertEqual(item["review_status"], "approved")
        self.assertTrue(item["reviewed_at"])
        # The record is priority-flagged, so only the review status can take it out of the queue.
        self.assertNotIn("RVD-1", self._queue_ids())
        code, ov = self._req("GET", "/api/overview", role="reviewer")
        self.assertEqual(code, 200)
        self.assertEqual(ov["units"]["reviewed_items"], 1)

    def test_confirming_no_theme_is_a_completed_review(self):
        code, item = self._edit([], {})
        self.assertEqual(code, 200)
        self.assertEqual(item["themes"], [])
        self.assertEqual(item["review_status"], "approved")
        self.assertNotIn("RVD-1", self._queue_ids())

    def test_unresolved_edit_stays_in_queue(self):
        code, item = self._edit(
            ["reported_product_concern"], {"reported_product_concern": "negative"}, adjudication_status="unresolved"
        )
        self.assertEqual(code, 200)
        self.assertEqual(item["review_status"], "pending")
        self.assertIn("RVD-1", self._queue_ids())

    def test_plain_approve_does_not_change_labels(self):
        before = self.store.list_items(role="admin")[0]
        code, item = self._req(
            "POST", "/api/review/decision", {"item_id": self.item_id, "decision": "approved"}, role="reviewer"
        )
        self.assertEqual(code, 200)
        self.assertEqual(item["themes"], before["themes"])
        self.assertEqual(item["aspect_sentiments"], before["aspect_sentiments"])
        self.assertEqual(item["review_status"], "approved")


class ReviewQueuePagingTests(ReviewApiCase):
    """The whole queue must be reachable: paging, search and the priority switch run on the server."""

    def setUp(self):
        super().setUp()
        for n in range(2, 8):
            code, _ = self._req(
                "POST",
                "/api/intake/single",
                {
                    "schema": "service_case_feedback",
                    "record_id": f"RVD-{n}",
                    "customer_key": f"CUST-RVD-{n}",
                    "case_key": f"CASE-RVD-{n}",
                    "event_time": "2026-11-10T09:00:00",
                    "text": f"Quy trình xuất hóa đơn vẫn còn chậm, kho số {n}.",
                },
                role="admin",
            )
            self.assertEqual(code, 201)

    def _queue(self, qs="", role="reviewer"):
        code, body = self._req("GET", f"/api/review/queue?mode=needs_review{qs}", role=role)
        self.assertEqual(code, 200)
        return body

    def test_pages_cover_the_whole_queue_once(self):
        first = self._queue("&limit=3")
        self.assertEqual((first["total_matching"], first["page_count"]), (7, 3))
        seen = [i["record_id"] for p in (1, 2, 3) for i in self._queue(f"&limit=3&page={p}")["items"]]
        self.assertEqual(sorted(seen), [f"RVD-{n}" for n in range(1, 8)])

    def test_page_past_the_end_returns_the_last_page(self):
        last = self._queue("&limit=3&page=99")
        self.assertEqual(last["page"], 3)
        self.assertEqual(len(last["items"]), 1)

    def test_search_and_priority_reach_items_beyond_the_first_page(self):
        found = self._queue("&limit=3&q=rvd-2")
        self.assertEqual([i["record_id"] for i in found["items"]], ["RVD-2"])
        self.assertEqual((found["total_matching"], found["filtered_total"]), (7, 1))
        flagged = self._queue("&limit=3&priority_only=true")
        self.assertEqual([i["record_id"] for i in flagged["items"]], ["RVD-1"])

    def test_analyst_cannot_probe_hidden_content_by_search(self):
        self.assertEqual(self._queue("&q=kho")["filtered_total"], 6)
        self.assertEqual(self._queue("&q=kho", role="analyst")["filtered_total"], 0)
        self.assertEqual(self._queue("&q=RVD-3", role="analyst")["filtered_total"], 1)

    def test_unknown_site_option_matches_items_without_a_site(self):
        code, ov = self._req("GET", "/api/overview", role="reviewer")
        self.assertIn("unknown", ov["filter_options"]["sites"])
        code, found = self._req("GET", "/api/explorer?site=unknown", role="reviewer")
        self.assertEqual(code, 200)
        self.assertEqual(found["total"], 7)


if __name__ == "__main__":
    unittest.main()
