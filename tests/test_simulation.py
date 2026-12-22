"""Dữ liệu giả: mã theo seed, không lọt chỗ trống, bơm nhiều lần được, và chỉ mở ở chế độ demo."""
import csv
import io
import json
from pathlib import Path
import shutil
import tempfile
import threading
import unittest
from unittest import mock
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.simulator import generate_simulation_bundle, list_presets, save_sim_text_bank
from voc.store import VocStore
from voc.web.app import create_server

CONFIGS = Path(__file__).resolve().parents[1] / "configs"


def rows_of(bundle):
    return [r for text in bundle["csvs"].values() for r in csv.DictReader(io.StringIO(text))]


class SimulatorTests(unittest.TestCase):
    def test_same_seed_repeats_and_another_seed_shares_no_record(self):
        a, b, c = (generate_simulation_bundle({"seed": s}) for s in (11, 11, 12))
        self.assertEqual(a["csvs"], b["csvs"])
        for key in ("record_id", "case_key"):
            self.assertFalse({r[key] for r in rows_of(a)} & {r[key] for r in rows_of(c)})

    def test_rows_are_marked_as_simulated_and_have_no_placeholder(self):
        for preset in list_presets():
            for source in ("mixed", "ai", "template"):
                with self.subTest(preset=preset["id"], source=source):
                    rows = rows_of(generate_simulation_bundle({"preset": preset["id"], "text_source": source}))
                    self.assertTrue(rows)
                    for row in rows:
                        self.assertTrue(row["record_id"].startswith("SIM_"))
                        self.assertTrue(row["source_system"].startswith("sim_env_00"))
                        self.assertNotRegex(row["text"], r"\{\w+\}")
                        self.assertNotRegex(row["text"], r"từ \d+ trước")

    def test_bad_ai_sentences_are_dropped(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, summary = save_sim_text_bank(
                {
                    "service_templates": {
                        "response_time|negative": ["Đã chờ {days} chưa ai gọi.", "Gọi {phone} đi.", "Báo giá 太慢.", "Gọi 0901 234 567."]
                    },
                    "safety_templates": ["Cho hỏi thông tin an toàn sản phẩm.", "{product} bốc khói, đã dừng máy."],
                },
                config_dir=tmp,
            )
        self.assertEqual((summary["added"], sum(summary["rejected"].values())), (2, 4))
        self.assertIn("Đã chờ {days} ngày chưa ai gọi.", [s["text"] for s in summary["samples"]])


class SimulationApiTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        config_dir = Path(tmp.name) / "configs"
        config_dir.mkdir()
        for name in ("priority_keywords.csv", "taxonomy_v0.1.csv", "sim_text_bank.json"):
            shutil.copy(CONFIGS / name, config_dir / name)
        self.store = VocStore(db_path=Path(tmp.name) / "sim.db", config_dir=config_dir)
        server = create_server(host="127.0.0.1", port=0, store=self.store)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(thread.join, 2)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.base = f"http://127.0.0.1:{server.server_address[1]}"
        self.opener = build_opener(ProxyHandler({}))
        self.tokens = {
            u: json.loads(self.call("POST", "/api/auth/demo-login", {"username": u})[1])["token"]
            for u in ("analyst", "reviewer")
        }

    def call(self, method, path, payload=None, user=None):
        headers = {"Content-Type": "application/json"}
        if user:
            headers["Authorization"] = f"Bearer {self.tokens[user]}"
        data = json.dumps(payload).encode() if payload is not None else None
        try:
            with self.opener.open(Request(self.base + path, data=data, headers=headers, method=method)) as resp:
                return resp.status, resp.read().decode("utf-8-sig")
        except HTTPError as exc:
            return exc.code, exc.read().decode("utf-8")

    def inject(self, seed):
        status, raw = self.call("POST", "/api/sim/inject", {"seed": seed}, "reviewer")
        self.assertEqual(status, 201, raw)
        return json.loads(raw)["summary"]

    def test_a_new_seed_can_be_injected_every_time(self):
        first, second, again = self.inject(1), self.inject(2), self.inject(1)
        for result in (first, second):
            self.assertEqual(result["received"], result["accepted"] + result["quarantined"] + result["duplicate_retries"])
            self.assertGreater(result["accepted"], 70)
            stats = generate_simulation_bundle({"seed": 1}, config_dir=self.store.config_dir)["stats"]
            self.assertEqual(result["quarantined"], stats["quarantine_candidates"])
            self.assertEqual(result["duplicate_retries"], stats["duplicate_retries_injected"])
        self.assertEqual(again["accepted"], 0)
        presets = json.loads(self.call("GET", "/api/sim/presets", user="reviewer")[1])
        self.assertGreater(presets["simulated_records"], 140)
        self.assertGreater(self.store.get_summary(role="admin")["priority_count"], 0)

    def dump(self):
        """Mọi dòng của mọi bảng dữ liệu, để so trước và sau khi xóa."""
        with self.store._connect() as conn:
            return {
                t: sorted(str(tuple(r)) for r in conn.execute(f"SELECT * FROM {t}"))
                for t in ("items", "raw_records", "batches", "feedback_embedding", "feedback_groups", "feedback_group_members", "deletion_ledger")
            }

    def test_delete_removes_every_fake_record_and_nothing_else(self):
        self.store.ingest_single_feedback({"record_id": "REAL-1", "customer_key": "C1", "text": "Giao hàng trễ 2 ngày."})
        # Phản hồi thật nhưng mã trùng kiểu SIM_ (ví dụ mã SIM điện thoại) phải còn nguyên.
        self.store.ingest_single_feedback({"record_id": "SIM_CARD_9", "customer_key": "C2", "text": "Báo giá rõ ràng."})
        before = self.dump()
        self.inject(1)
        self.inject(1)
        fake = [i for i in self.store.list_items(role="admin") if i["source_system"].startswith("sim_env_00") and i["text"]]
        self.store.upsert_embeddings([(fake[0]["record_id"], "h", "m", [0.1])])
        self.store.create_report("Có dữ liệu giả", "", role="reviewer", actor="reviewer")

        self.assertEqual(self.call("POST", "/api/sim/delete", {}, "reviewer")[0], 400)
        self.assertEqual(self.call("POST", "/api/sim/delete", {"confirm": "XOA"}, "analyst")[0], 403)
        status, raw = self.call("POST", "/api/sim/delete", {"confirm": "XOA"}, "reviewer")
        self.assertEqual(status, 200, raw)
        self.assertGreater(json.loads(raw)["deleted_records"], 70)

        self.assertEqual(self.dump(), before)
        report = self.store.list_reports(role="admin")[0]
        self.assertEqual(report["status"], "superseded")
        self.assertNotIn(fake[0]["text"], json.dumps(report, ensure_ascii=False))
        self.assertGreater(self.inject(1)["accepted"], 70)

    def test_delete_works_after_demo_mode_is_off_and_when_nothing_is_left(self):
        self.inject(3)
        self.store.create_report("Báo cáo", "", role="reviewer", actor="reviewer")
        with mock.patch.dict("os.environ", {"VOC_DEMO_ACCOUNTS_ENABLED": "false"}):
            self.assertEqual(self.call("POST", "/api/sim/delete", {"confirm": "XOA"}, "reviewer")[0], 200)
        self.store.create_report("Báo cáo mới", "", role="reviewer", actor="reviewer")
        self.assertEqual(json.loads(self.call("POST", "/api/sim/delete", {"confirm": "XOA"}, "reviewer")[1])["deleted_records"], 0)
        self.assertEqual(self.store.list_reports(role="admin")[0]["status"], "draft")

    def test_groups_left_with_one_member_are_closed(self):
        self.store.ingest_single_feedback({"record_id": "REAL-1", "customer_key": "C1", "text": "Giao hàng trễ 2 ngày."})
        self.inject(4)
        items = self.store.list_items(status="accepted", role="admin")
        real = next(i for i in items if i["record_id"] == "REAL-1")
        fake = next(i for i in items if i["record_id"].startswith("SIM_4_"))
        group = self.store.create_group([real["id"], fake["id"]], reason="thử")
        self.store.delete_simulated_data()
        self.assertEqual(self.store.get_group(group["group_id"])["status"], "reversed")

    def test_download_matches_the_preview(self):
        cfg = {"preset": "standard_pilot", "seed": 5, "num_surveys": 7}
        preview = json.loads(self.call("POST", "/api/sim/preview", cfg, "reviewer")[1])
        query = "&".join(f"{k}={v}" for k, v in cfg.items())
        status, text = self.call("GET", f"/api/sim/download?schema=survey_response&{query}", user="reviewer")
        rows = list(csv.DictReader(io.StringIO(text)))
        self.assertEqual((status, len(rows)), (200, preview["stats"]["by_schema"]["survey_response"]))
        self.assertEqual(rows[0]["record_id"], preview["preview"]["survey_response"][0]["record_id"])

    def test_analysts_and_production_cannot_create_fake_data(self):
        self.assertEqual(self.call("POST", "/api/sim/inject", {"seed": 1}, "analyst")[0], 403)
        self.assertEqual(self.call("POST", "/api/sim/inject", {"seed": 1})[0], 401)
        with mock.patch.dict("os.environ", {"VOC_DEMO_ACCOUNTS_ENABLED": "false"}):
            self.assertEqual(self.call("POST", "/api/sim/inject", {"seed": 1}, "reviewer")[0], 403)
        self.assertEqual(self.store.list_items(role="admin"), [])

    def test_ai_writing_stays_off_without_a_configured_server(self):
        status, raw = self.call("POST", "/api/sim/generate-bank", {}, "reviewer")
        self.assertEqual(status, 409, raw)


if __name__ == "__main__":
    unittest.main()