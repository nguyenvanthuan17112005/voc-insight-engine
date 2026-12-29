"""Unit tests for G0/DEL 01 historical coverage, DAT 07 freshness/periods, and ANL 06 trends."""
import unittest

from voc.counting import compute_period_trends as trends_from_counting
from voc.historical_coverage import compute_historical_coverage, compute_period_trends


class HistoricalCoverageTests(unittest.TestCase):
    def test_ready_for_g0_when_all_weeks_and_channels_present(self):
        items = [
            {"event_time": "2026-12-08T09:00:00", "channel": "service_case", "case_key": "K1", "customer_key": "C1"},
            {"event_time": "2026-12-09T10:00:00", "channel": "survey", "case_key": "K2", "customer_key": "C2"},
            {"event_time": "2026-12-15T11:00:00", "channel": "service_case", "case_key": "K3", "customer_key": "C3"},
            {"event_time": "2026-12-16T12:00:00", "channel": "survey", "case_key": "K4", "customer_key": "C4"},
            {"event_time": "2026-12-22T08:00:00", "channel": "service_case", "case_key": "K5", "customer_key": "C5"},
            {"event_time": "2026-12-23T08:00:00", "channel": "survey", "case_key": "K6", "customer_key": "C6"},
            {"event_time": "2026-12-28T08:00:00", "channel": "service_case", "case_key": "K7", "customer_key": "C7"},
            {"event_time": "2026-12-28T09:00:00", "channel": "survey", "case_key": "K8", "customer_key": "C8"},
        ]
        res = compute_historical_coverage(
            items,
            expected_channels=["service_case", "survey"],
            as_of_date="2026-12-28",
            target_weeks=4,
            extraction_time="2026-12-28T08:00:00",
            import_time="2026-12-28T10:00:00",
        )
        self.assertEqual(res["readiness_status"], "READY_FOR_G0")
        self.assertEqual(res["weeks_with_data"], 4)
        self.assertEqual(res["week_coverage_pct"], 100.0)
        self.assertEqual(res["missing_weeks"], [])
        self.assertEqual(res["unknown_date_excluded"], 0)
        self.assertEqual(res["out_of_window_items"], 0)
        self.assertFalse(res["is_stale"])
        self.assertEqual(res["channel_coverage"]["service_case"]["coverage_pct"], 100.0)
        self.assertEqual(res["channel_coverage"]["survey"]["coverage_pct"], 100.0)

    def test_partial_history_with_missing_week_unknown_and_stale(self):
        items = [
            {"event_time": "2026-12-08", "channel": "service_case"},
            {"event_time": "2026-12-09", "channel": "survey"},
            # 2026-W51 intentionally missing
            {"event_time": "2026-12-22", "channel": "service_case"},
            {"event_time": "2026-12-28", "channel": "service_case"},
            {"event_time": "2026-11-01", "channel": "service_case"},  # out of 4-week window
            {"event_time": "unknown", "channel": "survey"},
            {"event_time": "", "channel": "survey"},
        ]
        res = compute_historical_coverage(
            items,
            expected_channels=["service_case", "survey", "correspondence"],
            as_of_date="2026-12-28",
            target_weeks=4,
            extraction_time="2026-12-22T09:00:00",
            import_time="2026-12-28T09:00:00",  # > 2 business days
        )
        self.assertEqual(res["readiness_status"], "PARTIAL_HISTORY_NARROW_OR_EXTEND")
        self.assertEqual(res["weeks_with_data"], 3)
        self.assertEqual(res["week_coverage_pct"], 75.0)
        self.assertEqual(res["missing_weeks"], ["2026-W51"])
        self.assertEqual(res["unknown_date_excluded"], 2)
        self.assertEqual(res["out_of_window_items"], 1)
        self.assertTrue(res["is_stale"])
        self.assertEqual(res["channel_coverage"]["correspondence"]["weeks_present"], 0)
        self.assertEqual(res["channel_coverage"]["correspondence"]["coverage_pct"], 0.0)

    def test_missing_history_blocked(self):
        res = compute_historical_coverage(
            [{"event_time": "unknown", "channel": "service_case"}],
            expected_channels=["service_case"],
            as_of_date="2026-12-28",
            target_weeks=4,
        )
        self.assertEqual(res["readiness_status"], "MISSING_HISTORY_BLOCKED")
        self.assertEqual(res["weeks_with_data"], 0)
        self.assertEqual(res["week_coverage_pct"], 0.0)
        self.assertEqual(len(res["missing_weeks"]), 4)
        self.assertIsNone(res["is_stale"])

    def test_invalid_inputs_raise(self):
        with self.assertRaises(ValueError):
            compute_historical_coverage([], target_weeks=0)
        with self.assertRaises(ValueError):
            compute_historical_coverage([], as_of_date="not-a-date")

    def test_trends_reexport_backward_compatible(self):
        self.assertIs(compute_period_trends, trends_from_counting)


if __name__ == "__main__":
    unittest.main()
