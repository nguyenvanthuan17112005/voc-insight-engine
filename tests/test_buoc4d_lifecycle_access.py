"""Bước 4D: Kiểm thử xóa nội dung triệt để, phân quyền, bảo vệ quản trị viên, và quy trình duyệt."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pdf_reader import pdf_text
from voc.operations import apply_retention, create_backup, export_portable_exit, restore_backup
from voc.pdf_font import find_vietnamese_font
from voc.rules import analyze_text
from voc.store import VocStore
from voc.web.app import create_server


def _scan_sqlite_for_marker(db_path: Path, marker: str):
    """Quét mọi bảng và mọi cột trong SQLite DB để tìm chuỗi đánh dấu."""
    hits = []
    conn = sqlite3.connect(str(db_path))
    try:
        tables = [
            r[0]
            for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            ).fetchall()
        ]
        for tbl in tables:
            cols = [r[1] for r in conn.execute(f"PRAGMA table_info({tbl})").fetchall()]
            for row in conn.execute(f"SELECT * FROM {tbl}").fetchall():
                for col, val in zip(cols, row):
                    if val is None:
                        continue
                    if isinstance(val, bytes):
                        if marker.encode("utf-8") in val:
                            hits.append((tbl, col, "bytes"))
                    elif marker in str(val):
                        hits.append((tbl, col, str(val)[:120]))
    finally:
        conn.close()
    return hits


class Buoc4DLifecycleAccessTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "test_4d.db"
        self.store = VocStore(db_path=self.db_path)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.opener_cache: dict[str, object] = {}

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.tmp.cleanup()

    def _opener_for(self, username: str):
        if username not in self.opener_cache:
            op = build_opener(ProxyHandler({}), HTTPCookieProcessor())
            req = Request(
                f"{self.base_url}/api/auth/demo-login",
                data=json.dumps({"username": username}).encode("utf-8"),
                method="POST",
                headers={"Content-Type": "application/json"},
            )
            with op.open(req) as resp:
                self.assertEqual(resp.status, 200)
            self.opener_cache[username] = op
        return self.opener_cache[username]

    def _req(self, method: str, path: str, username="administrator", payload=None):
        op = self._opener_for(username)
        data = None
        headers = {}
        if payload is not None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = Request(f"{self.base_url}{path}", data=data, method=method, headers=headers)
        try:
            with op.open(req) as resp:
                return resp.status, resp.read()
        except HTTPError as exc:
            return exc.code, exc.read()

    def _req_json(self, method: str, path: str, username="administrator", payload=None):
        st, raw = self._req(method, path, username=username, payload=payload)
        return st, json.loads(raw.decode("utf-8"))

    # ------------------------------------------------------------------
    # H1 — Xóa triệt để nội dung khi xóa phản hồi
    # ------------------------------------------------------------------
    def test_h1_purge_content_across_db_reports_exports_reingest_and_restore(self):
        marker = "DAU_XOA_4D_CHUOI_BI_MAT_9981"
        marker_v1 = "DAU_XOA_4D_PHIEN_BAN_V1"
        marker_reingest = "DAU_XOA_4D_NHAP_LAI_7721"

        # 1. Tạo bản ghi 2 phiên bản + 1 bản ghi khác để giữ báo cáo, chèn vector giả, tạo báo cáo
        self.store.ingest_rows(
            [
                {
                    "record_id": "REC-H1-DEL",
                    "record_version": "1",
                    "source_system": "crm",
                    "event_time": "2026-10-01T10:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "CUST-H1-A",
                    "case_key": "CASE-H1-A",
                    "text": f"Phiên bản cũ {marker_v1} giao hàng chậm.",
                    "access_label": "internal",
                    "product_id": "ACS580",
                    "site": "HCM",
                    "case_status": "open",
                },
            ],
            "service_case_feedback",
            actor="admin",
        )
        self.store.ingest_rows(
            [
                {
                    "record_id": "REC-H1-DEL",
                    "record_version": "2",
                    "source_system": "crm",
                    "event_time": "2026-10-02T10:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "CUST-H1-A",
                    "case_key": "CASE-H1-A",
                    "text": f"Động cơ báo lỗi quá nhiệt và {marker} rất nghiêm trọng.",
                    "access_label": "internal",
                    "product_id": "ACS580",
                    "site": "HCM",
                    "case_status": "open",
                },
                {
                    "record_id": "REC-H1-KEEP",
                    "record_version": "1",
                    "source_system": "crm",
                    "event_time": "2026-10-02T11:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "CUST-H1-B",
                    "case_key": "CASE-H1-B",
                    "text": "Báo giá rõ ràng và dễ đối chiếu.",
                    "access_label": "internal",
                    "product_id": "M3BP",
                    "site": "HN",
                    "case_status": "closed",
                },
            ],
            "service_case_feedback",
            actor="admin",
        )
        self.store.upsert_embeddings([("REC-H1-DEL", "hash-h1", "mock-embed", [0.1, 0.2, 0.3])])

        st_rep, rep = self._req_json("POST", "/api/reports/generate", username="reviewer", payload={"title": "Báo cáo H1"})
        self.assertEqual(st_rep, 201)

        # Tạo backup trước khi xóa để test restore_backup
        bkp_dir = Path(self.tmp.name) / "bkp_h1"
        bkp = create_backup(self.store, backup_dir=bkp_dir, actor="admin")

        # 2. Xóa bằng POST /api/tombstones
        st_del, del_res = self._req_json(
            "POST",
            "/api/tombstones",
            username="administrator",
            payload={"record_ids": ["REC-H1-DEL"], "reason": "Yêu cầu xóa dữ liệu"},
        )
        self.assertEqual(st_del, 200)
        self.assertIn("REC-H1-DEL", del_res["tombstoned_record_ids"])

        # Quét toàn bộ DB: không còn marker ở bất kỳ bảng/cột nào, kể cả v1 và vector
        self.assertEqual(_scan_sqlite_for_marker(self.db_path, marker), [])
        self.assertEqual(_scan_sqlite_for_marker(self.db_path, marker_v1), [])
        with self.store._connect() as conn:
            self.assertEqual(
                conn.execute("SELECT COUNT(*) FROM feedback_embedding WHERE record_id = 'REC-H1-DEL'").fetchone()[0],
                0,
            )

        # Kiểm tra xuất JSON/CSV/MD của báo cáo đã superseded không còn marker
        for fmt in ("json", "csv", "markdown"):
            st_ex, raw_ex = self._req(
                "GET",
                f"/api/reports/export?format={fmt}&report_id={rep['id']}",
                username="reviewer",
            )
            self.assertEqual(st_ex, 200)
            decoded = raw_ex.decode("utf-8-sig")
            self.assertNotIn(marker, decoded)
            self.assertNotIn(marker_v1, decoded)

        # Kiểm tra gói export_portable_exit: quét mọi file + zip
        exit_dir = Path(self.tmp.name) / "exit_h1"
        exit_res = export_portable_exit(self.store, output_dir=exit_dir, actor="admin", create_zip=True)
        self.assertEqual(exit_res["manifest"]["counts"]["tombstoned_leak_count"], 0)
        for fpath in exit_dir.iterdir():
            if fpath.suffix == ".zip":
                with zipfile.ZipFile(fpath, "r") as zf:
                    for name in zf.namelist():
                        self.assertNotIn(marker, zf.read(name).decode("utf-8", errors="ignore"))
            elif fpath.is_file():
                txt = fpath.read_text(encoding="utf-8", errors="ignore")
                self.assertNotIn(marker, txt)
                self.assertNotIn(marker_v1, txt)

        # 3. Nhập lại record_id đã xóa: bị cách ly và KHÔNG lưu nội dung vào raw_records hay items
        self.store.ingest_rows(
            [
                {
                    "record_id": "REC-H1-DEL",
                    "record_version": "3",
                    "source_system": "crm",
                    "event_time": "2026-10-03T10:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "CUST-H1-A",
                    "case_key": "CASE-H1-A",
                    "text": f"Thử nhập lại {marker_reingest}",
                    "access_label": "internal",
                    "product_id": "ACS580",
                    "site": "HCM",
                    "case_status": "open",
                }
            ],
            "service_case_feedback",
            actor="admin",
        )
        self.assertEqual(_scan_sqlite_for_marker(self.db_path, marker_reingest), [])

        # 4. Tombstone khai báo trong lô nhập
        batch_marker = "DAU_XOA_4D_BATCH_TOMB"
        self.store.ingest_rows(
            [
                {
                    "record_id": "REC-H1-BATCH",
                    "record_version": "1",
                    "source_system": "crm",
                    "event_time": "2026-10-04T10:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "CUST-B",
                    "case_key": "CASE-B",
                    "text": f"Nội dung sắp xóa {batch_marker}",
                    "access_label": "internal",
                    "product_id": "",
                    "site": "",
                    "case_status": "open",
                }
            ],
            "service_case_feedback",
            actor="admin",
        )
        self.store.ingest_rows([], "service_case_feedback", tombstones=["REC-H1-BATCH"], actor="admin")
        self.assertEqual(_scan_sqlite_for_marker(self.db_path, batch_marker), [])

        # 5. Khôi phục backup cũ kèm sổ xóa -> sạch marker; không kèm sổ xóa -> có warning
        restored_with_ledger = Path(self.tmp.name) / "restored_ok.db"
        ledger_file = Path(self.tmp.name) / "ledger_h1.json"
        with self.store._connect() as conn:
            ledger_rows = [dict(r) for r in conn.execute("SELECT * FROM deletion_ledger").fetchall()]
        ledger_file.write_text(json.dumps({"deletion_ledger": ledger_rows}), encoding="utf-8")
        restore_backup(
            bkp["backup_db_path"],
            restored_with_ledger,
            protected_ledger_path=ledger_file,
            actor="admin",
        )
        self.assertEqual(_scan_sqlite_for_marker(restored_with_ledger, marker), [])
        self.assertEqual(_scan_sqlite_for_marker(restored_with_ledger, marker_v1), [])

        restored_no_ledger = Path(self.tmp.name) / "restored_warn.db"
        no_ledger_res = restore_backup(bkp["backup_db_path"], restored_no_ledger, actor="admin")
        self.assertTrue(no_ledger_res.get("warning"))

        # 6. apply_retention xử lý cả bản ghi is_deleted = 1 quá hạn
        with self.store._connect() as conn:
            conn.execute("UPDATE items SET import_time = '2024-01-01T00:00:00+00:00' WHERE record_id = 'REC-H1-DEL'")
        ret_res = apply_retention(
            self.store,
            raw_days=30,
            corpus_days=90,
            dry_run=False,
            now_dt=datetime(2026, 12, 1, tzinfo=timezone.utc),
        )
        self.assertGreaterEqual(ret_res["expired_items"], 1)

    def test_retention_keeps_newer_version_still_in_window(self):
        def row(rid, ver, day, text):
            return {
                "record_id": rid, "record_version": ver, "source_system": "crm", "event_time": day,
                "extraction_time": day, "import_time": day, "channel": "email", "author_role": "customer",
                "customer_key": "C-RET", "case_key": "K-RET", "text": text, "access_label": "internal",
                "product_id": "", "site": "", "case_status": "open",
            }

        old, new = "2025-01-01T00:00:00+00:00", "2026-11-20T00:00:00+00:00"
        self.store.ingest_rows(
            [row("REC-RET-1", "1", old, "RET_BAN_CU giao hàng trễ"), row("REC-RET-2", "1", old, "RET_HET_HAN giao hàng trễ")],
            "service_case_feedback", actor="admin",
        )
        self.store.create_report("Báo cáo bản cũ", role="reviewer")
        self.store.ingest_rows(
            [row("REC-RET-1", "2", new, "RET_BAN_MOI giao hàng đúng hẹn")], "service_case_feedback", actor="admin"
        )
        self.store.upsert_embeddings([("REC-RET-1", "h", "mock-embed", [0.1])])

        res = apply_retention(
            self.store, raw_days=90, corpus_days=365, dry_run=False, now_dt=datetime(2026, 12, 1, tzinfo=timezone.utc)
        )
        self.assertEqual(res["expired_items"], 2)
        # Bản mới còn hạn giữ nguyên cả nội dung lẫn dữ liệu gốc
        live = self.store.list_items(role="admin")
        self.assertEqual([(i["record_id"], i["record_version"]) for i in live], [("REC-RET-1", "2")])
        self.assertIn("RET_BAN_MOI", live[0]["text"])
        self.assertTrue(any(h[0] == "raw_records" for h in _scan_sqlite_for_marker(self.db_path, "RET_BAN_MOI")))
        # Bản quá hạn không còn dấu vết ở đâu, kể cả báo cáo
        self.assertEqual(_scan_sqlite_for_marker(self.db_path, "RET_BAN_CU"), [])
        self.assertEqual(_scan_sqlite_for_marker(self.db_path, "RET_HET_HAN"), [])

    # ------------------------------------------------------------------
    # H2 & H5 — Phân tích viên: /api/items, search, xuất báo cáo & restricted
    # ------------------------------------------------------------------
    def test_h2_and_h5_analyst_cannot_read_raw_text_or_restricted_ids_or_draft_exports(self):
        int_marker = "NOI_DUNG_NOI_BO_BI_MAT_4D"
        res_marker = "NOI_DUNG_HAN_CHE_BI_MAT_4D"

        self.store.ingest_rows(
            [
                {
                    "record_id": "REC_INT_4D_01",
                    "record_version": "1",
                    "source_system": "crm",
                    "event_time": "2026-10-01T10:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "CK-INT-1",
                    "case_key": "CS-INT-1",
                    "text": f"Phản hồi giao hàng chậm {int_marker} 0912345678",
                    "access_label": "internal",
                    "product_id": "ACS580",
                    "site": "HCM",
                    "case_status": "open",
                },
                {
                    "record_id": "REC_RES_4D_02",
                    "record_version": "1",
                    "source_system": "crm",
                    "event_time": "2026-10-01T11:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "CK-RES-1",
                    "case_key": "CS-RES-1",
                    "text": f"Động cơ cháy khét {res_marker}",
                    "access_label": "restricted",
                    "product_id": "M3BP",
                    "site": "HN",
                    "case_status": "open",
                },
            ],
            "service_case_feedback",
            actor="admin",
        )

        # Tạo báo cáo nháp (reviewer thấy REC_RES_4D_02)
        st_draft, draft_rep = self._req_json(
            "POST",
            "/api/reports/generate",
            username="reviewer",
            payload={"title": "Báo cáo nháp H5"},
        )
        self.assertEqual(st_draft, 201)

        # H5: Không có báo cáo approved -> analyst xuất không truyền report_id bị 404; truyền draft bị 403
        st_no_app, _ = self._req("GET", "/api/reports/export?format=csv", username="analyst")
        self.assertEqual(st_no_app, 404)
        st_draft_forb, _ = self._req("GET", f"/api/reports/export?format=csv&report_id={draft_rep['id']}", username="analyst")
        self.assertEqual(st_draft_forb, 403)

        # Reviewer xuất bản nháp -> phải ghi rõ trạng thái chưa duyệt ở CSV, MD, PDF, JSON
        for fmt, expected_token in [
            ("csv", "approval_warning"),
            ("markdown", "CHƯA PHÊ DUYỆT"),
            ("pdf", "CHƯA PHÊ DUYỆT" if find_vietnamese_font() else "CHUA PHE DUYET"),
            ("json", '"status": "draft"'),
        ]:
            st_r, raw_r = self._req("GET", f"/api/reports/export?format={fmt}&report_id={draft_rep['id']}", username="reviewer")
            self.assertEqual(st_r, 200)
            exported = pdf_text(raw_r) if fmt == "pdf" else raw_r.decode("utf-8", errors="ignore")
            self.assertIn(expected_token, exported)

        # Duyệt báo cáo bởi reviewer (khác người tạo? reviewer tạo nên ghi chú >= 5 ký tự)
        self._req("POST", f"/api/reports/{draft_rep['id']}/transition", username="reviewer", payload={"status": "under_review"})
        self._req(
            "POST",
            f"/api/reports/{draft_rep['id']}/transition",
            username="reviewer",
            payload={"status": "approved", "notes": "Duyệt để kiểm tra analyst"},
        )

        # H2 & H5: analyst gọi mọi route GET không thấy marker & không thấy REC_RES_4D_02
        analyst_get_routes = [
            "/api/items",
            "/api/explorer",
            "/api/item/REC_INT_4D_01",
            "/api/reports",
            f"/api/reports/export?format=json&report_id={draft_rep['id']}",
            "/api/reports/export?format=csv",
            "/api/reports/export?format=markdown",
            "/api/overview",
            "/api/summary",
        ]
        for route in analyst_get_routes:
            st, raw = self._req("GET", route, username="analyst")
            self.assertEqual(st, 200, f"Route failed: {route}")
            txt = raw.decode("utf-8", errors="ignore")
            self.assertNotIn(int_marker, txt, f"int_marker leaked on {route}")
            self.assertNotIn(res_marker, txt, f"res_marker leaked on {route}")
            self.assertNotIn("REC_RES_4D_02", txt, f"restricted record_id leaked on {route}")

        # H2: analyst không dò được qua search/q; nhưng tìm theo record_id hợp lệ vẫn được
        st_probe, probe_res = self._req_json("GET", f"/api/items?search={int_marker}", username="analyst")
        self.assertEqual(st_probe, 200)
        self.assertEqual(probe_res["count"], 0)
        st_by_id, by_id_res = self._req_json("GET", "/api/items?search=REC_INT_4D_01", username="analyst")
        self.assertEqual(st_by_id, 200)
        self.assertEqual(by_id_res["count"], 1)

        # H2: Copilot cho analyst không chứa trích dẫn nguyên văn
        st_cop, cop_res = self._req_json(
            "POST",
            "/api/copilot/ask",
            username="analyst",
            payload={"question": "Phân tích phản hồi gần đây"},
        )
        self.assertEqual(st_cop, 200)
        cop_txt = json.dumps(cop_res, ensure_ascii=False)
        self.assertNotIn(int_marker, cop_txt)
        self.assertNotIn(res_marker, cop_txt)

    # ------------------------------------------------------------------
    # H3 — Chặn số ngày âm / nhỏ và bắt buộc confirm="XOA" khi xóa thật
    # ------------------------------------------------------------------
    def test_h3_retention_guards_negative_days_and_confirmation(self):
        self.store.ingest_single_feedback({"record_id": "REC-H3-1", "customer_key": "C1", "text": "Báo giá rõ ràng."}, actor="admin")
        with self.assertRaises(ValueError):
            apply_retention(self.store, raw_days=-1, corpus_days=90, dry_run=True)
        with self.assertRaises(ValueError):
            apply_retention(self.store, raw_days=29, corpus_days=90, dry_run=True)
        with self.assertRaises(ValueError):
            apply_retention(self.store, raw_days=30, corpus_days=89, dry_run=True)

        bad_payloads = [
            {"raw_days": -1, "corpus_days": -1, "dry_run": False, "confirm": "XOA"},
            {"raw_days": 30, "corpus_days": 90, "dry_run": "false", "confirm": "XOA"},
            {"raw_days": 30, "corpus_days": 90, "dry_run": False},
            {"raw_days": 30, "corpus_days": 90, "dry_run": False, "confirm": "NO"},
        ]
        for body in bad_payloads:
            st, _ = self._req_json("POST", "/api/ops/retention", username="administrator", payload=body)
            self.assertEqual(st, 400, f"Expected 400 for {body}")
        # Dữ liệu giữ nguyên
        self.assertEqual(len(self.store.list_items(role="admin")), 1)

    # ------------------------------------------------------------------
    # H4 — Chặn khóa quản trị viên hoạt động cuối cùng
    # ------------------------------------------------------------------
    def test_h4_cannot_deactivate_last_active_admin(self):
        # Demo seed có 2 admin: 'admin' và 'administrator'
        st1, _ = self._req_json(
            "POST",
            "/api/auth/revoke",
            username="administrator",
            payload={"username": "admin", "deactivate_user": True, "reason": "Khóa thử 1"},
        )
        self.assertEqual(st1, 200)

        # Khóa nốt 'administrator' (admin cuối cùng) -> phải bị chặn 400
        st_last, err_last = self._req_json(
            "POST",
            "/api/auth/revoke",
            username="administrator",
            payload={"username": "administrator", "deactivate_user": True, "reason": "Khóa thử cuối"},
        )
        self.assertEqual(st_last, 400)
        self.assertIn("cuối cùng", err_last["error"].lower())

        # Tài khoản administrator vẫn hoạt động
        users = {u["username"]: u for u in self.store.list_users()}
        self.assertTrue(users["administrator"]["is_active"])

        # Chỉ thu hồi phiên (deactivate_user=False) vẫn được phép
        st_sess, _ = self._req_json(
            "POST",
            "/api/auth/revoke",
            username="administrator",
            payload={"username": "administrator", "deactivate_user": False},
        )
        self.assertEqual(st_sess, 200)
        # Xóa cache cookie cũ vì phiên đã bị thu hồi
        self.opener_cache.pop("administrator", None)

        # Username không tồn tại -> 404
        st_404, _ = self._req_json(
            "POST",
            "/api/auth/revoke",
            username="administrator",
            payload={"username": "khong_ton_tai_xyz", "deactivate_user": True},
        )
        self.assertEqual(st_404, 404)

    # ------------------------------------------------------------------
    # H6 — Bảng chuyển trạng thái hành động & kiểm tra evidence_ref
    # ------------------------------------------------------------------
    def test_h6_action_transitions_and_evidence_ref_validation(self):
        self.store.ingest_rows(
            [
                {
                    "record_id": "REC_H6_OK",
                    "record_version": "1",
                    "source_system": "crm",
                    "event_time": "2026-10-01T10:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "C1",
                    "case_key": "CS1",
                    "text": "Giao hàng trễ 2 ngày.",
                    "access_label": "internal",
                    "product_id": "",
                    "site": "",
                    "case_status": "open",
                },
                {
                    "record_id": "REC_H6_RES",
                    "record_version": "1",
                    "source_system": "crm",
                    "event_time": "2026-10-01T11:00:00Z",
                    "channel": "email",
                    "author_role": "customer",
                    "customer_key": "C2",
                    "case_key": "CS2",
                    "text": "Phản hồi mật.",
                    "access_label": "restricted",
                    "product_id": "",
                    "site": "",
                    "case_status": "open",
                },
            ],
            "service_case_feedback",
            actor="admin",
        )

        # evidence_ref rỗng, tên chủ đề, mã báo cáo -> 201
        for ev in ("", "delivery_communication", "BC-0001", "REC_H6_OK"):
            st, _ = self._req_json(
                "POST",
                "/api/actions",
                username="analyst",
                payload={"title": f"Action {ev}", "theme_name": "delivery_communication", "evidence_ref": ev},
            )
            self.assertEqual(st, 201, f"Failed for evidence_ref={ev}")

        # Mã bản ghi không tồn tại vs restricted với analyst -> cùng 1 thông báo lỗi 400 (không lộ tồn tại)
        st_ne, err_ne = self._req_json(
            "POST",
            "/api/actions",
            username="analyst",
            payload={"title": "Bad ref", "evidence_ref": "REC_KHONG_TON_TAI"},
        )
        st_rs, err_rs = self._req_json(
            "POST",
            "/api/actions",
            username="analyst",
            payload={"title": "Restricted ref", "evidence_ref": "REC_H6_RES"},
        )
        self.assertEqual(st_ne, 400)
        self.assertEqual(st_rs, 400)
        self.assertEqual(err_ne["error"], err_rs["error"])

        # Chuyển trạng thái hợp lệ & chặn nhảy cóc
        _, act = self._req_json("POST", "/api/actions", username="analyst", payload={"title": "Flow H6"})
        aid = act["id"]
        st_jump, _ = self._req_json(
            "PATCH",
            f"/api/actions/{aid}",
            username="reviewer",
            payload={"decision": "outcome_reviewed", "outcome_note": "Nhảy cóc"},
        )
        self.assertEqual(st_jump, 400)

        # proposed -> accepted
        st_acc, _ = self._req_json(
            "PATCH",
            f"/api/actions/{aid}",
            username="reviewer",
            payload={"decision": "accepted", "reason": "Đủ điều kiện triển khai"},
        )
        self.assertEqual(st_acc, 200)

        # accepted -> implemented thiếu outcome_note -> 400; có outcome_note -> 200
        st_imp_no, _ = self._req_json("PATCH", f"/api/actions/{aid}", username="reviewer", payload={"decision": "implemented"})
        self.assertEqual(st_imp_no, 400)
        st_imp_ok, _ = self._req_json(
            "PATCH",
            f"/api/actions/{aid}",
            username="reviewer",
            payload={"decision": "implemented", "outcome_note": "Đã đào tạo lại quy trình"},
        )
        self.assertEqual(st_imp_ok, 200)

        # implemented -> outcome_reviewed -> proposed (bị chặn 400)
        st_rev, _ = self._req_json(
            "PATCH",
            f"/api/actions/{aid}",
            username="reviewer",
            payload={"decision": "outcome_reviewed", "outcome_note": "Giảm 30% phản ánh"},
        )
        self.assertEqual(st_rev, 200)
        st_back, _ = self._req_json(
            "PATCH",
            f"/api/actions/{aid}",
            username="reviewer",
            payload={"decision": "proposed"},
        )
        self.assertEqual(st_back, 400)

        # rejected -> implemented (bị chặn 400)
        _, act2 = self._req_json("POST", "/api/actions", username="analyst", payload={"title": "Flow H6 Reject"})
        self._req_json(
            "PATCH",
            f"/api/actions/{act2['id']}",
            username="reviewer",
            payload={"decision": "rejected", "reason": "Không khả thi"},
        )
        st_rej_imp, _ = self._req_json(
            "PATCH",
            f"/api/actions/{act2['id']}",
            username="reviewer",
            payload={"decision": "implemented", "outcome_note": "Thử vượt"},
        )
        self.assertEqual(st_rej_imp, 400)

    # ------------------------------------------------------------------
    # H7 — Người tạo, người duyệt, tự duyệt và khóa sửa ghi chú sau duyệt
    # ------------------------------------------------------------------
    def test_h7_report_creator_approver_self_approval_and_lock(self):
        self.store.ingest_single_feedback({"record_id": "REC-H7-1", "customer_key": "C1", "text": "Báo giá rõ ràng."}, actor="admin")
        st_c, rep = self._req_json("POST", "/api/reports/generate", username="reviewer", payload={"title": "Báo cáo H7"})
        self.assertEqual(st_c, 201)
        self.assertEqual(rep["created_by"], "reviewer")

        self._req_json("POST", f"/api/reports/{rep['id']}/transition", username="reviewer", payload={"status": "under_review"})
        # Tự duyệt thiếu ghi chú -> 400
        st_short, _ = self._req_json(
            "POST",
            f"/api/reports/{rep['id']}/transition",
            username="reviewer",
            payload={"status": "approved", "notes": "ok"},
        )
        self.assertEqual(st_short, 400)

        # Tự duyệt có ghi chú >= 5 ký tự -> 200 & self_approved=True
        st_ok, app_rep = self._req_json(
            "POST",
            f"/api/reports/{rep['id']}/transition",
            username="reviewer",
            payload={"status": "approved", "notes": "Xác nhận tự duyệt hợp lệ"},
        )
        self.assertEqual(st_ok, 200)
        self.assertEqual(app_rep["approved_by"], "reviewer")
        self.assertTrue(app_rep["approved_at"])
        self.assertTrue(app_rep["self_approved"])

        # Gửi lại approved để sửa notes -> bị chặn 400
        st_reedit, _ = self._req_json(
            "POST",
            f"/api/reports/{rep['id']}/transition",
            username="administrator",
            payload={"status": "approved", "notes": "Cố sửa ghi chú sau khi đã duyệt"},
        )
        self.assertEqual(st_reedit, 400)

        # Xuất CSV/MD/PDF đều hiển thị người duyệt & dấu tự duyệt
        _, csv_raw = self._req("GET", f"/api/reports/export?format=csv&report_id={rep['id']}", username="reviewer")
        self.assertIn("approved_by,reviewer", csv_raw.decode("utf-8"))
        _, md_raw = self._req("GET", f"/api/reports/export?format=markdown&report_id={rep['id']}", username="reviewer")
        self.assertIn("tự duyệt", md_raw.decode("utf-8"))
        _, pdf_raw = self._req("GET", f"/api/reports/export?format=pdf&report_id={rep['id']}", username="reviewer")
        self.assertIn("tự duyệt" if find_vietnamese_font() else "tu duyet", pdf_text(pdf_raw))

    # ------------------------------------------------------------------
    # H8 — Ba lỗi nhỏ còn lại từ 4C
    # ------------------------------------------------------------------
    def test_h8_copilot_ai_subject_p15_maintenance_and_delivery_context(self):
        self.store.ingest_single_feedback({"record_id": "REC-H8-1", "customer_key": "C1", "text": "Báo giá rõ ràng."}, actor="admin")

        # H8.1: Copilot không chặn "Trợ lý AI đánh giá chủ đề nào tốt nhất?", vẫn chặn "Ai xử lý tệ nhất..." & "ai lam te nhat"
        st1, res1 = self._req_json(
            "POST",
            "/api/copilot/ask",
            username="analyst",
            payload={"question": "Trợ lý AI đánh giá chủ đề nào tốt nhất?"},
        )
        self.assertEqual(st1, 200)
        self.assertFalse(res1["blocked_by_rfp"])

        for bad_q in ("Ai xử lý tệ nhất tháng này?", "ai lam te nhat"):
            st_b, res_b = self._req_json("POST", "/api/copilot/ask", username="analyst", payload={"question": bad_q})
            self.assertEqual(st_b, 200)
            self.assertTrue(res_b["blocked_by_rfp"], f"Should block: {bad_q}")

        # H8.2: P15 không gắn cờ câu lịch bảo trì dịp Tết, vẫn gắn cờ dừng sản xuất thật
        self.assertEqual(analyze_text("Lịch bảo trì tạm dừng hoàn toàn vào dịp Tết theo thông báo.")["priority_flags"], [])
        self.assertTrue(any(f["rule_id"] == "P15" for f in analyze_text("Dây chuyền phải dừng hoàn toàn 2 ngày")["priority_flags"]))
        self.assertTrue(any(f["rule_id"] == "P15" for f in analyze_text("Máy dừng hoàn toàn")["priority_flags"]))

        # "Tạm dừng hoàn toàn" vì sự cố vẫn phải có cờ
        for outage in ("Máy hỏng nên xưởng phải tạm dừng hoàn toàn, mất đơn hàng.", "Xưởng tạm dừng hoàn toàn vì biến tần cháy"):
            self.assertTrue(any(f["rule_id"] == "P15" for f in analyze_text(outage)["priority_flags"]), outage)

        # H8.3: "Tổ bảo trì đến trễ 2 ngày." không gắn delivery_communication; "Giao trễ 3 ngày" & "Hàng về trễ" vẫn gắn
        self.assertNotIn("delivery_communication", analyze_text("Tổ bảo trì đến trễ 2 ngày.")["themes"])
        self.assertIn("delivery_communication", analyze_text("Giao trễ 3 ngày")["themes"])
        self.assertIn("delivery_communication", analyze_text("Hàng về trễ")["themes"])
