"""Bước 4E: Kiểm thử cảm xúc theo khía cạnh, truyền vế câu, sự cố đã xử lý, mô hình và công cụ đo."""
import csv
from pathlib import Path
import tempfile
import unittest

from voc.ai.label_tools import check_label_sheet, evaluate_human_labels
from voc.ai.local_model import enrich_with_model
from voc.rules import analyze_text


class _StubModel:
    def __init__(self, aspect_sent="mixed", conf=0.95):
        self.thresholds = {}
        self.meta = {"trained_at": "2026-12-22T00:00:00Z"}
        self._aspect_sent = aspect_sent
        self._conf = conf

    def predict(self, text):
        return {
            "themes": ["delivery_communication", "reported_product_concern"],
            "theme_probs": {"delivery_communication": 0.9, "reported_product_concern": 0.9},
            "aspects": {
                "delivery_communication": {
                    "sentiment": self._aspect_sent,
                    "sentiment_confidence": self._conf,
                    "theme_confidence": 0.9,
                    "start": 0,
                    "end": len(text),
                    "quote": text,
                },
                "reported_product_concern": {
                    "sentiment": "positive",
                    "sentiment_confidence": self._conf,
                    "theme_confidence": 0.9,
                    "start": 0,
                    "end": len(text),
                    "quote": text,
                },
            },
            "sentiment": self._aspect_sent,
            "sentiment_confidence": self._conf,
        }


class Buoc4EAspectSentimentTests(unittest.TestCase):
    def test_negation_and_unaccented_phrases(self):
        r_bad = analyze_text("Báo giá không minh bạch và chưa đầy đủ.")
        self.assertEqual(r_bad["aspect_sentiments"].get("quotation_clarity"), "negative")

        r_ok1 = analyze_text("Giao hàng không trễ.")
        self.assertNotEqual(r_ok1["aspect_sentiments"].get("delivery_communication"), "negative")

        r_ok2 = analyze_text("Phản hồi không hề chậm.")
        self.assertNotEqual(r_ok2["aspect_sentiments"].get("response_time"), "negative")

        r_unacc = analyze_text("giao hang tre nhung bao gia ro rang")
        self.assertEqual(r_unacc["aspect_sentiments"].get("delivery_communication"), "negative")
        self.assertEqual(r_unacc["aspect_sentiments"].get("quotation_clarity"), "positive")

        r_unacc_pos = analyze_text("Nhan vien tra loi ngay va dung trong tam.")
        self.assertEqual(r_unacc_pos["aspect_sentiments"].get("response_time"), "positive")

    def test_k3_cross_clause_propagation_and_sentence_boundary(self):
        r1 = analyze_text("Giao hàng đúng hẹn nhưng đóng gói cẩu thả.")
        self.assertEqual(r1["aspect_sentiments"].get("delivery_communication"), "mixed")

        r2 = analyze_text("Báo giá rõ ràng, nhưng tôi phải chờ quá lâu.")
        self.assertEqual(r2["aspect_sentiments"].get("quotation_clarity"), "positive")
        self.assertEqual(r2["aspect_sentiments"].get("response_time"), "negative")

        r3 = analyze_text("Thiết bị chạy ổn định, tuy nhiên tài liệu sơ sài.")
        self.assertEqual(r3["aspect_sentiments"].get("product_documentation"), "negative")

        # Không truyền qua dấu chấm
        r4 = analyze_text("Giao hàng đúng hẹn. Quá thất vọng.")
        self.assertEqual(r4["aspect_sentiments"].get("delivery_communication"), "positive")

    def test_k4_resolved_incident_neutral_and_priority_preserved(self):
        r_done = analyze_text("Kỹ thuật viên khắc phục lỗi quạt gió nhanh và lịch sự.")
        self.assertEqual(r_done["aspect_sentiments"].get("reported_product_concern"), "neutral")
        self.assertEqual(r_done["aspect_sentiment_basis"].get("reported_product_concern"), "rule")

        r_still = analyze_text("Kỹ thuật viên đã sửa nhưng động cơ vẫn rung.")
        self.assertEqual(r_still["aspect_sentiments"].get("reported_product_concern"), "negative")

        r_again = analyze_text("Đã khắc phục lỗi hôm trước, nay lại hỏng.")
        self.assertEqual(r_again["aspect_sentiments"].get("reported_product_concern"), "negative")

        r_prio = analyze_text("Động cơ bốc cháy, kỹ thuật viên đã xử lý.")
        self.assertEqual(r_prio["aspect_sentiments"].get("reported_product_concern"), "negative")
        self.assertTrue(any(f["rule_id"] == "P01" for f in r_prio["priority_flags"]))

    def test_k4_unresolved_incident_stays_negative(self):
        for text in (
            "Động cơ rò dầu, đề nghị xử lý sớm.",
            "Máy rung bất thường, cần khắc phục gấp.",
            "Hộp số kêu to, yêu cầu kỹ thuật xử lý.",
            "Động cơ lỗi liên tục, bên anh xử lý quá chậm.",
            "Biến tần báo lỗi, gọi mãi không ai xử lý.",
            "Biến tần báo lỗi, đến giờ không ai khắc phục.",
            "Biến tần báo lỗi, đã báo kỹ thuật xử lý từ tuần trước.",
            "Biến tần báo lỗi, kỹ thuật hứa xử lý trong 2 giờ.",
            "Lỗi cũ đã khắc phục xong, giờ động cơ kêu to.",
            "Kỹ thuật viên sửa xong động cơ kêu to hơn.",
            "dong co ro dau, de nghi xu ly som, hay bi loi",
        ):
            with self.subTest(text=text):
                r = analyze_text(text)
                self.assertIn("reported_product_concern", r["themes"])
                self.assertEqual(r["aspect_sentiments"]["reported_product_concern"], "negative")

        # "nhanh" trong lời nhờ vẫn bị tính là khen (hạn chế đã biết), nhưng không được coi là đã xử lý xong.
        r = analyze_text("Biến tần báo lỗi, nhờ kỹ thuật xử lý nhanh giúp em.")
        self.assertIn(r["aspect_sentiments"]["reported_product_concern"], ("negative", "mixed"))

    def test_k4_completed_repair_is_neutral(self):
        for text in (
            "Lỗi biến tần đã khắc phục xong, cảm ơn anh em kỹ thuật.",
            "Lỗi biến tần đã được xử lý.",
            "Kỹ thuật viên sửa xong lỗi rò dầu của động cơ.",
            "Đội kỹ thuật xử lý sự cố động cơ rất chuyên nghiệp.",
            "Chỉ mất 3 giờ để khắc phục lỗi động cơ.",
        ):
            with self.subTest(text=text):
                r = analyze_text(text)
                self.assertEqual(r["aspect_sentiments"].get("reported_product_concern"), "neutral")
                self.assertEqual(r["aspect_sentiment_basis"].get("reported_product_concern"), "rule")

    def test_k5_model_cannot_override_rule_basis_or_emit_ungrounded_mixed(self):
        # 1. K4 neutral có basis='rule' -> mô hình trả positive 0.95 cũng không ghi đè được
        txt_k4 = "Kỹ thuật viên khắc phục lỗi quạt gió nhanh và lịch sự."
        res_k4 = enrich_with_model(analyze_text(txt_k4), txt_k4, _StubModel(aspect_sent="positive", conf=0.95))
        self.assertEqual(res_k4["aspect_sentiments"].get("reported_product_concern"), "neutral")

        # 2. Vế delivery chỉ có ý trung tính (không có cả khen lẫn chê) -> chặn model gán mixed
        txt_plain = "Xin hỏi lịch giao hàng tuần tới."
        res_plain = enrich_with_model(analyze_text(txt_plain), txt_plain, _StubModel(aspect_sent="mixed", conf=0.95))
        self.assertNotEqual(res_plain["aspect_sentiments"].get("delivery_communication"), "mixed")

    def test_k1_out_of_scope_rows_and_split_eval(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / "sheet.csv"
            cols = ["id", "tap", "cau_phan_hoi", "chu_de", "cam_xuc", "da_duyet", "ghi_chu", "goi_y_chu_de", "goi_y_cam_xuc"]
            rows = [
                {
                    "id": "T-01",
                    "tap": "test",
                    "cau_phan_hoi": "Giao hàng đúng hẹn và đầy đủ.",
                    "chu_de": "delivery_communication",
                    "cam_xuc": "delivery_communication=positive",
                    "da_duyet": "x",
                    "ghi_chu": "",
                    "goi_y_chu_de": "",
                    "goi_y_cam_xuc": "",
                },
                {
                    "id": "T-02",
                    "tap": "test",
                    "cau_phan_hoi": "Nhờ xuất lại hóa đơn VAT tháng trước.",
                    "chu_de": "",
                    "cam_xuc": "",
                    "da_duyet": "x",
                    "ghi_chu": "không thuộc 6 chủ đề",
                    "goi_y_chu_de": "",
                    "goi_y_cam_xuc": "",
                },
                {
                    "id": "TR-01",
                    "tap": "train",
                    "cau_phan_hoi": "Báo giá rõ ràng dễ hiểu.",
                    "chu_de": "quotation_clarity",
                    "cam_xuc": "quotation_clarity=positive",
                    "da_duyet": "x",
                    "ghi_chu": "",
                    "goi_y_chu_de": "",
                    "goi_y_cam_xuc": "",
                },
            ]
            with csv_path.open("w", encoding="utf-8-sig", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=cols)
                w.writeheader()
                w.writerows(rows)

            chk = check_label_sheet(csv_path, training_dir=Path(tmp))
            self.assertTrue(chk["valid"])
            self.assertEqual(chk["out_of_scope_count"], 1)

            ev_test = evaluate_human_labels(
                csv_path,
                out_path=Path(tmp) / "out_test.md",
                holdout_retrain=False,
                training_dir=Path(tmp),
                split="test",
            )
            self.assertEqual(ev_test["evaluated_test_count"], 1)
            self.assertEqual(ev_test["out_of_scope_count"], 1)
            self.assertIn("sentiment_confusion", ev_test["modes"]["rules_only"])
            self.assertIn("matched_theme_sentiment_accuracy", ev_test["modes"]["rules_only"])

            ev_train = evaluate_human_labels(
                csv_path,
                out_path=Path(tmp) / "out_train.md",
                holdout_retrain=False,
                training_dir=Path(tmp),
                split="train",
            )
            self.assertEqual(ev_train["evaluated_test_count"], 1)

            # Trống chu_de nhưng KHÔNG có ghi chú "không thuộc 6 chủ đề" -> phải báo lỗi
            rows[1]["ghi_chu"] = "để trống nhầm"
            with csv_path.open("w", encoding="utf-8-sig", newline="") as fh:
                w = csv.DictWriter(fh, fieldnames=cols)
                w.writeheader()
                w.writerows(rows)
            chk_bad = check_label_sheet(csv_path, training_dir=Path(tmp))
            self.assertFalse(chk_bad["valid"])


class _QuoteStub(_StubModel):
    """Imitates the trained model, which learned "hóa đơn" as an unclear quotation."""

    def predict(self, text):
        aspect = {"sentiment": "negative", "sentiment_confidence": 0.99, "theme_confidence": 0.99,
                  "start": 0, "end": len(text), "quote": text}
        return {
            "themes": ["quotation_clarity"], "theme_probs": {"quotation_clarity": 0.99},
            "aspects": {"quotation_clarity": aspect}, "sentiment": "negative", "sentiment_confidence": 0.99,
        }


class InvoiceOutOfScopeTests(unittest.TestCase):
    def _run(self, text):
        return enrich_with_model(analyze_text(text), text, _QuoteStub())

    def test_invoice_complaint_has_no_theme_but_goes_to_review(self):
        for text in (
            "Bên mình thấy quy trình xuất hóa đơn còn chậm.",
            "Chưa có phản hồi mới về máy bơm, nhưng xuất hoá đơn chậm quá.",
            "Khâu hóa đơn vẫn chậm, nhất là ở Tổ bảo trì A #7.",
            "xuat hoa don rat cham",
        ):
            with self.subTest(text=text):
                res = self._run(text)
                self.assertEqual(res["themes"], [])
                self.assertEqual(res["sentiment_hint"], "negative")
                self.assertTrue(res["needs_review"])
                self.assertEqual(res["needs_review_reason"], "no_supported_theme")

    def test_real_themes_next_to_an_invoice_are_kept(self):
        res = self._run("Báo giá rõ ràng, nhưng xuất hóa đơn chậm.")
        self.assertEqual(res["aspect_sentiments"], {"quotation_clarity": "positive"})
        res = self._run("Hỏi về hóa đơn mà chưa ai trả lời.")
        self.assertEqual(res["aspect_sentiments"], {"response_time": "negative"})
        res = self._run("Giao hàng trễ và hóa đơn bị sai.")
        self.assertEqual(res["aspect_sentiments"], {"delivery_communication": "negative"})

    def test_model_may_still_add_quotation_without_an_invoice(self):
        self.assertIn("quotation_clarity", self._run("Giá đưa ra mập mờ.")["themes"])

    def test_priority_flag_survives_in_invoice_text(self):
        self.assertTrue(self._run("Hóa đơn chậm, tủ điện bốc khói.")["priority_flags"])

    def test_team_name_is_not_a_service_theme(self):
        self.assertNotIn("service_coordination", analyze_text("Tổ bảo trì A #12 cần thêm tài liệu.")["themes"])
        self.assertIn("service_coordination", analyze_text("Lịch bảo trì bị dời.")["themes"])
        self.assertIn("service_coordination", analyze_text("Đội dịch vụ phối hợp tốt (tổ bảo trì A #9).")["themes"])


class ImprovementRequestTests(unittest.TestCase):
    def test_needs_improvement_is_negative(self):
        for text in (
            "Tốc độ phản hồi cần được cải thiện.",
            "Tốc độ phản hồi cần được cải thiện nhanh chóng.",
            "Toc do phan hoi can cai thien.",
        ):
            with self.subTest(text=text):
                self.assertEqual(analyze_text(text)["aspect_sentiments"], {"response_time": "negative"})

    def test_no_improvement_needed_is_not_negative(self):
        res = analyze_text("Phản hồi nhanh, không cần cải thiện gì.")
        self.assertEqual(res["aspect_sentiments"], {"response_time": "positive"})
