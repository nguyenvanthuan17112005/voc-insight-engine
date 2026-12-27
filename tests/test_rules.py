import unittest

from voc.rules import analyze_text


class RulesTests(unittest.TestCase):
    def test_priority_flags_and_exact_spans(self):
        text = "Motor MTR-100 bị nóng bất thường, có mùi khét khi chạy."
        result = analyze_text(text)

        rule_ids = {f["rule_id"] for f in result["priority_flags"]}
        self.assertIn("P06", rule_ids)
        self.assertIn("P07", rule_ids)
        self.assertIn("reported_product_concern", result["themes"])
        self.assertEqual(result["sentiment_hint"], "negative")

        for ev in result["evidence"]:
            self.assertEqual(text[ev["start"]:ev["end"]], ev["quote"])

    def test_accent_insensitive_matching_preserves_original_span(self):
        text = "giao hang tre qua, khong ai bao truoc"
        result = analyze_text(text)

        self.assertIn("delivery_communication", result["themes"])
        self.assertTrue(len(result["evidence"]) > 0)
        for ev in result["evidence"]:
            self.assertEqual(text[ev["start"]:ev["end"]], ev["quote"])

    def test_neutral_text_has_no_priority_flags(self):
        result = analyze_text("Cảm ơn bộ phận hỗ trợ đã gửi thông tin.")
        self.assertEqual(result["priority_flags"], [])

    def test_no_false_positive_on_diacritics_or_substrings(self):
        text = "Sản phẩm tôi vừa mua hôm qua, hôm nay tôi mở lên mà nó không lên"
        result = analyze_text(text)

        self.assertEqual(result["priority_flags"], [])
        self.assertIn("reported_product_concern", result["themes"])
        quotes = [e["quote"] for e in result["evidence"]]
        self.assertIn("không lên", quotes)
        self.assertNotIn("nó", quotes)
        self.assertNotIn("hông", quotes)

    def test_running_machine_does_not_trigger_fire_priority(self):
        result = analyze_text("Máy chạy ổn định, không có vấn đề gì.")
        self.assertEqual(result["priority_flags"], [])

    def test_aspect_sentiments_for_mixed_feedback(self):
        text = "Báo giá rõ ràng lắm nhưng giao hàng trễ quá."
        result = analyze_text(text)
        self.assertIn("quotation_clarity", result["themes"])
        self.assertIn("delivery_communication", result["themes"])
        self.assertEqual(result["aspect_sentiments"]["quotation_clarity"], "positive")
        self.assertEqual(result["aspect_sentiments"]["delivery_communication"], "negative")

    def test_shorthand_counts_as_the_full_theme_keyword(self):
        for text, theme in (
            ("GH trễ, ko ai báo.", "delivery_communication"),
            ("BG gửi chậm.", "quotation_clarity"),
            ("KTV hỗ trợ tốt.", "service_coordination"),
            ("Chưa có hdsd.", "product_documentation"),
        ):
            result = analyze_text(text)
            self.assertIn(theme, result["themes"], text)
            for ev in result["evidence"]:
                self.assertEqual(text[ev["start"]:ev["end"]], ev["quote"])

    def test_shorthand_inside_a_product_code_is_ignored(self):
        result = analyze_text("Mã BG-200 và GH/12 trên tem.")
        self.assertNotIn("quotation_clarity", result["themes"])
        self.assertNotIn("delivery_communication", result["themes"])

    def test_mixed_english_terms(self):
        hot = analyze_text("Inverter bị overheating.")
        self.assertEqual(hot["aspect_sentiments"]["reported_product_concern"], "negative")
        offline = analyze_text("PLC không online được sau khi cài.")
        self.assertIn("reported_product_concern", offline["themes"])
        support = analyze_text("Support của team kỹ thuật rất tốt.")
        self.assertIn("response_time", support["themes"])
        self.assertEqual(support["aspect_sentiments"]["service_coordination"], "positive")
    def test_contrast_word_gives_the_silent_clause_the_opposite_polarity(self):
        same = analyze_text("Giao hàng nhanh nhưng tài xế để đồ giữa sân.")
        self.assertEqual(same["aspect_sentiments"]["delivery_communication"], "mixed")
        self.assertEqual(same["aspect_sentiment_basis"]["delivery_communication"], "contrast")
        other = analyze_text("Báo giá rõ ràng, còn tài liệu thì phải tự đi tìm.")
        self.assertEqual(other["aspect_sentiments"]["quotation_clarity"], "positive")
        self.assertEqual(other["aspect_sentiments"]["product_documentation"], "negative")
        request = analyze_text("Báo giá rõ ràng nhưng xin gửi thêm catalogue.")
        self.assertEqual(request["aspect_sentiments"]["product_documentation"], "neutral")

    def test_complaint_that_never_happened_is_praise(self):
        result = analyze_text("Giao hàng không trễ lần nào.")
        self.assertEqual(result["aspect_sentiments"]["delivery_communication"], "positive")

    def test_question_is_neutral(self):
        result = analyze_text("Khi nào giao hàng thiếu lần trước được bù vậy?")
        self.assertEqual(result["aspect_sentiments"]["delivery_communication"], "neutral")

    def test_upper_case_co_cq_are_certificates(self):
        self.assertIn("product_documentation", analyze_text("CO gửi trễ quá.")["themes"])
        self.assertNotIn("product_documentation", analyze_text("bao gia co chi tiet")["themes"])


if __name__ == "__main__":
    unittest.main()
