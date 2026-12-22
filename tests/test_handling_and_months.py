"""Assigning a priority item from its own screen, month options and month-over-month comparison."""
import datetime
import tempfile
import unittest
from pathlib import Path

from voc.ai.guarded_adapter import _parse_month_comparison, answer_copilot_safe
from voc.store import VocStore
from voc.web.adapters import build_explorer_payload, build_item_payload, build_overview_payload

ROOT_DIR = Path(__file__).resolve().parents[1]
URGENT = "Tủ điện bốc khói, có nguy cơ cháy nổ."


class HandlingAndMonthsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        config_dir = Path(self.tmp.name) / "configs"
        config_dir.mkdir()
        for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
            (config_dir / fname).write_bytes((ROOT_DIR / "configs" / fname).read_bytes())
        self.store = VocStore(db_path=Path(self.tmp.name) / "h.db", config_dir=config_dir)

    def tearDown(self):
        self.tmp.cleanup()

    def add(self, rid, text, when, customer):
        self.store.ingest_single_feedback(
            {"record_id": rid, "customer_key": customer, "text": text, "event_time": when}, actor="admin"
        )

    def add_months(self, customers=6):
        for n in range(customers):
            self.add(f"REC_OCT_{n:03d}", "Giao hàng trễ, rất thất vọng.", "2026-10-05", f"OCT{n}")
            text = "Giao hàng trễ, rất thất vọng." if n < 3 else "Giao hàng đúng hẹn, rất hài lòng."
            self.add(f"REC_NOV_{n:03d}", text, "2026-11-05", f"NOV{n}")

    def ids(self, **params):
        payload = build_explorer_payload(self.store, "reviewer", {k: [v] for k, v in params.items()})
        return {i["record_id"] for i in payload["items"]}

    def test_assigning_moves_the_item_between_states(self):
        self.add("REC_PRI_001", URGENT, "2026-11-05", "C1")
        self.add("REC_PRI_002", URGENT, "2026-11-06", "C2")
        units = lambda: build_overview_payload(self.store, "reviewer")["units"]
        self.assertEqual((units()["priority_flagged_items"], units()["priority_unassigned_items"]), (2, 2))
        self.assertIsNone(build_item_payload(self.store, "reviewer", "REC_PRI_001")["handling"])

        action = self.store.create_action("Kiểm tra", "", "Tổ kỹ thuật", evidence_ref="REC_PRI_001", review_date="2026-12-30")
        got = build_item_payload(self.store, "reviewer", "REC_PRI_001")["handling"]
        self.assertEqual((got["state"], got["owner"], got["due_date"]), ("open", "Tổ kỹ thuật", "2026-12-30"))
        self.assertEqual((units()["priority_flagged_items"], units()["priority_unassigned_items"]), (2, 1))
        self.assertEqual(self.ids(handling="unassigned"), {"REC_PRI_002"})
        self.assertEqual(self.ids(handling="open"), {"REC_PRI_001"})

        self.store.update_action_status(action["id"], "accepted", reason="Đã nhận việc", actor="reviewer")
        self.store.update_action_status(action["id"], "implemented", outcome_note="Đã thay tủ điện", actor="reviewer")
        self.assertEqual(self.ids(handling="done"), {"REC_PRI_001"})
        self.assertEqual(units()["priority_unassigned_items"], 1)

    def test_rejected_action_leaves_the_item_unassigned(self):
        self.add("REC_PRI_001", URGENT, "2026-11-05", "C1")
        action = self.store.create_action("Kiểm tra", "", "Tổ A", evidence_ref="REC_PRI_001")
        self.store.update_action_status(action["id"], "rejected", reason="Giao nhầm người", actor="reviewer")
        self.assertIsNone(build_item_payload(self.store, "reviewer", "REC_PRI_001")["handling"])

    def test_months_come_from_the_data(self):
        self.add_months()
        self.assertEqual(build_overview_payload(self.store, "analyst")["filter_options"]["periods"], ["2026-10", "2026-11"])

    def test_comparison_is_the_same_with_and_without_a_month_filter(self):
        self.add_months()
        for params in ({}, {"period": ["2026-11"]}):
            with self.subTest(params=params):
                cmp = build_overview_payload(self.store, "analyst", params)["month_comparison"]
                self.assertEqual((cmp["current"]["period"], cmp["previous"]["period"]), ("2026-11", "2026-10"))
                self.assertEqual((cmp["current"]["negative_pct"], cmp["previous"]["negative_pct"]), (50, 100))
                self.assertEqual(cmp["change_points"], -50)
                self.assertTrue(cmp["low_sample"])
        self.assertIsNone(build_overview_payload(self.store, "analyst", {"period": ["2026-10"]})["month_comparison"])

    def test_hidden_months_are_not_compared(self):
        self.add_months(customers=3)
        ov = build_overview_payload(self.store, "analyst")
        self.assertIsNone(ov["month_comparison"])
        for entry in ov["trend_series"]:
            self.assertTrue(entry["suppressed"])
            self.assertEqual((entry["items"], entry["positive"], entry["negative"]), (0, 0, 0))

    def test_copilot_compares_two_months(self):
        self.add_months()
        res = answer_copilot_safe(self.store, role="analyst", question="Tháng 11 so với tháng 10 thay đổi thế nào?")
        self.assertEqual(res["intent"], "month_comparison")
        self.assertIn("giảm 50 điểm", res["answer"])
        self.assertIn("quá ít", res["answer"])
        missing = answer_copilot_safe(self.store, role="analyst", question="So sánh tháng 11 với tháng 9")
        self.assertIn("tháng 09/2026 không có phản hồi", missing["answer"])

    def test_copilot_hides_small_months_from_analysts(self):
        self.add_months(customers=3)
        res = answer_copilot_safe(self.store, role="analyst", question="Tháng 11 so với tháng 10 thay đổi thế nào?")
        self.assertIn("được ẩn", res["answer"])

    def test_month_pairs_are_read_from_the_question(self):
        today, latest = datetime.date(2026, 12, 22), datetime.date(2026, 11, 30)
        cases = {
            "Tháng 11 so với tháng 10 thay đổi thế nào?": ("2026-11", "2026-10"),
            "so sánh tháng 10 và 11": ("2026-11", "2026-10"),
            "Tháng 11 tăng hay giảm so với tháng trước?": ("2026-11", "2026-10"),
            "Tháng này so với tháng trước thế nào?": ("2026-12", "2026-11"),
            "Tháng 1/2027 so với tháng 12/2026": ("2027-01", "2026-12"),
            "Phản hồi tháng 11 nói gì?": None,
            "Tháng trước khách phàn nàn giá tăng?": None,
        }
        for question, expected in cases.items():
            with self.subTest(question=question):
                self.assertEqual(_parse_month_comparison(question, today, latest), expected)


if __name__ == "__main__":
    unittest.main()
