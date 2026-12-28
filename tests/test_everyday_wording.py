"""Danger and stoppage wording with words in between, and the way customers write in chat."""
import unittest

from voc.rules import analyze_text, scan_priority_only


class StoppageAndDangerTests(unittest.TestCase):
    def test_words_in_between_do_not_hide_the_flag(self):
        for text in (
            "Dây chuyền số 2 ngừng từ sáng, cần người xuống liền.",
            "Chuyền đóng gói từ trưa tới giờ vẫn đang ngưng chờ biến tần.",
            "Bên tôi phải dừng toàn bộ chuyền để chờ sửa máy.",
            "Cả xưởng đang đứng máy vì motor không khởi động được.",
            "Bấm dừng khẩn cấp mà máy vẫn quay.",
            "Nước mưa tạt vào tủ điện.",
            "Dây điện chỗ motor bị tróc vỏ hở ra ngoài.",
            "Cầu trục mất phanh khi đang hạ hàng.",
            "day chuyen so 3 bi ngung tu sang",
            "nut khan cap cua may ep khong hoat dong",
        ):
            with self.subTest(text=text):
                flags, evidence = scan_priority_only(text)
                self.assertTrue(flags)
                for ev in evidence:
                    self.assertEqual(text[ev["start"]:ev["end"]], ev["quote"])

    def test_similar_wording_is_not_flagged(self):
        for text in (
            "Vận chuyển đúng hẹn, đóng gói kỹ.",
            "van chuyen dung hen, dong goi ky",
            "Nhờ thay motor kịp nên chuyền không phải dừng.",
            "Không phải dừng chuyền để thay máy.",
            "Thợ đứng máy bên tôi khen dễ dùng.",
            "Máy có nút dừng khẩn cấp rất tiện.",
            "Máy chạy êm, không có khói.",
            "may co khoi dong mem khong?",
            "Chuyền số 1 sẽ dừng vào dịp Tết theo thông báo.",
        ):
            with self.subTest(text=text):
                self.assertEqual(scan_priority_only(text)[0], [])


class ChatWordingTests(unittest.TestCase):
    def check(self, text, theme, sentiment):
        with self.subTest(text=text):
            self.assertEqual(analyze_text(text)["aspect_sentiments"].get(theme), sentiment)

    def test_shorthand_and_unaccented(self):
        self.check("Nhắn từ sáng mà ko ai rep.", "response_time", "negative")
        self.check("rep nhanh, de hieu", "response_time", "positive")
        self.check("ktv den tre, lam au", "service_coordination", "negative")
        self.check("ktv lam ky", "service_coordination", "positive")

    def test_never_and_questions(self):
        self.check("Chưa bao giờ gọi mà không ai nghe máy.", "response_time", "positive")
        self.check("Gọi hoài không ai nghe máy.", "response_time", "negative")
        self.check("Hotline cuối tuần có hoạt động không shop?", "response_time", "neutral")

    def test_absence_of_a_complaint_is_still_not_praise(self):
        # ANL 03
        self.check("Giao hàng không trễ.", "delivery_communication", "neutral")


if __name__ == "__main__":
    unittest.main()
