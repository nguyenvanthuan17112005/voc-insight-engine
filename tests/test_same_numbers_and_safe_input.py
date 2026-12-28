"""Same word, same number on every screen; and files or requests that used to be misread."""
import csv
import io
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import ProxyHandler, Request, build_opener

from voc.schemas import SCHEMAS
from voc.store import VocStore
from voc.web.app import create_server

COLUMNS = list(SCHEMAS["survey_response"])


def survey_csv(rows, delimiter=","):
    out = io.StringIO()
    writer = csv.DictWriter(out, COLUMNS, delimiter=delimiter)
    writer.writeheader()
    for i, row in enumerate(rows):
        base = dict.fromkeys(COLUMNS, "")
        base.update(
            record_id=f"S{i}", record_version="1", source_system="survey", channel="survey", author_role="customer",
            customer_key=f"K{i}", access_label="internal", rating="5", event_time="2026-12-01T10:00:00+07:00",
            extraction_time="2026-12-02T10:00:00+07:00",
        )
        writer.writerow({**base, **row})
    return out.getvalue()


class SameNumbersAndSafeInputTests(unittest.TestCase):
    def setUp(self):
        # Ollama running on this machine must not change the wording these tests compare.
        env = mock.patch.dict(os.environ, {"VOC_LOCAL_LLM": "off"})
        env.start()
        self.addCleanup(env.stop)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = VocStore(db_path=Path(tmp.name) / "t.db")
        server = create_server(port=0, store=self.store)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.base = f"http://127.0.0.1:{server.server_address[1]}"
        self.opener = build_opener(ProxyHandler({}))
        self.token = ""
        self.token = self.call("POST", "/api/auth/demo-login", {"username": "admin"})[1]["token"]

    def call(self, method, path, body=None, headers=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = Request(self.base + path, data=data, method=method, headers={**(headers or {}), "Content-Type": "application/json"})
        if self.token:
            req.add_header("Authorization", f"Bearer {self.token}")
        try:
            with self.opener.open(req) as resp:
                return resp.status, json.loads(resp.read())
        except HTTPError as exc:
            with exc:
                return exc.code, json.loads(exc.read())

    def test_sentiment_counts_match_between_overview_list_and_assistant(self):
        self.store.load_sample_data(actor="test")
        _, overview = self.call("GET", "/api/overview")
        for sentiment, count in overview["sentiment_overview"].items():
            _, page = self.call("GET", f"/api/explorer?sentiment={sentiment}")
            self.assertEqual(page["total"], count, sentiment)
        for theme in overview["themes"]:
            for sentiment, count in (theme["sentiment_breakdown"] or {}).items():
                _, page = self.call("GET", f"/api/explorer?theme_id={theme['theme_id']}&sentiment={sentiment}")
                self.assertEqual(page["total"], count, (theme["theme_id"], sentiment))
        negative = overview["sentiment_overview"]["negative"]
        self.assertGreater(negative, 0)
        _, reply = self.call("POST", "/api/copilot/ask", {"question": "Có bao nhiêu phản hồi tiêu cực?"})
        self.assertTrue(reply["answer"].startswith(f"Có {negative} phản hồi tiêu cực"), reply["answer"][:120])
        total = overview["units"]["item_count"]
        for sentiment, question in (("negative", "Tỷ lệ tiêu cực là bao nhiêu?"), ("positive", "Tỷ lệ tích cực là bao nhiêu?")):
            _, reply = self.call("POST", "/api/copilot/ask", {"question": question})
            count = overview["sentiment_overview"][sentiment]
            self.assertIn(f"({round(count / total * 100)}% trên {total} phản hồi", reply["answer"])
            self.assertTrue(reply["citations"])
            self.assertEqual({c["sentiment"] for c in reply["citations"]}, {sentiment})

    def test_assistant_gives_theme_share_and_readable_date(self):
        rows = [{"text": "Tài liệu thiếu", "event_time": "unknown"}, {"text": "Tài liệu đầy đủ"}]
        self.call("POST", "/api/intake/csv", {"csv_text": survey_csv(rows)})
        _, reply = self.call("POST", "/api/copilot/ask", {"question": "Tỷ lệ chê về tài liệu?"})
        self.assertIn("50% trên 2 phản hồi nhắc tới", reply["answer"])
        self.assertIn("không rõ ngày", reply["answer"])
        self.assertNotIn("unknown", reply["answer"])

    def test_excel_csv_with_semicolons_is_read_like_a_comma_file(self):
        text = "Giao hàng trễ, thái độ tệ; cần gọi lại"
        for delimiter in (";", "\t"):
            with self.subTest(delimiter=delimiter):
                content = survey_csv([{"record_id": f"X{ord(delimiter)}", "text": text}], delimiter)
                status, checked = self.call("POST", "/api/intake/validate", {"csv_text": content, "schema": "auto"})
                self.assertEqual((status, checked["schema"], checked["report"]["accepted"]), (200, "survey_response", 1))
                status, _ = self.call("POST", "/api/intake/csv-bundle", {"files": [{"filename": "a.csv", "csv_text": content}]})
                self.assertEqual(status, 201)
                _, item = self.call("GET", f"/api/item/X{ord(delimiter)}")
                self.assertEqual(item["full_text"], text)
                self.assertTrue(item["event_time"].startswith("2026-12-01"))

    def test_record_ids_with_accents_and_slashes_can_be_opened(self):
        self.call("POST", "/api/intake/csv", {"csv_text": survey_csv([{"record_id": "Mã 10/đ", "text": "Giao hàng trễ"}])})
        status, item = self.call("GET", "/api/item/" + quote("Mã 10/đ", safe=""))
        self.assertEqual((status, item.get("record_id")), (200, "Mã 10/đ"))
        status, missing = self.call("GET", "/api/item/khong-co")
        self.assertEqual(status, 404)
        self.assertFalse(missing["error"].startswith('"'))

    def test_webhook_is_closed_until_a_token_is_set(self):
        body = {"text": "Giao hàng trễ", "rating": 3}
        self.token = ""
        with mock.patch.dict(os.environ, {"VOC_WEBHOOK_TOKEN": ""}):
            self.assertEqual(self.call("POST", "/api/webhook", body)[0], 403)
        with mock.patch.dict(os.environ, {"VOC_WEBHOOK_TOKEN": "bí-mật"}):
            self.assertEqual(self.call("POST", "/api/webhook", body)[0], 401)
        self.assertEqual(self.store.list_items(role="admin"), [])

    def test_deeply_nested_json_is_a_clear_400(self):
        req = Request(self.base + "/api/auth/login", data=b"[" * 100000, method="POST")
        with self.assertRaises(HTTPError) as caught:
            self.opener.open(req)
        with caught.exception as exc:
            self.assertEqual(exc.code, 400)

    def test_wrong_value_types_are_a_clear_400(self):
        for path, body in (
            ("/api/auth/login", {"username": 7, "password": "x"}),
            ("/api/reports", {"title": ["a"]}),
            ("/api/actions", {"title": {"a": 1}}),
            ("/api/copilot/ask", {"question": True}),
        ):
            with self.subTest(path=path):
                status, res = self.call("POST", path, body)
                self.assertEqual(status, 400)
                self.assertIn("phải là chữ", res["error"])


if __name__ == "__main__":
    unittest.main()
