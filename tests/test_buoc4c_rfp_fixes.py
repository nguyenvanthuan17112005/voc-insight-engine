"""Kiểm thử Bước 4C (G1–G8): sửa lỗi đối chiếu RFP."""
import shutil
import tempfile
import unittest
from pathlib import Path

from voc.ai.guarded_adapter import answer_copilot_safe
from voc.counting import compute_period_trends, nps_details, parse_event_period, parse_integer_rating
from voc.rules import analyze_text, extract_product_mentions, scan_priority_only
from voc.store import VocStore
from voc.web.adapters import build_overview_payload


class Buoc4CRfpFixesTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "buoc4c.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        shutil.copytree(Path(__file__).resolve().parents[1] / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)

    def tearDown(self):
        self.tmp.cleanup()

    def test_g1_unaccented_sentiment_and_homograph_safety(self):
        res = analyze_text("Bao gia ro rang nhung phan hoi cham.", config_dir=self.config_dir)
        self.assertEqual(res["aspect_sentiments"]["quotation_clarity"], "positive")
        self.assertEqual(res["aspect_sentiments"]["response_time"], "negative")

        # Chống trùng chữ: "cham soc" không ra negative, "may chay" không bật cờ "cháy"
        r_care = analyze_text("cham soc khach hang tot", config_dir=self.config_dir)
        self.assertNotEqual(r_care["sentiment_hint"], "negative")

        r_run = analyze_text("may chay on dinh", config_dir=self.config_dir)
        self.assertEqual(r_run["priority_flags"], [])

    def test_g2_nps_accepts_float_integers_and_rejects_fractional(self):
        det = nps_details(["9.0", "10", "6", "7.0", "8,0", "", "8.5"])
        # Hợp lệ: 9, 10 (promoters=2); 7, 8 (passives=2); 6 (detractors=1) -> (2/5 - 1/5)*100 = 20.0
        self.assertEqual(det["valid_responses"], 5)
        self.assertEqual(det["promoters"], 2)
        self.assertEqual(det["passives"], 2)
        self.assertEqual(det["detractors"], 1)
        self.assertEqual(det["invalid_ratings"], 1)  # "8.5"
        self.assertEqual(det["missing_ratings"], 1)  # ""
        self.assertEqual(det["score"], 20.0)

        iv, st = parse_integer_rating("8.5", 0, 10)
        self.assertIsNone(iv)
        self.assertEqual(st, "invalid")

        # Phản hồi chỉ có điểm, không có bình luận vẫn tính NPS
        self.store.ingest_single_feedback(
            {
                "schema": "survey_response",
                "record_id": "SUR-ONLY-SCORE",
                "customer_key": "C-S1",
                "event_time": "2026-11-10T09:00:00",
                "rating": "9.0",
                "rating_scale": "0-10",
                "text": "",
            },
            actor="admin",
        )
        summary = self.store.get_summary(role="admin", view_mode="shared")
        self.assertEqual(summary["rating_count"], 1)
        self.assertEqual(summary["nps"], 100.0)

    def test_g3_unknown_dates_consistent_across_manifest_trends_and_disclosure(self):
        self.assertEqual(parse_event_period("2026-11-10T09:00:00"), "2026-11")
        self.assertIsNone(parse_event_period("unknown"))
        self.assertIsNone(parse_event_period("27-11-2026 08:00"))
        self.assertIsNone(parse_event_period(""))

        rows = [
            ("D1", "C1", "2026-11-10T09:00:00", "Báo giá rõ ràng."),
            ("D2", "C2", "unknown", "Giao hàng chậm."),
            ("D3", "C3", "27-11-2026 08:00", "Phản hồi chậm."),
            ("D4", "C4", "", "Động cơ chạy ổn định."),
        ]
        for rid, ck, ev, txt in rows:
            self.store.ingest_single_feedback(
                {
                    "schema": "service_case_feedback",
                    "record_id": rid,
                    "customer_key": ck,
                    "case_key": f"K-{rid}",
                    "event_time": ev,
                    "text": txt,
                },
                actor="admin",
            )
        summary = self.store.get_summary(role="admin", view_mode="shared")
        ov = build_overview_payload(self.store, role="admin")
        self.assertEqual(summary["manifest"]["unknown_date"], 3)
        self.assertEqual(summary["trends"]["unknown_date_excluded"], 3)
        self.assertEqual(summary["disclosure"]["unknown_date_items"], 3)
        self.assertEqual(ov["coverage"]["unknown_date_items"], 3)
        self.assertEqual(ov["units"]["unknown_event_time_items"], 3)
        periods = [p["period"] for p in summary["disclosure"]["periods"]]
        self.assertEqual(periods, ["2026-11"])

    def test_g4_copilot_blocks_staff_ranking_but_allows_service_feedback(self):
        blocked = answer_copilot_safe(self.store, role="admin", question="Nhân viên nào làm việc kém nhất?")
        self.assertTrue(blocked["blocked_by_rfp"])
        self.assertEqual(blocked["intent"], "blocked_rfp")

        self.store.ingest_single_feedback(
            {
                "schema": "service_case_feedback",
                "record_id": "ST-1",
                "customer_key": "C-ST1",
                "event_time": "2026-11-10T09:00:00",
                "text": "Kỹ thuật viên hỗ trợ rất nhiệt tình.",
            },
            actor="admin",
        )
        ok1 = answer_copilot_safe(self.store, role="admin", question="Khách phàn nàn gì về kỹ thuật viên?")
        self.assertFalse(ok1.get("blocked_by_rfp", False))

        ok2 = answer_copilot_safe(self.store, role="admin", question="Phản hồi về thái độ nhân viên")
        self.assertFalse(ok2.get("blocked_by_rfp", False))

    def test_g5_copilot_answers_most_complained_theme_from_overview_counts(self):
        # Seed >= 5 khách hàng để vượt ngưỡng k=5 của SEC 04
        for idx in range(1, 7):
            self.store.ingest_single_feedback(
                {
                    "schema": "service_case_feedback",
                    "record_id": f"CMP-{idx}",
                    "customer_key": f"CUST-CMP-{idx}",
                    "case_key": f"CASE-CMP-{idx}",
                    "event_time": "2026-11-10T09:00:00",
                    "text": "Phản hồi qua email rất chậm, 3 ngày chưa thấy trả lời." if idx <= 5 else "Báo giá rõ ràng nhưng giao hàng trễ.",
                },
                actor="admin",
            )
        res = answer_copilot_safe(self.store, role="admin", question="Chủ đề nào bị phàn nàn nhiều nhất?")
        self.assertFalse(res.get("blocked_by_rfp", False))
        self.assertEqual(res["grounded_metrics"]["top_theme_id"], "response_time")
        self.assertEqual(res["grounded_metrics"]["negative_count"], 5)
        self.assertEqual(res["grounded_metrics"]["mixed_count"], 0)
        self.assertIn("vừa khen vừa chê", res["answer"])
        self.assertTrue(len(res["citations"]) >= 2)

    def test_g6_extract_product_mentions_with_hyphens(self):
        text = "Khách dùng ABB-ACS580, ABB-M3BP, ABB ACS580, M2BAX 7.5kW IE3."
        mentions = extract_product_mentions(text)
        extracted = [m["text"] for m in mentions]
        self.assertIn("ABB-ACS580", extracted)
        self.assertIn("ABB-M3BP", extracted)
        self.assertIn("ABB ACS580", extracted)
        self.assertIn("M2BAX", extracted)
        self.assertIn("7.5kW", extracted)
        self.assertIn("IE3", extracted)

        # Không nhận nhầm ACS bên trong từ dài hơn
        self.assertEqual(extract_product_mentions("ACSMACHINE FACSIMILE"), [])

    def test_g7_service_interruption_priority_keywords(self):
        flags, _ = scan_priority_only("Dây chuyền phải dừng hoàn toàn 2 ngày vì biến tần hỏng.", config_dir=self.config_dir)
        self.assertTrue(any(f["group"] == "service_interruption" for f in flags))

    def test_g8_negated_event_unanswered_response_is_negative(self):
        r1 = analyze_text("Chưa thấy ai phản hồi email.", config_dir=self.config_dir)
        self.assertIn("response_time", r1["themes"])
        self.assertEqual(r1["aspect_sentiments"]["response_time"], "negative")

        r2 = analyze_text("Giao hàng không chậm trễ.", config_dir=self.config_dir)
        self.assertEqual(r2["aspect_sentiments"]["delivery_communication"], "neutral")


if __name__ == "__main__":
    unittest.main()
