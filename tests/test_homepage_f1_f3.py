"""SCRUM-135 F1 & F3 tests: public /songnhat/*.webp serving, traversal protection, and real-engine quote sentiment."""
import shutil
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.ai_client import analyze_with_ai_fallback
from voc.store import VocStore
from voc.web import app as web_app


class HomepageF1AndF3Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "f1_f3_test.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        repo_root = Path(__file__).resolve().parents[1]
        shutil.copytree(repo_root / "configs", self.config_dir)

        self.dist_dir = Path(self.tmp.name) / "dist"
        (self.dist_dir / "songnhat").mkdir(parents=True, exist_ok=True)
        (self.dist_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")
        src_songnhat = repo_root / "frontend" / "public" / "songnhat"
        for name in ("admin.webp", "review.webp", "analysis.webp", "feedback.webp", "inbox.webp"):
            shutil.copy(src_songnhat / name, self.dist_dir / "songnhat" / name)

        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)
        self.dist_patch = patch.object(web_app, "REACT_DIST_DIR", self.dist_dir)
        self.dist_patch.start()
        self.server = web_app.create_server(host="127.0.0.1", port=0, store=self.store)
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.dist_patch.stop()
        self.tmp.cleanup()

    def _get(self, path):
        req = Request(f"{self.base_url}{path}", method="GET")
        try:
            with self.opener.open(req) as resp:
                return resp.status, resp.headers.get("Content-Type", ""), resp.read()
        except HTTPError as err:
            return err.code, err.headers.get("Content-Type", ""), err.read()

    def test_f1_songnhat_webp_assets_served_without_auth(self):
        for name in ("admin.webp", "review.webp", "analysis.webp", "feedback.webp", "inbox.webp"):
            with self.subTest(asset=name):
                code, ctype, body = self._get(f"/songnhat/{name}")
                self.assertEqual(code, 200)
                self.assertEqual(ctype, "image/webp")
                self.assertGreater(len(body), 0)

    def test_f1_songnhat_blocks_path_traversal(self):
        for bad_path in (
            "/songnhat/../../src/voc/store.py",
            "/songnhat/%2e%2e/%2e%2e/src/voc/store.py",
        ):
            with self.subTest(path=bad_path):
                code, _, body = self._get(bad_path)
                self.assertNotEqual(code, 200)
                self.assertNotIn(b"class VocStore", body)

    def test_f3_guide_quotes_match_real_engine_sentiments(self):
        q1 = analyze_with_ai_fallback("Báo giá rõ ràng, nhưng tôi phải chờ quá lâu.")
        self.assertEqual(q1["aspect_sentiments"].get("quotation_clarity"), "positive")
        self.assertEqual(q1["aspect_sentiments"].get("response_time"), "negative")

        q2 = analyze_with_ai_fallback("Giao hàng trễ mà không ai báo trước.")
        self.assertEqual(q2["aspect_sentiments"].get("delivery_communication"), "negative")

        q3 = analyze_with_ai_fallback("Lịch hẹn kỹ thuật viên được sắp xếp nhanh, rất hài lòng.")
        self.assertEqual(q3["aspect_sentiments"].get("service_coordination"), "positive")

    def test_reviewer_guide_example_is_sent_to_review(self):
        # GuideSections.tsx, reviewer steps: KS-04 must really appear in the review queue with these labels.
        got = analyze_with_ai_fallback("Báo giá đầy đủ, chỉ có điều tôi phải chờ quá lâu.")
        self.assertEqual(got["aspect_sentiments"], {"quotation_clarity": "positive", "response_time": "negative"})
        self.assertTrue(got["needs_review"])

    def test_homepage_stream_records_match_real_engine(self):
        # frontend/src/components/songnhat/FlowHero.tsx FLOW_RECORDS: one positive and one negative idea each.
        cases = [
            ("Báo giá rõ ràng, nhưng tôi phải chờ quá lâu.", "quotation_clarity", "response_time"),
            ("Kỹ thuật viên đến nhanh, nhưng báo giá không rõ ràng.", "service_coordination", "quotation_clarity"),
            ("Giao hàng đúng hẹn, nhưng tài liệu kỹ thuật thiếu thông tin.", "delivery_communication", "product_documentation"),
        ]
        for text, good, bad in cases:
            with self.subTest(text=text):
                got = analyze_with_ai_fallback(text)["aspect_sentiments"]
                self.assertEqual(got, {good: "positive", bad: "negative"})


if __name__ == "__main__":
    unittest.main()
