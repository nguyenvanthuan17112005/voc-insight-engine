"""Report claims reach every export, and the CSV guide always matches what the validator accepts."""
import csv
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pdf_reader import pdf_text
from voc import pdf_export
from voc.pdf_export import render_report_pdf
from voc.pdf_font import find_vietnamese_font
from voc.reporting import report_claims
from voc.schemas import SCHEMAS, csv_guides
from voc.store import VocStore
from voc.validator import validate_rows
from voc.web import adapters


class ReportClaimsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.store = VocStore(
            db_path=Path(self.tmp.name) / "claims.db",
            config_dir=Path(__file__).resolve().parents[1] / "configs",
        )
        for i in range(12):
            late = i % 2 == 0
            self.store.ingest_single_feedback(
                {
                    "record_id": f"CLAIM-{i:02d}",
                    "customer_key": f"CUST-{i:02d}",
                    "case_key": f"CASE-{i:02d}",
                    "event_time": "2026-11-10T09:00:00",
                    "text": "Giao hàng trễ 2 ngày." if late else "Giao hàng đúng hẹn, rất hài lòng.",
                },
                source_name="test",
                actor="test",
            )
        self.store.create_report("Báo cáo thử", "", role="reviewer", actor="reviewer")
        self.report = self.store.list_reports(role="reviewer")[0]
        self.claims = report_claims(self.report["structured"])

    def test_claims_carry_statement_evidence_and_counter_examples(self):
        delivery = next(c for c in self.claims if c["theme_name"] == "delivery_communication")
        self.assertIn("Trao đổi giao hàng & tiến độ", delivery["text"])
        self.assertTrue(delivery["evidence"])
        self.assertTrue(delivery["counter"])

    def test_every_export_lists_every_claim(self):
        summary = self.report["summary"]
        md = adapters.render_report_markdown(self.report, summary).decode("utf-8")
        rows = list(csv.reader(io.StringIO(adapters.render_report_csv(self.report, summary).decode("utf-8-sig"))))
        pdf = pdf_text(render_report_pdf(self.report, summary=summary))
        csv_claims = {r[1]: r for r in rows if r[0] == "claim"}
        self.assertEqual(set(csv_claims), {c["claim_id"] for c in self.claims})
        self.assertNotIn("chưa có nhận định", pdf)
        for claim in self.claims:
            self.assertIn(claim["text"], md)
            self.assertIn(claim["claim_id"], pdf)
            for record_id in claim["evidence"] + claim["counter"]:
                self.assertIn(record_id, md)
                self.assertIn(record_id, csv_claims[claim["claim_id"]][3])
                self.assertIn(record_id, pdf)

    @unittest.skipUnless(find_vietnamese_font(), "máy không có phông tiếng Việt")
    def test_pdf_keeps_vietnamese_accents(self):
        report = {**self.report, "title": "Báo cáo quý: Đặng Thị Ưỡng, kiểm tra nghiệm thu"}
        text = pdf_text(render_report_pdf(report, summary=self.report["summary"]))
        self.assertIn(report["title"], text)
        self.assertIn("Trao đổi giao hàng & tiến độ", text)
        self.assertIn("CHƯA PHÊ DUYỆT", text)

    def test_pdf_without_a_font_falls_back_to_plain_letters(self):
        with mock.patch.object(pdf_export, "find_vietnamese_font", return_value=None):
            text = pdf_text(render_report_pdf(self.report, summary=self.report["summary"]))
        self.assertIn("Bao cao thu", text)
        self.assertIn("CHUA PHE DUYET", text)

    def test_long_pdf_text_wraps_and_spreads_over_pages(self):
        report = {**self.report, "notes": "Ghi chú dài " * 900 + "x" * 400}
        data = render_report_pdf(report, summary=self.report["summary"])
        self.assertGreater(data.count(b"/Type /Page "), 2)
        self.assertEqual(pdf_text(data).count("dài"), 900)
        self.assertEqual(pdf_text(data).count("x"), 400)

    def test_pdf_names_every_theme_in_vietnamese(self):
        lines = [text for _, text in pdf_export.report_pdf_lines(self.report, self.report["summary"])]
        self.assertTrue(any(line.startswith("Trao đổi giao hàng & tiến độ: ") for line in lines))
        self.assertFalse([line for line in lines if line.startswith(":")])

    def test_exports_do_not_leak_quotes_to_analysts(self):
        report = self.store.list_reports(role="analyst")[0]
        md = adapters.render_report_markdown(report, report["summary"]).decode("utf-8")
        self.assertNotIn("trễ 2 ngày", md)

    def test_old_flat_claims_still_export(self):
        claims = report_claims({"claims": [{"text": "Nhận định cũ", "evidence_ref": "OLD-1"}]})
        self.assertEqual((claims[0]["text"], claims[0]["evidence"]), ("Nhận định cũ", ["OLD-1"]))
        self.assertEqual(report_claims(None), [])


class CsvGuideTests(unittest.TestCase):
    def test_guide_lists_the_exact_schema_columns(self):
        self.assertEqual({k: [c["name"] for c in v] for k, v in csv_guides().items()}, SCHEMAS)

    def test_example_values_are_accepted_by_the_validator(self):
        for schema, columns in csv_guides().items():
            with self.subTest(schema=schema):
                manifest = validate_rows([{c["name"]: c["example"] for c in columns}], schema)
                self.assertEqual((manifest.accepted, manifest.unknown_date), (1, 0))

    def test_only_columns_marked_required_must_be_filled(self):
        for schema, columns in csv_guides().items():
            with self.subTest(schema=schema):
                row = {c["name"]: c["example"] if c["required"] or c["name"] == "text" else "" for c in columns}
                self.assertEqual(validate_rows([row], schema).accepted, 1)


if __name__ == "__main__":
    unittest.main()
