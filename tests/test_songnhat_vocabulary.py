"""SongNhat industry vocabulary (draft, pending sales/service owner approval) and product mentions.

Sentences are typical of SongNhat's catalogue and services on songnhat.com.vn: ABB motors and drives,
Dodge gear units and bearings, motor rewinding, CO/CQ documents, stock questions. Before the draft
vocabulary, half of them got no theme at all.
"""
import unittest

from voc.ai.guarded_adapter import analyze_guarded
from voc.rules import analyze_text, extract_product_mentions


class SongNhatVocabularyTests(unittest.TestCase):
    def assertAspects(self, text, expected):
        got = analyze_text(text)["aspect_sentiments"]
        for theme, sentiment in expected.items():
            self.assertEqual(got.get(theme), sentiment, f"{text!r}: {got}")

    def test_rewound_motor_still_vibrating(self):
        self.assertAspects(
            "Motor M2BAX 15kW quấn dây lại xong vẫn rung mạnh",
            {"service_coordination": "negative", "reported_product_concern": "negative"},
        )

    def test_bearing_noise(self):
        self.assertAspects("Bạc đạn Dodge thay được 2 tháng đã kêu", {"reported_product_concern": "negative"})

    def test_missing_co_cq(self):
        self.assertAspects("Chưa nhận được CO/CQ cho lô motor ABB", {"product_documentation": "negative"})

    def test_unclear_quotation_is_negative_not_neutral(self):
        self.assertAspects(
            "Báo giá quấn lại motor chưa ghi rõ thời gian bảo hành", {"quotation_clarity": "negative"}
        )

    def test_missed_appointment_is_negative_not_neutral(self):
        self.assertAspects("Kỹ thuật viên lắp encoder không đúng hẹn", {"service_coordination": "negative"})

    def test_workshop_service_praised(self):
        self.assertAspects(
            "Xưởng quấn dây làm nhanh, kỹ thuật viên rất chu đáo", {"service_coordination": "positive"}
        )

    def test_location_and_delivery_words_do_not_add_service_theme(self):
        # Measured false positives that were removed from the draft vocabulary.
        for text in (
            "Máy biến tần chạy nóng và có mùi khét ở tủ điện",
            "Hàng linh kiện đã được giao đúng hẹn trong 3 ngày",
            "Nhân viên tư vấn nhiệt tình",
        ):
            self.assertNotIn("service_coordination", analyze_text(text)["themes"], text)

    def test_symptoms_do_not_raise_safety_priority(self):
        # Whether vibration or over-current is a priority is the owner's decision (ANL 05); the draft
        # vocabulary only records them as reported concerns.
        for text in ("Motor vẫn rung mạnh", "Biến tần ACS580 báo lỗi quá dòng"):
            self.assertFalse(analyze_text(text)["priority_flags"], text)


class ProductMentionTests(unittest.TestCase):
    def kinds(self, text):
        return [(m["kind"], m["text"]) for m in extract_product_mentions(text)]

    def test_models_ratings_and_brands_keep_source_wording(self):
        self.assertEqual(
            self.kinds("Biến tần ACS580 và ACH 580, motor IE3 7.5kW, hộp số Tigear-2 Dodge"),
            [
                ("model", "ACS580"),
                ("model", "ACH 580"),
                ("efficiency", "IE3"),
                ("rating", "7.5kW"),
                ("model", "Tigear-2"),
                ("brand", "Dodge"),
            ],
        )

    def test_offsets_point_at_the_mention(self):
        text = "Motor M2BAX 15kW bị nóng"
        for m in extract_product_mentions(text):
            self.assertEqual(text[m["start"]:m["end"]], m["text"])

    def test_no_false_mentions_in_plain_words(self):
        self.assertEqual(self.kinds("Giao hàng trễ, phản hồi chậm"), [])
        self.assertEqual(self.kinds("absolute kw"), [])

    def test_mentions_do_not_change_themes_or_sentiment(self):
        with_code = analyze_text("Giao hàng ACS580 trễ")
        without = analyze_text("Giao hàng trễ")
        self.assertEqual(with_code["aspect_sentiments"], without["aspect_sentiments"])

    def test_analyze_endpoint_returns_mentions(self):
        res = analyze_guarded("Biến tần ACS580 báo lỗi quá dòng")
        self.assertEqual([m["text"] for m in res["product_mentions"]], ["ACS580"])


if __name__ == "__main__":
    unittest.main()
