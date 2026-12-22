"""Khen chê của chủ đề do mô hình tìm thêm: từ khen chê trong chính vế câu đó được ưu tiên hơn mô hình."""
import unittest

from voc.ai.local_model import enrich_with_model
from voc.rules import analyze_text

THEME = "delivery_communication"


class FakeModel:
    """Finds one theme in the given clause and always guesses the same sentiment, very sure of itself."""

    thresholds = {}
    meta = {}

    def __init__(self, clause, guess, theme=THEME):
        self.clause, self.guess, self.theme = clause, guess, theme

    def predict(self, text):
        start = text.index(self.clause)
        aspect = {"sentiment": self.guess, "sentiment_confidence": 0.95, "start": start,
                  "end": start + len(self.clause), "quote": self.clause}
        return {"themes": [self.theme], "theme_probs": {self.theme: 0.95}, "aspects": {self.theme: aspect},
                "sentiment": self.guess, "sentiment_confidence": 0.95}


class ClauseSentimentTests(unittest.TestCase):
    def judge(self, text, clause, guess):
        out = enrich_with_model(analyze_text(text), text, FakeModel(clause, guess))
        return out["aspect_sentiments"][THEME]

    def test_words_in_the_clause_beat_a_wrong_model_guess(self):
        self.assertEqual(self.judge("Xe tới đúng lịch, rất tiện.", "Xe tới đúng lịch", "negative"), "positive")
        self.assertEqual(self.judge("Xe tới quá lâu.", "Xe tới quá lâu", "positive"), "negative")

    def test_later_clause_without_its_own_theme_still_counts(self):
        self.assertEqual(self.judge("Xe tới đúng lịch nhưng thùng bị móp.", "Xe tới đúng lịch", "positive"), "mixed")

    def test_clause_about_another_theme_does_not_leak_in(self):
        text = "Xe tới đúng lịch nhưng tài liệu còn thiếu."
        out = enrich_with_model(analyze_text(text), text, FakeModel("Xe tới đúng lịch", "mixed"))
        self.assertEqual(out["aspect_sentiments"][THEME], "positive")
        self.assertEqual(out["aspect_sentiments"]["product_documentation"], "negative")

    def test_plain_request_is_neutral_and_an_aim_is_not_praise(self):
        self.assertEqual(self.judge("Cho hỏi xe tuần sau tới chưa ạ?", "Cho hỏi xe tuần sau tới chưa ạ", "negative"), "neutral")
        aim = "Xe đang trên đường, đảm bảo hoạt động ổn định"
        self.assertEqual(self.judge(aim + ".", aim, "neutral"), "neutral")

    def test_model_still_decides_when_no_word_helps(self):
        self.assertEqual(self.judge("Xe tới lúc nửa đêm.", "Xe tới lúc nửa đêm", "negative"), "negative")


if __name__ == "__main__":
    unittest.main()
