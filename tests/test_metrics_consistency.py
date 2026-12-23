"""QA-001: Metrics consistency across /api/overview, /api/explorer, /api/review-queue, get_summary, and CSV export."""
import csv
import io
import json
import shutil
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

from voc.store import VocStore
from voc.web.adapters import render_report_csv
from voc.web.app import create_server


class MetricsConsistencyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "seed_copy.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        repo_root = Path(__file__).resolve().parents[1]
        shutil.copy(repo_root / "data" / "seed" / "voc_demo.db", self.db_path)
        shutil.copytree(repo_root / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.port = self.server.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.admin_tok = self._login("admin", "admin123")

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
            raw = resp.read()
            ctype = resp.headers.get("Content-Type", "")
            if "application/json" in ctype:
                return resp.status, json.loads(raw.decode("utf-8"))
            return resp.status, raw

    def _login(self, username, password):
        _, body = self._req("POST", "/api/auth/login", {"username": username, "password": password})
        return body["token"]

    def test_seed_db_units_cases_customers_aspects_and_csv_match(self):
        code, ov = self._req("GET", "/api/overview", token=self.admin_tok)
        self.assertEqual(code, 200)
        units = ov["units"]
        self.assertEqual(units["item_count"], 897)
        self.assertEqual(units["known_case_count"], 299)
        self.assertEqual(units["known_customer_count"], 35)  # "unknown" is not a customer
        self.assertEqual(units["total_aspect_labels"], 1291)
        self.assertEqual(units["needs_review_items"], 289)
        self.assertEqual(units["unreviewed_items"], 897)
        self.assertIsInstance(units["reviewed_items"], int)
        self.assertEqual(units["reviewed_items"], 0)

        # DATA-002: aspect_sentiment_overview sums to 1291
        asp_sum = sum(ov["aspect_sentiment_overview"].values())
        self.assertEqual(asp_sum, 1291)

        # DATA-001: theme case_count is distinct case_key, not 36 customers
        summary = self.store.get_summary(role="admin", view_mode="shared")
        self.assertEqual(units["needs_review_items"], summary["review_counts"]["needs_review"])
        summary_by_theme = {t["theme_name"]: t for t in summary["themes"]}
        for th in ov["themes"]:
            s_th = summary_by_theme[th["theme_id"]]
            self.assertEqual(th["case_count"], s_th["distinct_cases"])
            self.assertEqual(th["customer_count"], s_th["distinct_customers"])
        # At least one theme has distinct_cases > 36 (distinguishing cases from 36 customers)
        self.assertTrue(any((t["case_count"] or 0) > 36 for t in ov["themes"]))

        # DATA-003: CSV export matches overview and get_summary
        code, rep = self._req("POST", "/api/reports", {"title": "Consistency Check", "notes": ""}, token=self.admin_tok)
        self.assertEqual(code, 201)
        csv_bytes = render_report_csv(rep, summary, redact_contact=False)
        rows = list(csv.reader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
        csv_counts = {r[1]: int(r[2]) for r in rows if r and r[0] == "counts"}
        self.assertEqual(csv_counts["valid_items"], units["item_count"])
        self.assertEqual(csv_counts["distinct_cases"], units["known_case_count"])
        self.assertEqual(csv_counts["distinct_customers"], units["known_customer_count"])
        self.assertEqual(csv_counts["needs_review"], units["needs_review_items"])
        self.assertEqual(csv_counts["priority_flagged"], units["priority_flagged_items"])

    def test_bus001_overview_filters_match_explorer(self):
        # Future period -> 0 items on both /api/overview and /api/explorer
        _, ov_empty = self._req("GET", "/api/overview?period=2099-01", token=self.admin_tok)
        _, ex_empty = self._req("GET", "/api/explorer?period=2099-01", token=self.admin_tok)
        self.assertEqual(ov_empty["units"]["item_count"], 0)
        self.assertEqual(ex_empty["total"], 0)

        # Real channel filter -> overview item_count == explorer total
        _, ov_all = self._req("GET", "/api/overview", token=self.admin_tok)
        ch = ov_all["filter_options"]["channels"][0]
        _, ov_ch = self._req("GET", f"/api/overview?channel={ch}", token=self.admin_tok)
        _, ex_ch = self._req("GET", f"/api/explorer?channel={ch}", token=self.admin_tok)
        self.assertGreater(ov_ch["units"]["item_count"], 0)
        self.assertLess(ov_ch["units"]["item_count"], ov_all["units"]["item_count"])
        self.assertEqual(ov_ch["units"]["item_count"], ex_ch["total"])

    def test_ai001_and_bus002_no_fake_confidence_and_priority_queue_order(self):
        _, rq = self._req("GET", "/api/review/queue?limit=100", token=self.admin_tok)
        self.assertEqual(rq["total_matching"], 289)
        self.assertEqual(rq["priority_total"], 67)
        self.assertEqual(rq["unreviewed_total"], 897)
        items = rq["items"]
        self.assertEqual(len(items), 100)
        # First 67 items in default queue must all be priority items (priority -> needs_review -> newest)
        self.assertTrue(all(it["priority_flag"] for it in items[:67]))
        self.assertFalse(any(it["priority_flag"] for it in items[67:]))
        # No hardcoded 0.85 confidence
        for it in items:
            for asp in it["aspects"]:
                self.assertIsNone(asp["confidence"])

    def test_v2_evidence_span_populated_for_reviewer_and_redacted_for_analyst(self):
        rev_tok = self._login("reviewer", "reviewer123")
        ana_tok = self._login("analyst", "analyst123")
        _, ex_rev = self._req("GET", "/api/explorer?page=1&page_size=20", token=rev_tok)
        _, ex_ana = self._req("GET", "/api/explorer?page=1&page_size=20", token=ana_tok)

        rev_with_span = [
            a for it in ex_rev["items"] for a in it["aspects"] if a["evidence_span"]
        ]
        self.assertGreater(len(rev_with_span), 0, "Expected non-empty evidence_span for reviewer")
        self.assertTrue(any(a["span_end"] > a["span_start"] for a in rev_with_span))

        ana_with_span = [
            a for it in ex_ana["items"] for a in it["aspects"] if a["evidence_span"]
        ]
        self.assertEqual(ana_with_span, [], "Analyst must receive empty evidence_span")


if __name__ == "__main__":
    unittest.main()
