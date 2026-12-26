import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.simulator import (
    SIM_RECORD_PREFIX,
    SIM_SOURCE_TAG,
    generate_simulation_bundle,
    list_presets,
)
from voc.store import VocStore
from voc.web.app import create_server


class SimulatorTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "sim_voc.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        self.config_dir.mkdir(parents=True, exist_ok=True)
        src_configs = Path(__file__).resolve().parents[1] / "configs"
        for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
            (self.config_dir / fname).write_text(
                (src_configs / fname).read_text(encoding="utf-8"),
                encoding="utf-8",
            )
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)

    def tearDown(self):
        self.tmp.cleanup()

    def test_reproducible_same_seed(self):
        a = generate_simulation_bundle({"preset": "standard_pilot", "seed": 123456})
        b = generate_simulation_bundle({"preset": "standard_pilot", "seed": 123456})
        self.assertEqual(a["csvs"], b["csvs"])
        self.assertEqual(a["stats"], b["stats"])

    def test_synthetic_provenance_markers(self):
        bundle = generate_simulation_bundle({"preset": "standard_pilot"})
        for schema_name, rows in bundle["preview"].items():
            self.assertTrue(len(rows) > 0, schema_name)
            for row in rows:
                self.assertTrue(row["record_id"].startswith(SIM_RECORD_PREFIX))
                self.assertTrue(row["source_system"].startswith(SIM_SOURCE_TAG))

    def test_inline_bank_overrides_templates(self):
        bundle = generate_simulation_bundle(
            {"preset": "standard_pilot", "seed": 7, "num_service_cases": 10, "num_surveys": 6},
            inline_bank={
                "service_templates": {
                    "response_time|negative": ["INLINE_SVC_TEXT {product} sau {days} ngày"],
                },
                "survey_positive": ["INLINE_SURVEY_POSITIVE rất hài lòng"],
            },
        )
        self.assertTrue(bundle["stats"]["used_inline_bank"])

    def test_inject_reconciles_manifest(self):
        bundle = generate_simulation_bundle({"preset": "stress_edge_cases"})
        self.assertGreater(bundle["stats"]["quarantine_candidates"], 0)
        self.assertGreater(bundle["stats"]["duplicate_retries_injected"], 0)
        self.assertGreater(bundle["stats"]["prompt_injection_injected"], 0)
        self.assertGreater(bundle["stats"]["quoted_history_injected"], 0)

        for schema_name, csv_text in bundle["csvs"].items():
            res = self.store.ingest_csv_text(csv_text, schema_name, source_name=f"sim_{schema_name}.csv")
            m = res["manifest"]
            self.assertEqual(
                m["received"],
                m["accepted"] + m["quarantined"] + m["duplicate_retries"],
            )

    def test_small_group_preset_triggers_sec04(self):
        bundle = generate_simulation_bundle({"preset": "small_group_sec04"})
        self.assertLess(bundle["stats"]["distinct_customers_configured"], 5)
        for schema_name, csv_text in bundle["csvs"].items():
            self.store.ingest_csv_text(csv_text, schema_name, source_name=f"sim_{schema_name}.csv")
        measurement = self.store.get_summary(role="analyst")
        self.assertFalse(measurement["disclosure"]["overall_threshold_met"])

    def test_web_sim_endpoints_and_rbac(self):
        server = create_server(host="127.0.0.1", port=0, store=self.store)
        port = server.server_address[1]
        base_url = f"http://127.0.0.1:{port}"
        opener = build_opener(ProxyHandler({}))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            def login(user, pw):
                req = Request(
                    f"{base_url}/api/auth/login",
                    data=json.dumps({"username": user, "password": pw}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with opener.open(req) as resp:
                    return json.loads(resp.read().decode("utf-8"))["token"]

            def req_json(method, path, payload=None, token=None):
                headers = {}
                if token:
                    headers["Authorization"] = f"Bearer {token}"
                data = None
                if payload is not None:
                    data = json.dumps(payload).encode("utf-8")
                    headers["Content-Type"] = "application/json"
                r = Request(f"{base_url}{path}", data=data, headers=headers, method=method)
                with opener.open(r) as resp:
                    return resp.status, json.loads(resp.read().decode("utf-8"))

            # Unauthenticated blocked
            with self.assertRaises(HTTPError) as ctx:
                req_json("GET", "/api/sim/presets")
            self.assertEqual(ctx.exception.code, 401)

            analyst_tok = login("analyst", "analyst123")
            admin_tok = login("admin", "admin123")

            # Page route served
            with opener.open(Request(f"{base_url}/employee/simulation")) as resp:
                html = resp.read().decode("utf-8")
                self.assertEqual(resp.status, 200)
                self.assertIn("00_SIM_ENV", html)

            # Presets available
            status, presets = req_json("GET", "/api/sim/presets", token=analyst_tok)
            self.assertEqual(status, 200)
            self.assertEqual(len(presets["presets"]), len(list_presets()))

            # Preview works
            status, preview = req_json(
                "POST",
                "/api/sim/preview",
                payload={"preset": "standard_pilot", "seed": 42},
                token=analyst_tok,
            )
            self.assertEqual(status, 200)
            self.assertEqual(preview["config"]["seed"], 42)

            # Analyst cannot inject with reset_before=True
            with self.assertRaises(HTTPError) as ctx:
                req_json(
                    "POST",
                    "/api/sim/inject",
                    payload={"preset": "standard_pilot", "reset_before": True},
                    token=analyst_tok,
                )
            self.assertEqual(ctx.exception.code, 403)

            # Invalid inline_bank returns 400
            with self.assertRaises(HTTPError) as ctx:
                req_json(
                    "POST",
                    "/api/sim/preview",
                    payload={"preset": "standard_pilot", "inline_bank": ["not-an-object"]},
                    token=analyst_tok,
                )
            self.assertEqual(ctx.exception.code, 400)

            # Admin can inject with reset_before=True
            status, injected = req_json(
                "POST",
                "/api/sim/inject",
                payload={"preset": "standard_pilot", "seed": 99, "reset_before": True},
                token=admin_tok,
            )
            self.assertEqual(status, 201)
            self.assertEqual(len(injected["batches"]), 3)

            # DB count reflects injected simulated rows
            status, presets_after = req_json("GET", "/api/sim/presets", token=admin_tok)
            self.assertEqual(status, 200)
            first_count = presets_after["current_simulated_raw_count"]
            self.assertGreater(first_count, 0)

            # Second inject with reset_before=False accumulates cleanly (no duplicate-key collision)
            status, injected2 = req_json(
                "POST",
                "/api/sim/inject",
                payload={"preset": "standard_pilot", "seed": 99, "reset_before": False},
                token=admin_tok,
            )
            self.assertEqual(status, 201)
            status, presets_after2 = req_json("GET", "/api/sim/presets", token=admin_tok)
            self.assertEqual(status, 200)
            self.assertGreater(presets_after2["current_simulated_raw_count"], first_count)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
