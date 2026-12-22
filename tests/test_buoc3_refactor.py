"""Kiểm thử Bước 3 (C1–C3): bảng định tuyến routes, SQLite WAL/transaction, thống nhất vai trò admin."""
import json
import shutil
import socket
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.request import ProxyHandler, Request, build_opener

from voc.auth import hash_password, normalize_role
from voc.store import VocStore
from voc.web import adapters
from voc.web.app import create_server
from voc.web.routes import ALL_VALID_ROLES, EXACT_ROUTES, PREFIX_ROUTES, PUBLIC_ROUTE, build_route_tables


class Buoc3RouteTableTests(unittest.TestCase):
    def test_c1_all_routes_declare_valid_roles_and_no_duplicates(self):
        exact, prefixes = build_route_tables()
        self.assertEqual(len(exact), len(EXACT_ROUTES))
        self.assertEqual(len(prefixes), len(PREFIX_ROUTES))

        for (method, path), spec in exact.items():
            self.assertIn(method, ("GET", "POST"), f"Method không hợp lệ: {method} {path}")
            self.assertTrue(path.startswith("/api/"), f"Path phải bắt đầu bằng /api/: {path}")
            if spec.roles is not PUBLIC_ROUTE:
                self.assertTrue(len(spec.roles) > 0, f"Route {method} {path} thiếu quyền")
                self.assertTrue(spec.roles.issubset(ALL_VALID_ROLES), f"Quyền không hợp lệ tại {method} {path}")

        seen_prefix = set()
        for pr in prefixes:
            key = (pr.method, pr.pattern)
            self.assertNotIn(key, seen_prefix, f"Trùng prefix route: {key}")
            seen_prefix.add(key)
            if pr.roles is not PUBLIC_ROUTE:
                self.assertTrue(len(pr.roles) > 0, f"Prefix {key} thiếu quyền")
                self.assertTrue(pr.roles.issubset(ALL_VALID_ROLES), f"Quyền không hợp lệ tại {key}")


class Buoc3SqliteSafetyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "wal_test.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        shutil.copytree(Path(__file__).resolve().parents[1] / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)

    def tearDown(self):
        self.tmp.cleanup()

    def test_c2_pragmas_enabled_on_every_connection(self):
        with self.store._connect() as conn:
            jmode = conn.execute("PRAGMA journal_mode").fetchone()[0]
            btimeout = conn.execute("PRAGMA busy_timeout").fetchone()[0]
            fkeys = conn.execute("PRAGMA foreign_keys").fetchone()[0]
        self.assertEqual(str(jmode).lower(), "wal")
        self.assertEqual(int(btimeout), 5000)
        self.assertEqual(int(fkeys), 1)

    def test_c2_concurrent_writes_do_not_lock(self):
        errors = []

        def worker(prefix):
            try:
                for idx in range(10):
                    self.store.ingest_single_feedback(
                        {
                            "schema": "service_case_feedback",
                            "record_id": f"{prefix}-{idx}",
                            "customer_key": f"CUST-{prefix}",
                            "case_key": f"CASE-{prefix}-{idx}",
                            "event_time": "2026-11-10T09:00:00",
                            "text": f"Phản hồi đồng thời {prefix} {idx}",
                        },
                        source_name="concurrent_test",
                        actor="admin",
                    )
            except Exception as exc:
                errors.append(exc)

        t1 = threading.Thread(target=worker, args=("T1",))
        t2 = threading.Thread(target=worker, args=("T2",))
        t1.start()
        t2.start()
        t1.join(timeout=15)
        t2.join(timeout=15)

        self.assertEqual(errors, [])
        self.assertEqual(len(self.store.list_items(status="accepted", role="admin")), 20)

    def test_c2_mid_batch_error_rolls_back_atomically(self):
        before_items = len(self.store.list_items(status="accepted", role="admin"))
        with self.store._connect() as conn:
            before_batches = conn.execute("SELECT COUNT(*) FROM batches").fetchone()[0]

        from voc.ai_client import analyze_with_ai_fallback as real_analyze

        call_count = [0]

        def fail_on_second(text, config_dir=None, use_ai=True):
            call_count[0] += 1
            if call_count[0] == 2:
                raise RuntimeError("Simulated mid-batch failure")
            return real_analyze(text, config_dir=config_dir, use_ai=use_ai)

        rows = [
            {
                "record_id": "RB-1",
                "record_version": "1",
                "source_system": "crm",
                "event_time": "2026-11-10T09:00:00",
                "extraction_time": "2026-11-10T09:05:00",
                "import_time": "2026-11-10T09:10:00",
                "channel": "email",
                "author_role": "customer",
                "customer_key": "C-RB1",
                "case_key": "K-RB1",
                "text": "Báo giá rõ ràng.",
                "access_label": "internal",
                "product_id": "P1",
                "site": "HCM",
                "case_status": "open",
            },
            {
                "record_id": "RB-2",
                "record_version": "1",
                "source_system": "crm",
                "event_time": "2026-11-10T09:00:00",
                "extraction_time": "2026-11-10T09:05:00",
                "import_time": "2026-11-10T09:10:00",
                "channel": "email",
                "author_role": "customer",
                "customer_key": "C-RB2",
                "case_key": "K-RB2",
                "text": "Giao hàng chậm.",
                "access_label": "internal",
                "product_id": "P1",
                "site": "HCM",
                "case_status": "open",
            },
        ]
        with patch("voc.store.analyze_with_ai_fallback", side_effect=fail_on_second):
            with self.assertRaises(RuntimeError):
                self.store.ingest_rows(rows, "service_case_feedback", source_name="rollback_test", actor="admin")

        self.assertEqual(len(self.store.list_items(status="accepted", role="admin")), before_items)
        with self.store._connect() as conn:
            after_batches = conn.execute("SELECT COUNT(*) FROM batches").fetchone()[0]
        self.assertEqual(after_batches, before_batches)


class Buoc3RoleUnificationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "role_test.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        shutil.copytree(Path(__file__).resolve().parents[1] / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.tmp.cleanup()

    def _req(self, method, path, payload=None, token=None):
        hdrs = {}
        if token:
            hdrs["Authorization"] = f"Bearer {token}"
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            hdrs["Content-Type"] = "application/json"
        req = Request(f"{self.base_url}{path}", data=data, headers=hdrs, method=method)
        with self.opener.open(req) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_c3_canonical_role_unified_and_legacy_administrator_db_works(self):
        self.assertEqual(normalize_role("administrator"), "admin")
        self.assertEqual(adapters.canonical_role("administrator"), "admin")
        self.assertEqual(adapters.canonical_role("admin"), "admin")

        # Chèn trực tiếp tài khoản lưu role='administrator' như DB cũ
        pw_hash, pw_salt = hash_password("LegacyPass!2026")
        with self.store._connect() as conn:
            conn.execute(
                """
                INSERT INTO users (username, display_name, role, password_hash, salt, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, 1, '2026-01-01T00:00:00Z')
                """,
                ("legacy_boss", "Quản trị viên cũ", "administrator", pw_hash, pw_salt),
            )

        code, login_res = self._req("POST", "/api/auth/login", {"username": "legacy_boss", "password": "LegacyPass!2026"})
        self.assertEqual(code, 200)
        tok = login_res["token"]

        code, users_res = self._req("GET", "/api/auth/users", token=tok)
        self.assertEqual(code, 200)
        self.assertTrue(any(u["username"] == "legacy_boss" for u in users_res["users"]))

        code, cfg_res = self._req("POST", "/api/ai/config", {"enabled": False}, token=tok)
        self.assertEqual(code, 200)
        self.assertFalse(cfg_res["enabled"])

        code, ov_res = self._req("GET", "/api/overview", token=tok)
        self.assertEqual(code, 200)
        self.assertEqual(ov_res["role"], "admin")


class ServerBacklogTests(unittest.TestCase):
    def test_a_burst_of_connections_is_queued_not_refused(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            server = create_server(port=0, store=VocStore(db_path=Path(tmp) / "voc.db"))
            conns = []
            try:
                # Nobody calls accept() here, so every connection has to fit in the backlog.
                for _ in range(40):
                    conns.append(socket.create_connection(server.server_address, timeout=3))
            finally:
                for c in conns:
                    c.close()
                server.server_close()
            self.assertEqual(len(conns), 40)


if __name__ == "__main__":
    unittest.main()
