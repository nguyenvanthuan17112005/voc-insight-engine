"""The review queue also catches confident mistakes, samples at random, and opens any single item."""
import unittest

from tests.test_review_decision_labels import ReviewApiCase
from voc.ai.local_model import _doubt_reason
from voc.store import _is_random_check


def _pred(**aspects):
    return {"aspects": {t: {"sentiment": s, "sentiment_confidence": c} for t, (s, c) in aspects.items()}}


class DoubtReasonTests(unittest.TestCase):
    def test_signs_of_a_likely_mistake(self):
        rule = {"a": "rule", "b": "rule", "c": "rule"}
        sent = {"a": "positive", "b": "positive", "c": "positive"}
        sure = _pred(a=("positive", 0.9), b=("positive", 0.9), c=("positive", 0.9))
        self.assertEqual(_doubt_reason(sure, ["a", "b"], sent, rule), "")
        self.assertEqual(_doubt_reason(sure, ["a", "b", "c"], sent, rule), "many_themes")
        self.assertEqual(_doubt_reason(_pred(a=("negative", 0.9)), ["a"], sent, rule), "model_disagrees")
        self.assertEqual(_doubt_reason(_pred(a=("negative", 0.4)), ["a"], sent, rule), "")
        self.assertEqual(_doubt_reason(_pred(a=("positive", 0.4)), ["a"], sent, {}), "weak_sentiment")

    def test_random_check_is_stable_and_about_one_in_twenty(self):
        picked = [i for i in range(4000) if _is_random_check(f"R{i}")]
        self.assertEqual(picked, [i for i in range(4000) if _is_random_check(f"R{i}")])
        self.assertTrue(140 < len(picked) < 260, len(picked))


class QueueApiTests(ReviewApiCase):
    def _set(self, reason, needs=1):
        with self.store._connect() as conn:
            conn.execute(
                "UPDATE items SET needs_review = ?, needs_review_reason = ?, priority_flags_json = '[]' WHERE id = ?",
                (needs, reason, self.item_id),
            )

    def _queue(self, qs="", role="reviewer"):
        code, body = self._req("GET", f"/api/review/queue?mode=needs_review{qs}", role=role)
        self.assertEqual(code, 200)
        return body

    def _decide(self, **extra):
        return self._req("POST", "/api/review/decision", {"item_id": self.item_id, "decision": "approved", **extra}, role="reviewer")

    def test_item_outside_the_queue_can_be_opened_and_corrected(self):
        self._set("", needs=0)
        self.assertEqual(self._queue()["items"], [])
        self.assertEqual([i["record_id"] for i in self._queue("&record=RVD-1")["items"]], ["RVD-1"])
        self.assertEqual(self._queue("&record=NOPE")["items"], [])
        code, _ = self._decide(themes=["service_coordination"], aspect_sentiments={"service_coordination": "positive"}, reason="sai nhãn")
        self.assertEqual(code, 200)
        self.assertEqual(self._queue("&record=RVD-1")["items"][0]["label_stage"], "reviewed")

    def test_random_checks_report_how_many_were_wrong(self):
        self._set("random_check")
        self.assertEqual(self._queue()["random_check"], {"checked": 0, "wrong": 0})
        self._decide()
        self.assertEqual(self._queue()["random_check"], {"checked": 1, "wrong": 0})
        self._decide(themes=["service_coordination"], aspect_sentiments={"service_coordination": "neutral"}, reason="sai nhãn")
        self.assertEqual(self._queue()["random_check"], {"checked": 1, "wrong": 1})

    def test_rescan_keeps_labels_and_past_decisions(self):
        self._set("", needs=0)
        before = self.store.list_items(status="accepted", role="admin")[0]
        self.store.rescan_review_queue()
        after = self.store.list_items(status="accepted", role="admin")[0]
        self.assertEqual((before["themes"], before["aspect_sentiments"]), (after["themes"], after["aspect_sentiments"]))
        self._decide()
        self.assertEqual(self.store.rescan_review_queue()["checked"], 0)


if __name__ == "__main__":
    unittest.main()
