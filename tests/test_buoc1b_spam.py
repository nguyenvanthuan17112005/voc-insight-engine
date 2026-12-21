"""Kiểm thử Bước 1B (B1): Loại tin rác (T07 spam) khỏi Tổng quan, Chủ đề, Báo cáo, Copilot và bộ lọc Ẩn tin rác."""
import shutil
import tempfile
import unittest
from pathlib import Path

from voc.ai.guarded_adapter import answer_copilot_safe
from voc.counting import is_spam_item
from voc.pdf_export import render_report_pdf
from voc.store import VocStore
from voc.web.adapters import (
    build_explorer_payload,
    build_overview_payload,
    build_review_queue_payload,
    render_report_csv,
    render_report_markdown,
)


class Buoc1BSpamTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "spam_test.db"
        self.config_dir = Path(self.tmp.name) / "configs"
        shutil.copytree(Path(__file__).resolve().parents[1] / "configs", self.config_dir)
        self.store = VocStore(db_path=self.db_path, config_dir=self.config_dir)

        samples = [
            ("SP-1", "C-1", "K-1", "Báo giá rõ ràng từng hạng mục."),
            ("SP-2", "C-2", "K-2", "Động cơ vận hành ổn định, giao hàng đúng hẹn."),
            ("SP-3", "C-3", "K-3", "Khuyến mãi vay vốn lãi suất 0%, bấm link ngay!"),
        ]
        self.item_ids = {}
        for rid, ck, kk, txt in samples:
            res = self.store.ingest_single_feedback(
                {
                    "schema": "service_case_feedback",
                    "record_id": rid,
                    "customer_key": ck,
                    "case_key": kk,
                    "event_time": "2026-11-10T09:00:00",
                    "text": txt,
                },
                source_name="test_seed",
                actor="admin",
            )
            self.item_ids[rid] = res["created_items"][0]["id"]

    def tearDown(self):
        self.tmp.cleanup()

    def test_spam_excluded_from_metrics_reports_copilot_and_restored_on_unmark(self):
        # Trước khi gán spam
        ov_before = build_overview_payload(self.store, role="admin")
        self.assertEqual(ov_before["units"]["item_count"], 3)
        self.assertEqual(ov_before["units"]["spam_items"], 0)

        # Gán spam cho SP-3
        self.store.update_themes(
            self.item_ids["SP-3"],
            ["spam"],
            sentiment_hint="neutral",
            reason="Quảng cáo ngoài luồng",
            role="reviewer",
            actor_username="reviewer",
        )

        # Tổng quan & Chủ đề
        summary_spam = self.store.get_summary(role="admin", view_mode="shared")
        ov_spam = build_overview_payload(self.store, role="admin")
        self.assertEqual(summary_spam["units"]["items"], 2)
        self.assertEqual(ov_spam["units"]["item_count"], 2)
        self.assertEqual(ov_spam["units"]["spam_items"], 1)
        theme_ids = [t["theme_id"] for t in ov_spam["themes"]]
        self.assertNotIn("spam", theme_ids)

        # Dữ liệu gốc vẫn còn trong DB
        all_items = self.store.list_items(status="accepted", role="admin")
        self.assertEqual(len(all_items), 3)
        self.assertEqual(sum(1 for i in all_items if is_spam_item(i)), 1)

        # Báo cáo CSV / Markdown / PDF không chứa spam hay phản hồi SP-3
        report = self.store.create_report("Báo cáo kiểm thử spam", role="admin")
        csv_text = render_report_csv(report, summary_spam, redact_contact=False).decode("utf-8-sig")
        md_text = render_report_markdown(report, summary_spam, redact_contact=False).decode("utf-8")
        pdf_bytes = render_report_pdf(report, summary=summary_spam, redact_contact=False)
        self.assertNotIn("vay vốn", csv_text.lower())
        self.assertNotIn("vay vốn", md_text.lower())
        self.assertNotIn("theme,spam,", csv_text.lower())
        self.assertTrue(pdf_bytes.startswith(b"%PDF-1.4"))

        # Copilot không đếm bản ghi spam vào mẫu số và không trích dẫn SP-3
        cop = answer_copilot_safe(self.store, role="admin", question="Hiện có bao nhiêu phản hồi và phản ánh vay vốn không?")
        self.assertNotIn("SP-3", json_str := str(cop))
        self.assertNotIn("vay vốn", json_str.lower())

        # Khám phá & Kiểm duyệt: mặc định hide_spam=true ẩn SP-3, hide_spam=false vẫn thấy
        exp_hidden = build_explorer_payload(self.store, role="admin", params={})
        self.assertEqual(exp_hidden["total"], 2)
        self.assertNotIn("SP-3", [i["record_id"] for i in exp_hidden["items"]])

        exp_shown = build_explorer_payload(self.store, role="admin", params={"hide_spam": ["false"]})
        self.assertEqual(exp_shown["total"], 3)
        self.assertIn("SP-3", [i["record_id"] for i in exp_shown["items"]])

        rev_hidden = build_review_queue_payload(self.store, role="reviewer", params={"mode": ["all_pending"]})
        self.assertNotIn("SP-3", [i["record_id"] for i in rev_hidden["items"]])
        rev_shown = build_review_queue_payload(
            self.store, role="reviewer", params={"mode": ["all_pending"], "hide_spam": ["false"]}
        )
        self.assertIn("SP-3", [i["record_id"] for i in rev_shown["items"]])

        # Bỏ nhãn spam -> số liệu trở lại như cũ
        self.store.update_themes(
            self.item_ids["SP-3"],
            ["response_time"],
            sentiment_hint="neutral",
            reason="Khôi phục nhãn",
            role="reviewer",
            actor_username="reviewer",
        )
        ov_restored = build_overview_payload(self.store, role="admin")
        self.assertEqual(ov_restored["units"]["item_count"], 3)
        self.assertEqual(ov_restored["units"]["spam_items"], 0)


if __name__ == "__main__":
    unittest.main()
