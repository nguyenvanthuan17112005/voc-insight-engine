"""Six findings of the 2026-12-23 multi-agent review."""
import unicodedata
import unittest

from tests import test_direct_answers
from tests.test_review_decision_labels import ReviewApiCase
from voc.counting import count_units
from voc.pii import mask_pii
from voc.rules import scan_priority_only
from voc.schemas import SCHEMAS
from voc.web.adapters import build_overview_payload

DANGER = "Motor bốc khói khi đóng điện."


class DangerWordTests(ReviewApiCase):
    def _flags(self, rid, text):
        code, body = self._req("POST", "/api/intake/single", {"record_id": rid, "text": text}, role="reviewer")
        self.assertEqual(code, 201, body)
        return self.store.find_accepted_item(rid, role="admin")

    def test_spacing_and_letter_form_do_not_switch_the_flag_off(self):
        forms = {
            "two_spaces": "Motor bốc  khói khi đóng điện.",
            "no_break_space": "Motor bốc\u00a0khói khi đóng điện.",
            "zero_width": "Motor bốc\u200b khói khi đóng điện.",
            "decomposed": unicodedata.normalize("NFD", DANGER),
        }
        for rid, text in forms.items():
            with self.subTest(form=rid):
                item = self._flags(rid, text)
                self.assertTrue(item["priority_flags"])
                self.assertEqual(item["text"], DANGER)
                for ev in item["evidence"]:
                    self.assertEqual(item["text"][ev["start"]:ev["end"]], ev["quote"])
        self.assertTrue(scan_priority_only("Motor bốc\nkhói")[0])

    def test_other_ways_to_say_danger_and_stoppage(self):
        for text in ("Biến tần xẹt lửa khi bật công tắc.", "Khói đen bay ra từ hộp đấu dây.", "Anh vận hành bị điện giựt.",
                     "Công nhân kẹt tay vào băng tải.", "Rò khí gas ở khu vực máy nén.", "Dây điện bị hở ngay lối đi.",
                     "Biến tần hỏng làm cả chuyền ngưng chạy từ sáng.", "Xuong phai nghi san xuat vi bom hu."):
            with self.subTest(text=text):
                self.assertTrue(scan_priority_only(text)[0])
        for text in ("Báo giá rõ ràng.", "Nhờ lấy hàng ra khỏi kho.", "bom bi chay cham", "Motor khởi động tốt.", "Giao hàng trễ hai ngày."):
            with self.subTest(text=text):
                self.assertFalse(scan_priority_only(text)[0])


class MaskingTests(unittest.TestCase):
    def test_common_ways_to_write_numbers(self):
        for number, mark in (
            ("0901234567", "[PHONE]"), ("+84 901 234 567", "[PHONE]"), ("+84-901-234-567", "[PHONE]"), ("0084901234567", "[PHONE]"),
            ("(090) 123 4567", "[PHONE]"), ("(+84) 901 234 567", "[PHONE]"), ("(028) 3822 1234", "[PHONE]"), ("079 123 456 789", "[ID_NUM]"),
            ("079123456789", "[ID_NUM]"), ("12345678901234", "[ID_NUM]"), ("9704 1234 5678 9012", "[ID_NUM]"),
        ):
            with self.subTest(number=number):
                self.assertEqual(mask_pii(f"Gọi {number} nhé"), f"Gọi {mark} nhé")
        self.assertEqual(mask_pii("CCCD079123456789"), "CCCD[ID_NUM]")
        self.assertEqual(mask_pii("(0901234567)"), "([PHONE])")

    def test_product_and_order_text_stays(self):
        for text in ("ABB-ACS880-01-025A-3", "Đơn 12/11/2026 gồm 25 cái, 380 V, 50 Hz", "Serial SN2023123456", "Biến tần 7.5 kW giá 12.500.000 đồng"):
            with self.subTest(text=text):
                self.assertEqual(mask_pii(text), text)


class AnalystAccessTests(ReviewApiCase):
    def test_analyst_adds_but_never_replaces(self):
        self.assertEqual(self._req("POST", "/api/intake/single", {"record_id": "OLD1", "text": "Báo giá rõ ràng."}, role="reviewer")[0], 201)
        code, body = self._req("POST", "/api/intake/single", {"record_id": " OLD1 ", "record_version": "999", "text": "Ghi đè"}, role="analyst")
        self.assertEqual(code, 403)
        self.assertIn("đã có", body["error"])
        self.assertEqual(self.store.find_accepted_item("OLD1", role="admin")["text"], "Báo giá rõ ràng.")
        self.assertEqual(self._req("POST", "/api/intake/single", {"record_id": "NEW1", "text": "Báo giá rõ ràng."}, role="analyst")[0], 201)
        code, _ = self._req("POST", "/api/intake/single", {"record_id": "OLD1", "record_version": "2", "text": "Bản sửa"}, role="reviewer")
        self.assertEqual(code, 201)

    def test_groups_hide_text_keys_and_restricted_members(self):
        store = self.store
        for n, label in enumerate(("internal", "internal", "restricted")):
            store.ingest_single_feedback({
                "record_id": f"G{n}", "text": "Câu bí mật lặp lại nguyên văn nhiều lần.", "customer_key": f"KH-{n}", "case_key": f"CASE-{n}", "access_label": label,
            })
        ids = [store.find_accepted_item(f"G{n}", role="admin")["id"] for n in range(3)]
        store.create_group(ids, reason="Trùng, gọi 0901234567")
        for role, hidden in (("analyst", True), ("reviewer", False)):
            code, body = self._req("GET", "/api/groups", role=role)
            self.assertEqual(code, 200)
            dump = str(body)
            self.assertNotIn("bí mật", dump)
            members = body["groups"][0]["members"]
            self.assertEqual([m["record_id"] for m in members], ["G0", "G1"] if hidden else ["G0", "G1", "G2"])
            self.assertEqual("KH-0" in dump, not hidden)
            self.assertEqual("CASE-0" in dump, not hidden)
            self.assertEqual("0901234567" in dump, not hidden)


class AssistantScopeTests(unittest.TestCase):
    # Same data as the direct answer tests, without running those tests a second time.
    add, ask, tearDown = test_direct_answers.DirectAnswerTests.add, test_direct_answers.DirectAnswerTests.ask, test_direct_answers.DirectAnswerTests.tearDown

    def setUp(self):
        test_direct_answers.DirectAnswerTests.setUp(self)
        self.add("REC_MIX_001", "Báo giá rõ ràng, nhưng giao hàng trễ.", "2026-11-07", "A0", "email", "ABB-ACS580")

    def test_channel_in_the_question_is_applied_and_named(self):
        for role in ("reviewer", "analyst"):
            for q, count in (("Có bao nhiêu phản hồi tiêu cực qua email?", 6), ("Tháng 11 có bao nhiêu phản hồi qua email?", 7),
                             ("Tháng 11 có bao nhiêu phản hồi qua Zalo?", 6)):
                with self.subTest(role=role, q=q):
                    answer = self.ask(q, role)["answer"]
                    self.assertTrue(answer.startswith("Chỉ tính phản hồi qua "), answer)
                    self.assertIn(f"Có {count} phản hồi", answer)
        self.assertIn("Chưa có phản hồi nào qua Điện thoại", self.ask("Có bao nhiêu phản hồi qua điện thoại?")["answer"])
        self.assertNotIn("Chỉ tính", self.ask("Kênh nào có nhiều phản hồi tiêu cực nhất?")["answer"])

    def test_product_with_a_month_is_applied(self):
        self.assertIn("Có 6 phản hồi", self.ask("Tháng 11 có bao nhiêu phản hồi về ABB-M3BP?")["answer"])

    def test_theme_split_uses_the_tone_about_that_theme(self):
        first = self.ask("Có bao nhiêu phản hồi về báo giá?")["answer"].splitlines()[0]
        theme = next(t for t in build_overview_payload(self.store, "reviewer")["themes"] if t["theme_id"] == "quotation_clarity")
        self.assertIn(f"{theme['sentiment_breakdown']['positive']} tích cực", first)
        self.assertNotIn("vừa khen vừa chê", first)

    def test_analyst_is_not_told_that_customers_are_too_few(self):
        self.assertIn("6", self.ask("ABB-M3BP có bao nhiêu phản hồi?", "analyst")["answer"].splitlines()[0])
        self.add("REC_ONE_001", GOOD_ONE, "2026-11-08", "Z1", "portal", "ABB-ONLY1")
        for q in ("ABB-ONLY1 có bao nhiêu phản hồi?", "Tháng 11 có bao nhiêu phản hồi về ABB-ONLY1?", "Có bao nhiêu phản hồi qua cổng khách hàng?"):
            with self.subTest(q=q):
                answer = self.ask(q, "analyst")["answer"]
                self.assertIn("ít hơn 5 khách hàng", answer)
                self.assertNotIn("Có 1", answer)


GOOD_ONE = "Báo giá rõ ràng, rất hài lòng."


class UnknownCustomerTests(unittest.TestCase):
    def test_unknown_is_not_a_customer(self):
        units = count_units([{"customer_key": "A", "case_key": "1"}, {"customer_key": "unknown", "case_key": "N/A"}, {"customer_key": "", "case_key": ""}])
        self.assertEqual((units["known_customers"], units["unknown_customer_items"], units["cases"], units["unknown_case_items"]), (1, 2, 1, 2))


if __name__ == "__main__":
    unittest.main()