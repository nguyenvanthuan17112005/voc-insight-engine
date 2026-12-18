import gzip
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from voc.web import app as web_app


class StaticCompressionAndCacheTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.dist = self.root / "dist"
        self.assets = self.dist / "assets"
        self.assets.mkdir(parents=True, exist_ok=True)

        self.index_bytes = b"<!doctype html><html><body>Song Nhat VoC</body></html>"
        (self.dist / "index.html").write_bytes(self.index_bytes)

        self.js_bytes = (b"console.log('voc-insight-engine');\n" * 40)
        (self.assets / "app-abc123.js").write_bytes(self.js_bytes)

        self.webp_bytes = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 32
        (self.assets / "shot-abc123.webp").write_bytes(self.webp_bytes)

        self._orig_dist = web_app.REACT_DIST_DIR
        web_app.REACT_DIST_DIR = self.dist
        web_app._GZIP_CACHE.clear()

        self.db_path = str(self.root / "test.db")
        os.environ["VOC_TEST_MODE"] = "1"
        self.server = web_app.create_server("127.0.0.1", 0, self.db_path)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        web_app.REACT_DIST_DIR = self._orig_dist
        self._tmp.cleanup()

    def _get(self, path, headers=None):
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", headers=headers or {})
        try:
            with urllib.request.urlopen(req) as resp:
                return resp.status, dict(resp.headers), resp.read()
        except urllib.error.HTTPError as err:
            return err.code, dict(err.headers), err.read()

    def test_cache_control_headers_by_resource_type(self):
        status_js, h_js, _ = self._get("/assets/app-abc123.js")
        self.assertEqual(status_js, 200)
        self.assertEqual(h_js.get("Cache-Control"), "public, max-age=31536000, immutable")

        status_idx, h_idx, _ = self._get("/")
        self.assertEqual(status_idx, 200)
        self.assertEqual(h_idx.get("Cache-Control"), "no-cache")

        status_api, h_api, _ = self._get("/api/auth/me")
        self.assertEqual(status_api, 401)
        self.assertEqual(h_api.get("Cache-Control"), "no-store")
        self.assertIsNone(h_api.get("Content-Encoding"))

    def test_gzip_when_accepted_and_plain_when_not(self):
        status, h_gz, body_gz = self._get("/assets/app-abc123.js", {"Accept-Encoding": "gzip, deflate"})
        self.assertEqual(status, 200)
        self.assertEqual(h_gz.get("Content-Encoding"), "gzip")
        self.assertEqual(h_gz.get("Vary"), "Accept-Encoding")
        self.assertEqual(int(h_gz.get("Content-Length")), len(body_gz))
        self.assertEqual(gzip.decompress(body_gz), self.js_bytes)

        status_plain, h_plain, body_plain = self._get("/assets/app-abc123.js", {"Accept-Encoding": "identity"})
        self.assertEqual(status_plain, 200)
        self.assertIsNone(h_plain.get("Content-Encoding"))
        self.assertEqual(body_plain, self.js_bytes)

    def test_binary_webp_not_gzipped(self):
        status, h_webp, body_webp = self._get("/assets/shot-abc123.webp", {"Accept-Encoding": "gzip"})
        self.assertEqual(status, 200)
        self.assertIsNone(h_webp.get("Content-Encoding"))
        self.assertEqual(body_webp, self.webp_bytes)


if __name__ == "__main__":
    unittest.main()
