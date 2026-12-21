"""Kiểm thử Bước 4A (D1–D2): label-sheet, label-check và eval-human."""
import csv
import hashlib
import io
import json
import contextlib
import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path

from voc.ai.label_tools import (
    LABEL_SHEET_COLUMNS,
    check_label_sheet,
    evaluate_human_labels,
    find_leakage,
    generate_label_sheet,
)
from voc.cli import main as cli_main


class Buoc4ALabelToolsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.tmp_dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def _make_mini_sources(self):
        sl_path = self.tmp_dir / "self_labeled.csv"
        with sl_path.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=["id", "tap", "cau_phan_hoi", "chu_de", "cam_xuc", "da_duyet", "ghi_chu"])
            w.writeheader()
            rows = [
                ("S1", "train", "Báo giá rõ ràng từng hạng mục.", "quotation_clarity", "quotation_clarity=positive", "ai", ""),
                ("S2", "test", "Giao hàng trễ hai ngày không báo trước.", "delivery_communication", "delivery_communication=negative", "ai", ""),
                ("S3", "test", "Chờ phản hồi ba ngày chưa thấy trả lời.", "response_time", "response_time=negative", "ai", ""),
                ("S4", "train", "Liên hệ 0912345678 để hỗ trợ.", "service_coordination", "service_coordination=neutral", "ai", ""),  # PII -> phải bị bỏ
            ]
            for r in rows:
                w.writerow(dict(zip(["id", "tap", "cau_phan_hoi", "chu_de", "cam_xuc", "da_duyet", "ghi_chu"], r)))

        db_path = self.tmp_dir / "mini.db"
        conn = sqlite3.connect(str(db_path))
        conn.execute(
            "CREATE TABLE items (id INTEGER PRIMARY KEY, text TEXT, status TEXT, is_deleted INTEGER, is_latest_version INTEGER)"
        )
        items = [
            (1, "Tài liệu hướng dẫn lắp đặt đầy đủ.", "accepted", 0, 1),
            (2, "Kỹ thuật viên điều phối nhanh chóng.", "accepted", 0, 1),
            (3, "Động cơ chạy êm nhưng hơi nóng.", "accepted", 0, 1),
            (4, "Báo giá rõ ràng từng hạng mục.", "accepted", 0, 1),  # trùng S1 -> phải bị bỏ
            (5, "Gửi mail về test@songnhat.vn ngay.", "accepted", 0, 1),  # PII -> phải bị bỏ
        ]
        conn.executemany("INSERT INTO items VALUES (?, ?, ?, ?, ?)", items)
        conn.commit()
        conn.close()
        return sl_path, db_path

    def test_d1_label_sheet_columns_dedup_empty_labels_and_deterministic_seed(self):
        sl_path, db_path = self._make_mini_sources()
        out1 = self.tmp_dir / "sheet1.csv"
        out2 = self.tmp_dir / "sheet2.csv"

        res1 = generate_label_sheet(out1, n=10, seed=42, self_labeled_path=sl_path, db_path=db_path)
        res2 = generate_label_sheet(out2, n=10, seed=42, self_labeled_path=sl_path, db_path=db_path)

        # Kiểm tra BOM UTF-8 cho Excel
        self.assertTrue(out1.read_bytes().startswith(b"\xef\xbb\xbf"))
        self.assertEqual(out1.read_text(encoding="utf-8-sig"), out2.read_text(encoding="utf-8-sig"))
        self.assertEqual(res1["human_reviewed"], 0)
        self.assertEqual(res1["total"], 6)  # 3 sạch từ sl + 3 sạch từ db (trùng & PII bị loại)

        with out1.open(encoding="utf-8-sig", newline="") as fh:
            reader = csv.DictReader(fh)
            self.assertEqual(reader.fieldnames, LABEL_SHEET_COLUMNS)
            rows = list(reader)
        texts = [r["cau_phan_hoi"] for r in rows]
        self.assertEqual(len(texts), len(set(texts)))
        for r in rows:
            self.assertEqual(r["chu_de"], "")
            self.assertEqual(r["cam_xuc"], "")
            self.assertEqual(r["da_duyet"], "")
            self.assertNotIn("0912345678", r["cau_phan_hoi"])
            self.assertNotIn("test@songnhat.vn", r["cau_phan_hoi"])

    def test_d1_label_check_catches_invalid_theme_sentiment_and_missing(self):
        bad_csv = self.tmp_dir / "bad.csv"
        with bad_csv.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=LABEL_SHEET_COLUMNS)
            w.writeheader()
            w.writerow({
                "id": "B1",
                "tap": "test",
                "cau_phan_hoi": "Câu 1",
                "chu_de": "chu_de_la",
                "cam_xuc": "chu_de_la=positive",
                "da_duyet": "x",
            })
            w.writerow({
                "id": "B2",
                "tap": "test",
                "cau_phan_hoi": "Câu 2",
                "chu_de": "response_time",
                "cam_xuc": "response_time=vui_ve",
                "da_duyet": "x",
            })
            w.writerow({
                "id": "B3",
                "tap": "test",
                "cau_phan_hoi": "Câu 3",
                "chu_de": "response_time;quotation_clarity",
                "cam_xuc": "response_time=negative",
                "da_duyet": "x",
            })
            w.writerow({
                "id": "B4",
                "tap": "train",
                "cau_phan_hoi": "Câu 4",
                "chu_de": "response_time",
                "cam_xuc": "response_time=positive",
                "da_duyet": "ai",
            })

        chk = check_label_sheet(bad_csv)
        self.assertFalse(chk["valid"])
        self.assertEqual(chk["human_reviewed"], 3)
        self.assertEqual(chk["ai_checked"], 1)
        self.assertEqual(len(chk["errors"]), 3)
        joined = "\n".join(chk["errors"])
        self.assertIn("B1", joined)
        self.assertIn("B2", joined)
        self.assertIn("B3", joined)

    def test_d2_eval_human_ignores_ai_and_train_and_warns_under_50(self):
        sl_path, _ = self._make_mini_sources()
        eval_csv = self.tmp_dir / "human_eval.csv"
        with eval_csv.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=LABEL_SHEET_COLUMNS)
            w.writeheader()
            # 2 dòng hợp lệ (tap=test, da_duyet=x)
            w.writerow({
                "id": "H1",
                "tap": "test",
                "cau_phan_hoi": "Giao hàng trễ hai ngày không báo trước.",
                "chu_de": "delivery_communication",
                "cam_xuc": "delivery_communication=negative",
                "da_duyet": "x",
            })
            w.writerow({
                "id": "H2",
                "tap": "test",
                "cau_phan_hoi": "Báo giá rõ ràng, nhưng tôi phải chờ quá lâu.",
                "chu_de": "quotation_clarity;response_time",
                "cam_xuc": "quotation_clarity=positive;response_time=negative",
                "da_duyet": "ok",
            })
            # Dòng phải bị bỏ qua: da_duyet=ai
            w.writerow({
                "id": "H3",
                "tap": "test",
                "cau_phan_hoi": "Chờ phản hồi ba ngày chưa thấy trả lời.",
                "chu_de": "response_time",
                "cam_xuc": "response_time=negative",
                "da_duyet": "ai",
            })
            # Dòng phải bị bỏ qua: tap=train
            w.writerow({
                "id": "H4",
                "tap": "train",
                "cau_phan_hoi": "Tài liệu hướng dẫn rất dễ hiểu.",
                "chu_de": "product_documentation",
                "cam_xuc": "product_documentation=positive",
                "da_duyet": "x",
            })

        out_md = self.tmp_dir / "ket_qua.md"
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = cli_main(["eval-human", str(eval_csv), "--out", str(out_md), "--bootstrap", "20", "--use-production-model"])
        self.assertEqual(code, 0)
        stdout_text = buf.getvalue()
        self.assertIn("chưa đủ dữ liệu để kết luận", stdout_text)
        self.assertTrue(out_md.exists())
        md_text = out_md.read_text(encoding="utf-8")
        self.assertIn("chưa đủ dữ liệu để kết luận", md_text)
        self.assertIn("rules_only", md_text)
        self.assertIn("model_only", md_text)
        self.assertIn("hybrid", md_text)

        res = evaluate_human_labels(
            eval_csv,
            out_path=out_md,
            self_labeled_path=sl_path,
            n_bootstrap=20,
            holdout_retrain=False,
        )
        self.assertEqual(res["evaluated_test_count"], 2)
        self.assertEqual(res["ignored_ai_count"], 1)
        self.assertEqual(res["ignored_train_count"], 1)
        self.assertTrue(res["insufficient_data"])
        self.assertEqual(res["ai_vs_human_agreement"]["overlap_count"], 1)

    def _make_mini_training_dir(self) -> Path:
        tdir = self.tmp_dir / "mini_train"
        tdir.mkdir(parents=True, exist_ok=True)
        train_rows = [
            {"record_id": "T1", "text": "Báo giá rõ ràng từng hạng mục.", "gold_themes": ["quotation_clarity"], "gold_aspect_sentiments": {"quotation_clarity": "positive"}},
            {"record_id": "T2", "text": "Giao hàng trễ hai ngày không báo.", "gold_themes": ["delivery_communication"], "gold_aspect_sentiments": {"delivery_communication": "negative"}},
            {"record_id": "T3", "text": "Chờ phản hồi ba ngày chưa trả lời.", "gold_themes": ["response_time"], "gold_aspect_sentiments": {"response_time": "negative"}},
            {"record_id": "T4", "text": "Tài liệu hướng dẫn lắp đặt đầy đủ.", "gold_themes": ["product_documentation"], "gold_aspect_sentiments": {"product_documentation": "positive"}},
            {"record_id": "T5", "text": "Kỹ thuật viên điều phối đúng giờ.", "gold_themes": ["service_coordination"], "gold_aspect_sentiments": {"service_coordination": "positive"}},
            {"record_id": "T6", "text": "Động cơ chạy nóng bất thường.", "gold_themes": ["reported_product_concern"], "gold_aspect_sentiments": {"reported_product_concern": "negative"}},
            {"record_id": "T7", "text": "Hẹn lịch bảo trì rất nhanh.", "gold_themes": ["service_coordination"], "gold_aspect_sentiments": {"service_coordination": "positive"}},
            {"record_id": "T8", "text": "Catalogue thiếu thông số kỹ thuật.", "gold_themes": ["product_documentation"], "gold_aspect_sentiments": {"product_documentation": "negative"}},
        ]
        val_rows = [
            {"record_id": "V1", "text": "Báo giá thiếu phần vận chuyển.", "gold_themes": ["quotation_clarity"], "gold_aspect_sentiments": {"quotation_clarity": "negative"}},
        ]
        (tdir / "train.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in train_rows) + "\n", encoding="utf-8")
        (tdir / "val.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in val_rows) + "\n", encoding="utf-8")
        (tdir / "test.jsonl").write_text("", encoding="utf-8")
        with (tdir / "self_labeled.csv").open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=["id", "tap", "cau_phan_hoi", "chu_de", "cam_xuc", "da_duyet", "ghi_chu"])
            w.writeheader()
            w.writerow({"id": "SL1", "tap": "train", "cau_phan_hoi": "Phản hồi qua email quá chậm.", "chu_de": "response_time", "cam_xuc": "response_time=negative", "da_duyet": "ai", "ghi_chu": ""})
        return tdir

    @staticmethod
    def _hash_models_dir() -> dict[str, str]:
        models_dir = Path(__file__).resolve().parents[1] / "models"
        if not models_dir.exists():
            return {}
        return {
            str(p.relative_to(models_dir)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(models_dir.rglob("*"))
            if p.is_file()
        }

    def test_e1_find_leakage_detects_overlapping_templates(self):
        tdir = self._make_mini_training_dir()
        sheet = self.tmp_dir / "leak_sheet.csv"
        with sheet.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=LABEL_SHEET_COLUMNS)
            w.writeheader()
            w.writerow({"id": "L1", "tap": "test", "cau_phan_hoi": "Báo giá rõ ràng từng hạng mục.", "chu_de": "quotation_clarity", "cam_xuc": "quotation_clarity=positive", "da_duyet": "x"})
            w.writerow({"id": "L2", "tap": "test", "cau_phan_hoi": "Phản hồi qua email quá chậm.", "chu_de": "response_time", "cam_xuc": "response_time=negative", "da_duyet": "x"})
            w.writerow({"id": "L3", "tap": "test", "cau_phan_hoi": "Biến tần lắp đặt ổn định ngoài công trường.", "chu_de": "reported_product_concern", "cam_xuc": "reported_product_concern=positive", "da_duyet": "x"})

        leak = find_leakage(sheet, training_dir=tdir)
        self.assertEqual(leak["total_test"], 3)
        self.assertEqual(leak["leaked_test_count"], 2)
        self.assertEqual(leak["clean_test_count"], 1)
        self.assertEqual(leak["by_source"]["train.jsonl"], 1)
        self.assertEqual(leak["by_source"]["self_labeled.csv (train)"], 1)

        chk = check_label_sheet(sheet, training_dir=tdir)
        self.assertEqual(chk["leakage"]["leaked_test_count"], 2)

    def test_e2_holdout_retrain_has_zero_overlap_and_preserves_models_dir(self):
        tdir = self._make_mini_training_dir()
        sheet = self.tmp_dir / "holdout_sheet.csv"
        with sheet.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=LABEL_SHEET_COLUMNS)
            w.writeheader()
            w.writerow({"id": "HR1", "tap": "test", "cau_phan_hoi": "Báo giá rõ ràng từng hạng mục.", "chu_de": "quotation_clarity", "cam_xuc": "quotation_clarity=positive", "da_duyet": "x"})
            w.writerow({"id": "HR2", "tap": "test", "cau_phan_hoi": "Sản phẩm vận hành êm ngoài dự kiến.", "chu_de": "reported_product_concern", "cam_xuc": "reported_product_concern=positive", "da_duyet": "x"})

        before_hashes = self._hash_models_dir()
        out_md = self.tmp_dir / "holdout_eval.md"
        res = evaluate_human_labels(
            sheet,
            out_path=out_md,
            training_dir=tdir,
            n_bootstrap=20,
            holdout_retrain=True,
            retrain_epochs=25,
            include_visfd=False,
        )
        after_hashes = self._hash_models_dir()
        self.assertEqual(before_hashes, after_hashes)

        rs = res["retrain_stats"]
        self.assertIsNotNone(rs)
        self.assertEqual(rs["remaining_overlap"], 0)
        self.assertLess(rs["train_after"], rs["train_before"])
        md_text = out_md.read_text(encoding="utf-8")
        self.assertIn("rules_only", md_text)
        self.assertIn("chỉ mang tính tham khảo", md_text)

        # Kiểm tra --use-production-model in cảnh báo thổi phồng
        prod_res = evaluate_human_labels(
            sheet,
            out_path=self.tmp_dir / "prod_eval.md",
            training_dir=tdir,
            n_bootstrap=20,
            holdout_retrain=False,
        )
        self.assertIn("mô hình đã thấy 1 câu test, kết quả bị thổi phồng", prod_res["production_warning"])

    def test_e2b_exclude_note_filters_matching_rows(self):
        tdir = self._make_mini_training_dir()
        sheet = self.tmp_dir / "exclude_note_sheet.csv"
        with sheet.open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=LABEL_SHEET_COLUMNS)
            w.writeheader()
            w.writerow({"id": "N1", "tap": "test", "cau_phan_hoi": "Câu do nhân viên tự viết thử nghiệm.", "chu_de": "response_time", "cam_xuc": "response_time=neutral", "da_duyet": "x", "ghi_chu": "câu do nhân viên viết"})
            w.writerow({"id": "N2", "tap": "test", "cau_phan_hoi": "Khách hàng khen giao hàng nhanh.", "chu_de": "delivery_communication", "cam_xuc": "delivery_communication=positive", "da_duyet": "x", "ghi_chu": ""})

        res = evaluate_human_labels(
            sheet,
            out_path=self.tmp_dir / "note_eval.md",
            training_dir=tdir,
            n_bootstrap=20,
            holdout_retrain=False,
        )
        self.assertEqual(res["excluded_by_note_count"], 1)
        self.assertEqual(res["evaluated_test_count"], 1)


if __name__ == "__main__":
    unittest.main()
