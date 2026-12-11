"""Vietnamese interpretation cases taken from the RFP itself.

Sources in SongNhat_Vietnam_Voice_of_Customer_Insight_Engine_RFP.md:
- ANL 03: negation, sarcasm and terse wording need local tests; "an absence of complaint is not
  positive sentiment"; unsupported sentiment goes to needs review.
- ANL 02: do not force an unclear item into a theme.
- Annex B Example A: "quotation was clear but the reply was slow" -> quotation clarity positive,
  response time negative, each with its own span.
- Annex B Example C: a reported motor overheating keeps a priority flag.

Each case runs through the full analysis path (rules, then the local model when it is enabled), so a
model can never silently overwrite a grounded rule decision.
"""

import unittest

from voc.ai.local_model import enrich_with_model
from voc.ai_client import analyze_with_ai_fallback
from voc.rules import analyze_text


class _StubModel:
    """A confident model that disagrees with everything, to prove rule decisions are kept."""

    thresholds = {}
    meta = {"trained_at": "stub"}

    def __init__(self, sentiment="mixed", themes=("quotation_clarity",)):
        self.sentiment = sentiment
        self.themes = list(themes)

    def predict(self, text):
        aspects = {t: {"start": 0, "end": len(text), "quote": text, "sentiment": self.sentiment,
                       "sentiment_confidence": 0.99}
                   for t in ["response_time", "quotation_clarity", "delivery_communication",
                             "product_documentation", "service_coordination", "reported_product_concern"]}
        return {"themes": self.themes, "theme_probs": {t: 0.99 for t in aspects}, "aspects": aspects,
                "sentiment": self.sentiment, "sentiment_confidence": 0.99}


def analyze(text):
    return analyze_with_ai_fallback(text, use_ai=True)


class RfpVietnameseExampleTests(unittest.TestCase):
    def test_example_a_quotation_clear_reply_slow(self):
        r = analyze("Báo giá rõ ràng nhưng phản hồi chậm")
        self.assertEqual(r["aspect_sentiments"].get("quotation_clarity"), "positive")
        self.assertEqual(r["aspect_sentiments"].get("response_time"), "negative")
        labels = {e["label"] for e in r["evidence"] if e["type"] == "theme"}
        self.assertTrue({"quotation_clarity", "response_time"} <= labels, "each aspect keeps its own span")

    def test_absence_of_complaint_is_not_positive(self):
        for text in ("Không có gì phàn nàn", "Khách hàng không phàn nàn gì thêm."):
            r = analyze(text)
            self.assertNotIn("positive", r["aspect_sentiments"].values(), text)
            self.assertNotEqual(r["sentiment_hint"], "positive", text)
            self.assertTrue(r["needs_review"], text)

    def test_negated_complaint_is_neutral_not_negative_or_positive(self):
        for text, theme in (("Giao hàng không hề trễ", "delivery_communication"),
                            ("Giao hàng không trễ", "delivery_communication"),
                            ("Hỗ trợ không chậm", "response_time")):
            r = analyze(text)
            self.assertEqual(r["aspect_sentiments"].get(theme), "neutral", text)

    def test_negated_complaint_does_not_borrow_other_clause_polarity(self):
        r = analyze("Giao hàng không trễ, báo giá rõ ràng")
        self.assertEqual(r["aspect_sentiments"].get("delivery_communication"), "neutral")
        self.assertEqual(r["aspect_sentiments"].get("quotation_clarity"), "positive")

    def test_negated_positive_is_negative(self):
        r = analyze("Báo giá chưa rõ ràng")
        self.assertEqual(r["aspect_sentiments"].get("quotation_clarity"), "negative")

    def test_sarcasm_goes_to_review(self):
        r = analyze("Ừ, giao nhanh thật, đợi 2 tuần mới tới")
        self.assertTrue(r["needs_review"])
        self.assertNotEqual(r["aspect_sentiments"].get("delivery_communication"), "positive")

    def test_code_mixed_delivery_delay_is_negative(self):
        r = analyze("Delivery lâu hơn dự kiến nhưng sp ok.")
        self.assertIn("delivery_communication", r["themes"])
        self.assertEqual(r["aspect_sentiments"].get("delivery_communication"), "negative")

    def test_example_c_overheating_keeps_priority_flag(self):
        r = analyze("Khách báo động cơ bị quá nhiệt")
        self.assertTrue(r["priority_flags"])
        self.assertEqual(r["aspect_sentiments"].get("reported_product_concern"), "negative")

    # --- merge policy, independent of whichever model is trained on this machine ---------------

    def test_confident_model_cannot_overwrite_grounded_rule_sentiment(self):
        text = "Báo giá rõ ràng nhưng phản hồi chậm"
        out = enrich_with_model(analyze_text(text), text, _StubModel(sentiment="mixed"))
        self.assertEqual(out["aspect_sentiments"]["response_time"], "negative")
        self.assertEqual(out["aspect_sentiments"]["quotation_clarity"], "positive")

    def test_model_cannot_add_theme_to_no_complaint_statement(self):
        text = "Không có gì phàn nàn"
        out = enrich_with_model(analyze_text(text), text, _StubModel(sentiment="positive"))
        self.assertEqual(out["themes"], [])
        self.assertTrue(out["needs_review"])

    def test_model_still_fills_aspects_without_rule_cues(self):
        text = "Báo giá gửi hôm qua"  # theme keyword, no sentiment cue
        base = analyze_text(text)
        self.assertEqual(base["aspect_sentiment_basis"].get("quotation_clarity"), "fallback")
        out = enrich_with_model(base, text, _StubModel(sentiment="negative"))
        self.assertEqual(out["aspect_sentiments"]["quotation_clarity"], "negative")


if __name__ == "__main__":
    unittest.main()
