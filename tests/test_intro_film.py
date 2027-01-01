"""The homepage film is served in parts, so players can skip ahead (and Safari can play it)."""
import http.client
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from voc.web import app as app_module

DATA = bytes(range(256)) * 4


class IntroFilmTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        folder = Path(tmp.name) / "songnhat"
        folder.mkdir()
        (folder / "gioi-thieu.mp4").write_bytes(DATA)
        patcher = mock.patch.object(app_module, "REACT_DIST_DIR", Path(tmp.name))
        patcher.start()
        cls.addClassCleanup(patcher.stop)
        server = app_module.create_server(port=0, store=mock.Mock())
        cls.addClassCleanup(server.server_close)
        cls.addClassCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        cls.port = server.server_address[1]

    def _get(self, wanted=None, method="GET"):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        self.addCleanup(conn.close)
        conn.request(method, "/songnhat/gioi-thieu.mp4", headers={"Range": wanted} if wanted else {})
        res = conn.getresponse()
        return res.status, res.headers, res.read()

    def test_whole_file(self):
        code, headers, body = self._get()
        self.assertEqual((code, headers["Content-Type"], headers["Accept-Ranges"], body), (200, "video/mp4", "bytes", DATA))
        self.assertEqual(self._get("bytes=-")[0], 200)
        self.assertEqual(self._get(method="HEAD")[2], b"")

    def test_parts(self):
        for wanted, part, label in [
            ("bytes=0-1", DATA[:2], "0-1"),
            ("bytes=1000-", DATA[1000:], "1000-1023"),
            ("bytes=1000-99999", DATA[1000:], "1000-1023"),
            ("bytes=-10", DATA[-10:], "1014-1023"),
        ]:
            code, headers, body = self._get(wanted)
            self.assertEqual((code, body, headers["Content-Range"]), (206, part, f"bytes {label}/1024"), wanted)

    def test_part_outside_the_file(self):
        for wanted in ("bytes=1024-", "bytes=9-3", "bytes=-0"):
            code, headers, _ = self._get(wanted)
            self.assertEqual((code, headers["Content-Range"]), (416, "bytes */1024"), wanted)


if __name__ == "__main__":
    unittest.main()