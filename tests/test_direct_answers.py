"""The assistant answers common questions with the number asked for, from the same counts as the screens."""
import datetime
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from voc.ai.guarded_adapter import answer_copilot_safe
from voc.store import VocStore
from voc.web.adapters import build_explorer_payload, build_overview_payload

ROOT_DIR = Path(__file__).resolve().parents[1]
TODAY = datetime.date(2026, 11, 25)
URGENT = "Tủ điện bốc khói, có nguy cơ cháy nổ."
LATE = "Giao hàng trễ, rất thất vọng."
GOOD = "Báo giá rõ ràng, rất hài lòng."


class DirectAnswerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        config_dir = Path(self.tmp.name) / "configs"
        config_dir.mkdir()
        for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
            (config_dir / fname).write_bytes((ROOT_DIR / "configs" / fname).read_bytes())
        self.store = VocStore(db_path=Path(self.tmp.name) / "d.db", config_dir=config_dir)
        patcher = mock.patch("voc.ai.local_llm.is_available", return_value=False)
        patcher.start()
        self.addCleanup(patcher.stop)
        for n in range(6):
            self.add(f"REC_LATE_{n:03d}", LATE, "2026-11-05", f"A{n}", "email", "ABB-ACS580")
            self.add(f"REC_GOOD_{n:03d}", GOOD, "2026-11-06", f"B{n}", "zalo", "ABB-M3BP")

    def tearDown(self):
        self.tmp.cleanup()

    def add(self, rid, text, when="2026-11-05", customer="C1", channel="email", product=""):
        self.store.ingest_single_feedback(
            {"record_id": rid, "customer_key": customer, "text": text, "event_time": when, "channel": channel, "product_id": product},
            actor="admin",
        )

    def ask(self, question, role="reviewer"):
        return answer_copilot_safe(self.store, role=role, question=question, today=TODAY)

    def test_most_complained_names_the_theme_with_or_without_accents(self):
        for q in ("Khách phàn nàn gì nhiều nhất?", "khach phan nan gi nhieu nhat", "Chủ đề nào bị phàn nàn nhiều nhất?"):
            with self.subTest(q=q):
                first = self.ask(q)["answer"].splitlines()[0]
                self.assertIn("giao hàng", first)
                self.assertIn("6 trên 6", first)
        self.assertIn("báo giá", self.ask("Khách khen điều gì nhất?")["answer"].splitlines()[0])

    def test_a_named_subject_is_not_replaced_by_the_general_ranking(self):
        self.assertEqual(self.ask("Khách phàn nàn gì về phần mềm kế toán?")["intent"], "no_relevant_data")

    def test_rankings_match_the_screen_the_button_opens(self):
        for q, field, value in (
            ("Kênh nào có nhiều phản hồi tiêu cực nhất?", "channel", "email"),
            ("Sản phẩm nào bị chê nhiều nhất?", "product_id", "ABB-ACS580"),
        ):
            with self.subTest(q=q):
                res = self.ask(q)
                self.assertIn("**6** trên 6 phản hồi (100%)", res["answer"])
                self.assertEqual(res["links"][0]["filters"], {field: value})
                listed = build_explorer_payload(self.store, "reviewer", {field: [value]})
                self.assertEqual(len(listed["items"]), 6)

    def test_branch_ranking_says_when_the_data_has_no_branches(self):
        self.assertIn("Chưa xếp hạng được chi nhánh", self.ask("Chi nhánh nào tệ nhất?")["answer"])

    def test_customers_are_not_ranked(self):
        res = self.ask("Khách hàng nào phàn nàn nhiều nhất?")
        self.assertIn("không xếp hạng từng khách hàng", res["answer"])
        self.assertEqual(res["citations"], [])

    def test_record_lookup_respects_quote_rights(self):
        self.assertIn(LATE, self.ask("Cho tôi xem phản hồi REC_LATE_002")["answer"])
        hidden = self.ask("cho xem rec_late_002", role="analyst")
        self.assertIn("REC_LATE_002", hidden["answer"])
        self.assertNotIn("thất vọng", hidden["answer"] + hidden["citations"][0]["excerpt"])
        self.assertIn("Không tìm thấy", self.ask("Cho tôi xem phản hồi REC_LATE_999")["answer"])

    def test_small_groups_stay_hidden_from_analysts(self):
        self.add("REC_ONE_001", LATE, customer="Z1", channel="phone", product="DODGE-X")
        for q in ("Kênh nào có nhiều phản hồi tiêu cực nhất?", "Sản phẩm nào bị chê nhiều nhất?"):
            answer = self.ask(q, role="analyst")["answer"]
            self.assertNotIn("Điện thoại", answer)
            self.assertNotIn("DODGE-X", answer)
        self.assertIn("ít hơn 5 khách hàng", self.ask("Tóm tắt phản hồi về DODGE-X", role="analyst")["answer"])

    def test_restricted_record_is_not_confirmed_to_analysts(self):
        with self.store._connect() as conn:
            conn.execute("UPDATE items SET access_label = 'restricted' WHERE record_id = 'REC_LATE_001'")
        self.assertIn("Không tìm thấy", self.ask("Cho xem REC_LATE_001", role="analyst")["answer"])

    def test_work_questions_use_the_register(self):
        self.assertIn("Không có việc nào quá hạn", self.ask("Việc nào đang quá hạn?")["answer"])
        self.add("REC_PRI_001", URGENT, "2026-11-07")
        self.add("REC_PRI_002", URGENT, "2026-11-08")
        self.store.create_action("Kiểm tra tủ điện", "", "Tổ kỹ thuật", evidence_ref="REC_PRI_001", review_date="2026-11-20")
        overdue = self.ask("Việc nào đang quá hạn?")["answer"]
        self.assertIn("**1** việc quá hạn", overdue)
        self.assertIn("Tổ kỹ thuật", overdue)
        unassigned = self.ask("Phản ánh ưu tiên nào chưa giao?")
        self.assertIn("**1** chưa giao", unassigned["answer"])
        self.assertEqual([c["record_id"] for c in unassigned["citations"]], ["REC_PRI_002"])
        todo = self.ask("Tôi nên làm gì trước hôm nay?")
        self.assertIn("REC_PRI_002", todo["answer"])
        self.assertIn("priority", [x["view"] for x in todo["links"]])

    def test_undated_feedback_is_never_listed_as_newest(self):
        self.add("REC_PRI_001", URGENT, "unknown")
        self.add("REC_PRI_002", "Biến tần quá nhiệt và có mùi khét, rất nguy hiểm.", "2026-11-08")
        self.assertEqual(self.ask("Phản ánh ưu tiên nào chưa giao?")["citations"][0]["record_id"], "REC_PRI_002")

    def test_review_count_matches_overview(self):
        waiting = build_overview_payload(self.store, "reviewer")["units"]["needs_review_items"]
        self.assertIn(f"**{waiting}** phản hồi đang chờ kiểm duyệt", self.ask("Có bao nhiêu phản hồi chưa kiểm duyệt?")["answer"])

    def test_theme_comparison(self):
        first = self.ask("So sánh báo giá và giao hàng")["answer"].splitlines()[0]
        self.assertIn("giao hàng", first)
        self.assertIn("100% so với 0%", first)

    def test_unrelated_question_is_out_of_scope(self):
        res = self.ask("Thời tiết hôm nay thế nào?")
        self.assertEqual(res["intent"], "out_of_scope")
        self.assertTrue(res["suggestions"])
        self.assertEqual(res["citations"], [])

    def test_answers_do_not_show_internal_role_names(self):
        for q in ("Tóm tắt tình hình chung", "Khách phàn nàn gì nhiều nhất?"):
            self.assertNotIn("quyền", self.ask(q)["answer"])


if __name__ == "__main__":
    unittest.main()