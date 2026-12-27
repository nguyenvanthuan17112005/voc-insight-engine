"""Lỗi tìm được khi bấm thử toàn bộ giao diện: cảnh báo điện, bảng sản phẩm, báo cáo đã bị thay thế."""
import shutil
import tempfile
import unittest
from pathlib import Path

from voc.ai.guarded_adapter import build_intelligence_summary_safe
from voc.ai.local_model import enrich_with_model
from voc.rules import analyze_text, scan_priority_only
from voc.store import VocStore

ROOT = Path(__file__).resolve().parents[1]


class ElectricalDangerTests(unittest.TestCase):
    def test_electric_danger_is_flagged(self):
        for text in ("Hàng về trễ, động cơ bị rò điện", "Tủ bị rò rỉ điện ra vỏ", "Vỏ máy nhiễm điện",
                     "Thợ bị điện giật khi mở tủ", "Có tia lửa điện ở cầu đấu", "dong co bi ro dien"):
            self.assertTrue(scan_priority_only(text)[0], text)

    def test_leaking_oil_is_not_an_electric_danger(self):
        for text in ("Hộp số bị rò dầu", "Máy bị rò rỉ dầu ở mặt bích", "Giá điện tử ổn"):
            self.assertEqual(scan_priority_only(text)[0], [], text)


class ProductTableTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        db = Path(self.tmp.name) / "voc.db"
        shutil.copy(ROOT / "data/seed/voc_demo.db", db)
        self.store = VocStore(db_path=db, config_dir=ROOT / "configs")

    def test_counts_every_feedback_and_same_for_each_role(self):
        total = len(self.store.list_items(role="analyst", status="accepted"))
        self.assertGreater(total, 500)
        tables = [build_intelligence_summary_safe(self.store, r)["product_intelligence"] for r in ("analyst", "admin")]
        self.assertEqual(tables[0], tables[1])
        self.assertEqual(sum(p["items"] for p in tables[0]), total)
        self.assertNotEqual(tables[0][0]["product_id"], "unknown")

    def test_superseded_report_explains_itself(self):
        report = self.store.create_report("", "", role="admin", actor="admin")
        self.store.update_report_status(report["id"], "superseded", role="admin", actor="admin")
        with self.assertRaisesRegex(ValueError, "Hãy tạo báo cáo mới"):
            self.store.update_report_status(report["id"], "under_review", role="admin", actor="admin")


class SharedClauseTests(unittest.TestCase):
    def test_words_about_another_theme_are_not_credited(self):
        # "Máy sơn xanh" praises nothing, so the machine must not take the complaint about the documents.
        text = "Máy sơn xanh, tài liệu hướng dẫn còn thiếu"
        clause = "tài liệu hướng dẫn còn thiếu"
        start = text.index(clause)

        class Model:
            thresholds, meta = {}, {}

            def predict(self, _):
                a = {"sentiment": "neutral", "sentiment_confidence": 0.9, "start": start,
                     "end": start + len(clause), "quote": clause}
                return {"themes": ["reported_product_concern"], "theme_probs": {"reported_product_concern": 0.9},
                        "aspects": {"reported_product_concern": a}, "sentiment": "neutral", "sentiment_confidence": 0.9}

        out = enrich_with_model(analyze_text(text), text, Model())["aspect_sentiments"]
        self.assertEqual(out["product_documentation"], "negative")
        self.assertEqual(out["reported_product_concern"], "neutral")


if __name__ == "__main__":
    unittest.main()
