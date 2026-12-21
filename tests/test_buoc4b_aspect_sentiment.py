"""Kiểm thử Bước 4B (F1–F4): cảm xúc khía cạnh không chép từ cả câu, bỏ chữ ký tổ đội cuối câu, từ tích cực mới."""
import unittest

from voc.rules import analyze_text


class Buoc4BAspectSentimentTests(unittest.TestCase):
    def test_rec_srv_00295_exact_aspects_and_no_team_signature_leak(self):
        text = "Báo giá ABB-M3BP minh bạch, dễ đối chiếu nhưng phản hồi qua email chậm, mong được cải thiện. (Tổ bảo trì B #295)"
        res = analyze_text(text)
        self.assertIn("quotation_clarity", res["themes"])
        self.assertIn("response_time", res["themes"])
        self.assertNotIn("service_coordination", res["themes"])
        self.assertEqual(res["aspect_sentiments"]["quotation_clarity"], "positive")
        self.assertEqual(res["aspect_sentiments"]["response_time"], "negative")

    def test_mixed_quote_clarity_and_slow_response_unchanged(self):
        res = analyze_text("Báo giá rõ ràng, nhưng tôi phải chờ quá lâu.")
        self.assertEqual(res["aspect_sentiments"]["quotation_clarity"], "positive")
        self.assertEqual(res["aspect_sentiments"]["response_time"], "negative")

    def test_team_name_inside_body_still_matches_service_coordination(self):
        res = analyze_text("Tổ bảo trì đến trễ 2 ngày.")
        self.assertIn("service_coordination", res["themes"])
        self.assertEqual(res["aspect_sentiments"]["service_coordination"], "negative")

    def test_fallback_aspect_is_neutral_even_when_other_clause_is_negative(self):
        res = analyze_text("Tài liệu kỹ thuật đã gửi qua email, nhưng giao hàng trễ 3 ngày.")
        self.assertIn("product_documentation", res["themes"])
        self.assertIn("delivery_communication", res["themes"])
        self.assertEqual(res["aspect_sentiments"]["product_documentation"], "neutral")
        self.assertEqual(res["aspect_sentiment_basis"]["product_documentation"], "fallback")
        self.assertEqual(res["aspect_sentiments"]["delivery_communication"], "negative")

    def test_negated_new_positive_hints_are_never_positive(self):
        r1 = analyze_text("Báo giá không minh bạch.")
        self.assertIn("quotation_clarity", r1["themes"])
        self.assertNotEqual(r1["aspect_sentiments"]["quotation_clarity"], "positive")

        r2 = analyze_text("Phản hồi chưa kịp thời.")
        self.assertIn("response_time", r2["themes"])
        self.assertNotEqual(r2["aspect_sentiments"]["response_time"], "positive")

    def test_trailing_team_signature_produces_no_evidence_and_preserves_offsets(self):
        text = "Báo giá rõ ràng. (Nhóm kỹ thuật A #12)"
        res = analyze_text(text)
        self.assertNotIn("service_coordination", res["themes"])
        for ev in res["evidence"]:
            self.assertLess(ev["end"], text.index("(Nhóm kỹ thuật A #12)"))
            self.assertEqual(text[ev["start"] : ev["end"]], ev["quote"])


if __name__ == "__main__":
    unittest.main()
