"""P1 fixes of the 2026-12-23 audit: wrong input answers 400, stuck clients are dropped, connections are capped."""
import http.client
import socket
import threading
import unittest
from unittest import mock

from tests.test_review_decision_labels import ReviewApiCase
from voc.schemas import SCHEMAS
from voc.web import app as app_module

SCHEMA = "service_case_feedback"
COLS = SCHEMAS[SCHEMA]


class BadInputTests(ReviewApiCase):
    def test_wrong_types_are_the_callers_mistake(self):
        cell = "a" * 140_000
        csv_text = ",".join(COLS) + "\n" + ",".join("R1" if c == "record_id" else cell if c == "text" else "1" for c in COLS)
        posts = [
            ("/api/review/decision", {"item_id": [1]}),
            ("/api/review/decision", {"item_id": 10**30}),
            ("/api/review/decision", {"item_id": "abc"}),
            ("/api/review/decision", {"item_id": True}),
            (f"/api/items/{10**30}/review", {"review_status": "approved"}),
            ("/api/groups", {"item_ids": [[1], 2], "reason": "trùng"}),
            ("/api/intake/validate", {"rows": [1, "a"], "schema": SCHEMA}),
            ("/api/intake/validate", {"rows": "abc", "schema": SCHEMA}),
            ("/api/intake/validate", {"rows": [{"text": ["a"]}], "schema": SCHEMA}),
            ("/api/intake/validate", {"csv_text": csv_text, "schema": SCHEMA}),
            ("/api/intake/csv", {"csv_text": csv_text, "schema": SCHEMA}),
            ("/api/actions", {"title": "Gọi lại khách", "due_date": "hôm nào đó"}),
        ]
        for path, payload in posts:
            code, body = self._req("POST", path, payload, role="reviewer")
            self.assertEqual(code, 400, (path, body))
            self.assertNotIn("invalid literal", body["error"])
        self.assertIn("dòng", self._req("POST", "/api/intake/csv", posts[-2][1], role="reviewer")[1]["error"])
        self.assertEqual(self._req("GET", "/api/audit?limit=abc", role="admin")[0], 400)

    def test_numbers_in_json_rows_and_a_real_due_date_still_work(self):
        row = {c: "" for c in COLS} | {"record_id": "N1", "record_version": 1, "text": "Báo giá rõ", "author_role": "customer"}
        code, body = self._req("POST", "/api/intake/validate", {"rows": [row], "schema": SCHEMA}, role="reviewer")
        self.assertEqual((code, body["report"]["accepted"]), (200, 1))
        code, body = self._req("POST", "/api/actions", {"title": "Gọi lại khách", "due_date": "2026-12-30"}, role="reviewer")
        self.assertEqual((code, body["due_date"]), (201, "2026-12-30"))


class ConnectionTests(unittest.TestCase):
    def _serve(self, **limits):
        for name, value in limits.items():
            patcher = mock.patch.object(app_module, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        server = app_module.create_server(port=0, store=mock.Mock())
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        return server.server_address[1]

    def _stuck(self, port):
        s = socket.create_connection(("127.0.0.1", port), timeout=10)
        self.addCleanup(s.close)
        s.sendall(b"POST /api/auth/login HTTP/1.1\r\nHost: a\r\nContent-Length: 50\r\n\r\n{")
        return s

    def _status(self, port, path="/static/common.js"):
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
        try:
            conn.request("GET", path)
            return conn.getresponse().status
        finally:
            conn.close()

    def test_stuck_client_is_disconnected(self):
        port = self._serve(CONNECTION_TIMEOUT_SECONDS=1)
        self.assertEqual(self._stuck(port).recv(10), b"")

    def test_full_server_refuses_then_recovers(self):
        port = self._serve(CONNECTION_TIMEOUT_SECONDS=2, MAX_CONNECTIONS=3)
        stuck = [self._stuck(port) for _ in range(3)]
        self.assertEqual(self._status(port), 503)
        for s in stuck:
            self.assertEqual(s.recv(10), b"")
        for _ in range(5):
            self.assertEqual(self._status(port), 200)

    def test_null_byte_in_file_path_is_not_found(self):
        port = self._serve()
        self.assertEqual(self._status(port, "/assets/%00"), 404)
        self.assertEqual(self._status(port, "/static/%00"), 404)


if __name__ == "__main__":
    unittest.main()
