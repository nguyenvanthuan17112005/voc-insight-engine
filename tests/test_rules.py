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

    def test_safety_and_stoppage_unaccented(self):
        for txt in (
            "day chuyen ngung chay roi, xuong gap giup",
            "Tu dien xet lua, tho so khong dam lai gan.",
            "Vo dong co bi ro dien, tho cham vao bi giat.",
            "Nut dung khan cap cua MTR-100 khong an.",
        ):
            res = analyze_text(txt)
            self.assertTrue(len(res["priority_flags"]) > 0, msg=txt)
            self.assertEqual(res["sentiment_hint"], "negative", msg=txt)

    def test_abbreviations_and_mixed_clauses(self):
        res1 = analyze_text("bg ro ma gh tre qua")
        self.assertIn("quotation_clarity", res1["themes"])
        self.assertIn("delivery_communication", res1["themes"])

        res2 = analyze_text("Báo giá gọn gàng, tiếc là tài liệu kèm theo toàn tiếng Anh.")
        self.assertIn("quotation_clarity", res2["themes"])
        self.assertIn("product_documentation", res2["themes"])
        self.assertEqual(res2["sentiment_hint"], "mixed")

    def test_double_negation_and_sarcasm_and_questions(self):
        pos = analyze_text("Chưa bao giờ nhắn mà không được trả lời.")
        self.assertEqual(pos["sentiment_hint"], "positive")

        pos2 = analyze_text("Giao hàng chưa sai hẹn bữa nào.")
        self.assertEqual(pos2["sentiment_hint"], "positive")

        sarc = analyze_text("Bên mình trả lời nhanh ghê, mới có 3 ngày chứ mấy.")
        self.assertEqual(sarc["sentiment_hint"], "negative")

        sarc2 = analyze_text("MTR-100 tiết kiệm điện thật, vì có chạy được đâu.")
        self.assertEqual(sarc2["sentiment_hint"], "negative")

        q = analyze_text("Cho em hỏi gửi yêu cầu qua mail hay gọi điện thì được trả lời sớm hơn?")
        self.assertEqual(q["sentiment_hint"], "neutral")


if __name__ == "__main__":
    unittest.main()
