"""Local (no-API) classifier: training, persistence, hybrid merge with rules, and admin retrain API."""
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from voc.ai.local_model import LocalVocModel, enrich_with_model, featurize, load_cached, split_clauses
from voc.ai.training_data import (
    augment_multi_aspect,
    load_self_labeled_csv,
    load_visfd_sentiment,
    reviewed_records_from_store,
    score,
    template_key,
    train_and_evaluate,
    write_jsonl,
)
from voc.ai_client import analyze_with_ai_fallback, save_ai_config
from voc.rules import analyze_text
from voc.store import VocStore
from voc.web.app import create_server

ROOT_DIR = Path(__file__).resolve().parents[1]

# Small hand-written corpus in the app taxonomy (enough to train a working toy model).
CORPUS = [
    ("Giao hàng trễ 3 ngày mà không ai báo trước", ["delivery_communication"], {"delivery_communication": "negative"}),
    ("Lịch giao hàng được cập nhật đầy đủ, giao đúng hẹn", ["delivery_communication"], {"delivery_communication": "positive"}),
    ("Hàng về chậm so với lịch hẹn, phải gọi hỏi nhiều lần", ["delivery_communication"], {"delivery_communication": "negative"}),
    ("giao hang dung hen, co bao truoc lich giao", ["delivery_communication"], {"delivery_communication": "positive"}),
    ("Báo giá rõ ràng, đủ hạng mục và chi phí vận chuyển", ["quotation_clarity"], {"quotation_clarity": "positive"}),
    ("Báo giá thiếu thuế VAT và điều khoản thanh toán chưa rõ", ["quotation_clarity"], {"quotation_clarity": "negative"}),
    ("bao gia minh bach, de doi chieu", ["quotation_clarity"], {"quotation_clarity": "positive"}),
    ("Bảng báo giá khó hiểu, không tách phần phụ tùng", ["quotation_clarity"], {"quotation_clarity": "negative"}),
    ("Kỹ thuật viên đến đúng lịch hẹn và bảo trì rất kỹ", ["service_coordination"], {"service_coordination": "positive"}),
    ("Hẹn lịch kỹ thuật viên ba lần vẫn chưa ai xuống", ["service_coordination"], {"service_coordination": "negative"}),
    ("ky thuat vien lap dat nhanh, nhiet tinh", ["service_coordination"], {"service_coordination": "positive"}),
    ("Đội kỹ thuật dời lịch bảo trì liên tục", ["service_coordination"], {"service_coordination": "negative"}),
    ("Gọi hotline cả buổi không ai nghe máy", ["response_time"], {"response_time": "negative"}),
    ("Nhân viên phản hồi email trong vòng một giờ, rất nhanh", ["response_time"], {"response_time": "positive"}),
    ("goi tong dai mai khong ai tra loi", ["response_time"], {"response_time": "negative"}),
    ("Yêu cầu gửi từ thứ hai đến nay chưa được trả lời", ["response_time"], {"response_time": "negative"}),
    ("Biến tần báo lỗi quá dòng liên tục khi chạy tải cao", ["reported_product_concern"], {"reported_product_concern": "negative"}),
    ("Động cơ chạy êm, ổn định sau bảo dưỡng", ["reported_product_concern"], {"reported_product_concern": "positive"}),
    ("dong co rung manh va keu to bat thuong", ["reported_product_concern"], {"reported_product_concern": "negative"}),
    ("Thiết bị hoạt động bình thường, chưa ghi nhận sự cố", ["reported_product_concern"], {"reported_product_concern": "neutral"}),
    ("Tài liệu hướng dẫn tiếng Việt thiếu phần cài đặt thông số", ["product_documentation"], {"product_documentation": "negative"}),
    ("Catalogue và chứng nhận CO CQ gửi kèm đầy đủ", ["product_documentation"], {"product_documentation": "positive"}),
    ("tai lieu huong dan kho hieu, thieu ban tieng Viet", ["product_documentation"], {"product_documentation": "negative"}),
    ("Hướng dẫn lắp đặt in rõ ràng, dễ làm theo", ["product_documentation"], {"product_documentation": "positive"}),
]


def _records(rows, prefix):
    return [
        {"record_id": f"{prefix}{i}", "text": t, "gold_themes": th, "gold_aspect_sentiments": asp}
        for i, (t, th, asp) in enumerate(rows)
    ]


class LocalModelCoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        records = _records(CORPUS, "R")
        cls.model = LocalVocModel().fit(records * 3, records, epochs=200)

    def test_features_cover_unaccented_text_and_negation(self):
        a = set(featurize("Giao hàng trễ"))
        b = set(featurize("giao hang tre"))
        self.assertTrue({f for f in a if f.startswith("p:")} & {f for f in b if f.startswith("p:")})
        self.assertIn("n:nhanh", featurize("phản hồi không nhanh"))

    def test_clause_split_offsets_point_into_source(self):
        text = "Báo giá rõ ràng, nhưng giao hàng trễ 3 ngày."
        for s, e in split_clauses(text):
            self.assertTrue(text[s:e].strip())
            self.assertEqual(text[s:e], text[s:e].strip())

    def test_model_learns_training_corpus(self):
        res = score(_records(CORPUS, "R"), lambda t: {
            "themes": self.model.predict(t)["themes"],
            "aspect_sentiments": {k: a["sentiment"] for k, a in self.model.predict(t)["aspects"].items()},
        })
        self.assertGreaterEqual(res["theme_macro_f1"], 0.9)

    def test_multi_aspect_sentiment_is_learned_per_clause_not_as_mixed(self):
        rec = {
            "text": "Báo giá rõ ràng, nhưng giao hàng trễ 3 ngày",
            "gold_themes": ["quotation_clarity", "delivery_communication"],
            "gold_aspect_sentiments": {"quotation_clarity": "positive", "delivery_communication": "negative"},
        }
        rows = dict(self.model._sentiment_rows([rec]))
        self.assertNotIn("mixed", rows.values())
        self.assertEqual(rows.get("Báo giá rõ ràng"), "positive")
        self.assertEqual(rows.get("giao hàng trễ 3 ngày"), "negative")
        same = dict(rec, gold_aspect_sentiments={"quotation_clarity": "negative", "delivery_communication": "negative"})
        self.assertEqual(self.model._sentiment_rows([same]), [(same["text"], "negative")])

    def test_save_and_load_roundtrip_gives_same_predictions(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.model.save(tmp)
            loaded = LocalVocModel.load(tmp)
            text = "giao hang tre, khong ai bao truoc"
            self.assertEqual(self.model.predict(text)["themes"], loaded.predict(text)["themes"])
            self.assertAlmostEqual(
                self.model.predict(text)["theme_probs"]["delivery_communication"],
                loaded.predict(text)["theme_probs"]["delivery_communication"],
                places=5,
            )

    def test_hybrid_keeps_rule_themes_and_priority_flags(self):
        text = "Máy biến tần bốc khói và có mùi khét, giao hàng thì trễ."
        base = analyze_text(text)
        merged = enrich_with_model(base, text, self.model)
        for t in base["themes"]:
            self.assertIn(t, merged["themes"])
        self.assertEqual(merged["priority_flags"], base["priority_flags"])
        self.assertTrue(merged["priority_flags"])
        self.assertEqual(merged["aspect_sentiments"].get("reported_product_concern"), "negative")

    def test_model_evidence_is_grounded_in_source_text(self):
        text = "goi tong dai ca buoi khong ai nghe may"
        merged = enrich_with_model(analyze_text(text), text, self.model)
        for ev in merged["evidence"]:
            self.assertEqual(text[ev["start"]:ev["end"]], ev["quote"])

    def test_model_fills_rule_abstention(self):
        # Wording the rules do not cover (the SongNhat draft vocabulary now catches "rung manh, keu to").
        text = "dong co keu bat thuong khi chay"
        base = analyze_text(text)
        merged = enrich_with_model(base, text, self.model)
        self.assertIn("reported_product_concern", merged["themes"])
        self.assertIn("reported_product_concern", merged["local_model_added_themes"])


class TrainingDataTests(unittest.TestCase):
    def test_template_key_ignores_codes_and_numbers(self):
        a = template_key("Biến tần ABB-ACS580 lỗi quá dòng tại dây chuyền 2 (Tổ B #183).")
        b = template_key("Biến tần ABB-ACH880 lỗi quá dòng tại dây chuyền 5 (Tổ C #12).")
        self.assertEqual(a, b)

    def test_augmentation_builds_two_theme_records(self):
        aug = augment_multi_aspect(_records(CORPUS, "R"), n=10)
        self.assertEqual(len(aug), 10)
        for r in aug:
            self.assertEqual(len(r["gold_themes"]), 2)
            self.assertEqual(set(r["gold_aspect_sentiments"]), set(r["gold_themes"]))

    def test_train_and_evaluate_reports_rules_model_hybrid_and_never_trains_on_test(self):
        with tempfile.TemporaryDirectory() as tmp:
            recs = _records(CORPUS, "R")
            write_jsonl(Path(tmp) / "train.jsonl", recs[::2] * 2)
            write_jsonl(Path(tmp) / "val.jsonl", recs[1::4])
            write_jsonl(Path(tmp) / "test.jsonl", recs[3::4])
            leaked = [dict(recs[3], record_id="LEAK")]
            model, report = train_and_evaluate(Path(tmp), extra_train=leaked, epochs=80)
            self.assertEqual(report["data"]["human_review_records"], 0)
            self.assertEqual(set(report["test"]), {"rules_only", "model_only", "hybrid"})

    def _write_csv(self, folder, rows):
        lines = ["id,tap,cau_phan_hoi,chu_de,cam_xuc,da_duyet,ghi_chu"] + rows
        (Path(folder) / "self_labeled.csv").write_text("\n".join(lines) + "\n", encoding="utf-8-sig")

    def test_self_labeled_csv_uses_only_reviewed_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write_csv(tmp, [
                "SL-1,train,Giao hàng trễ,delivery_communication,delivery_communication=negative,x,",
                "SL-2,test,Báo giá rõ ràng,quotation_clarity,quotation_clarity=positive,ok,",
                "SL-3,train,Chưa duyệt câu này,response_time,response_time=negative,,",
            ])
            data = load_self_labeled_csv(Path(tmp) / "self_labeled.csv")
            self.assertEqual([r["record_id"] for r in data["train"]], ["SL-1"])
            self.assertEqual(data["test"][0]["gold_aspect_sentiments"], {"quotation_clarity": "positive"})
            self.assertEqual(data["unreviewed"], 1)
            self.assertEqual(data["human_reviewed"], 2)
            self.assertEqual(data["ai_checked"], 0)
            self.assertEqual(len(load_self_labeled_csv(Path(tmp) / "self_labeled.csv", include_unreviewed=True)["train"]), 2)

    def test_ai_checked_rows_are_used_but_counted_apart_from_human_review(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write_csv(tmp, [
                "SL-1,train,Giao hàng trễ,delivery_communication,delivery_communication=negative,ai,",
                "SL-2,train,Báo giá rõ ràng,quotation_clarity,quotation_clarity=positive,x,",
            ])
            data = load_self_labeled_csv(Path(tmp) / "self_labeled.csv")
            self.assertEqual(len(data["train"]), 2)
            self.assertEqual((data["ai_checked"], data["human_reviewed"]), (1, 1))
            self.assertEqual(data["train"][0]["source"], "self_labeled:ai_checked")

    def test_self_labeled_csv_reports_bad_labels(self):
        with tempfile.TemporaryDirectory() as tmp:
            self._write_csv(tmp, [
                "SL-1,train,Câu một,delivery,delivery=negative,x,",
                "SL-2,train,Câu hai,quotation_clarity,quotation_clarity=tot,x,",
                "SL-3,train,Câu ba,response_time,,x,",
            ])
            with self.assertRaises(ValueError) as ctx:
                load_self_labeled_csv(Path(tmp) / "self_labeled.csv")
            for rid in ("SL-1", "SL-2", "SL-3"):
                self.assertIn(rid, str(ctx.exception))

    def test_self_labeled_test_rows_are_scored_but_never_trained(self):
        with tempfile.TemporaryDirectory() as tmp:
            recs = _records(CORPUS, "R")
            write_jsonl(Path(tmp) / "train.jsonl", recs * 2)
            held = recs[0]
            self._write_csv(tmp, [
                f"SL-1,test,{held['text']},delivery_communication,delivery_communication=negative,x,",
            ])
            _, report = train_and_evaluate(Path(tmp), epochs=60)
            self.assertEqual(report["data"]["self_labeled_test_records"], 1)
            self.assertIn("self_labeled", report["independent"])

    def test_visfd_loader_keeps_uniform_polarity_train_rows_as_sentiment_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "ViSFD.csv"
            p.write_text(
                "dataset,type,index,comment,n_star,date_time,label\n"
                "UIT-ViSFD,train,0,Pin trâu máy mượt,5,x,{BATTERY#Positive};{PERFORMANCE#Positive};\n"
                "UIT-ViSFD,train,1,Pin kém nhưng camera đẹp,3,x,{BATTERY#Negative};{CAMERA#Positive};\n"
                "UIT-ViSFD,test,2,Máy lag quá,1,x,{PERFORMANCE#Negative};\n"
                "UIT-ViSFD,train,3,Nhân viên tư vấn tệ,1,x,{SER&ACC#Negative};\n",
                encoding="utf-8",
            )
            rows = load_visfd_sentiment(p, limit=30)
            self.assertEqual(sorted((r["text"], r["gold_sentiment"]) for r in rows),
                             [("Nhân viên tư vấn tệ", "negative"), ("Pin trâu máy mượt", "positive")])
            self.assertTrue(all(r["sentiment_only"] and r["gold_themes"] == [] for r in rows))

    def test_sentiment_only_records_do_not_change_theme_training(self):
        recs = _records(CORPUS, "R")
        extra = [{"text": "pin trâu, máy mượt, rất hài lòng", "gold_themes": [], "gold_sentiment": "positive", "sentiment_only": True}] * 5
        m = LocalVocModel().fit(recs * 2 + extra, recs, epochs=40)
        self.assertEqual(m.meta["train_records"], len(recs) * 2)
        self.assertEqual(m.meta["sentiment_only_records"], 5)

    def test_too_little_data_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            write_jsonl(Path(tmp) / "train.jsonl", _records(CORPUS[:3], "R"))
            with self.assertRaises(ValueError):
                train_and_evaluate(Path(tmp), epochs=10)


class LocalModelPipelineTests(unittest.TestCase):
    """The model is only used when enabled in ai_config.json and a trained model exists."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.config_dir = Path(self.tmp.name) / "configs"
        self.config_dir.mkdir()
        for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
            (self.config_dir / fname).write_text((ROOT_DIR / "configs" / fname).read_text(encoding="utf-8"), encoding="utf-8")
        self.model_dir = Path(self.tmp.name) / "model"
        records = _records(CORPUS, "R")
        LocalVocModel().fit(records * 3, records, epochs=200).save(self.model_dir)
        self._old_env = os.environ.get("VOC_LOCAL_MODEL_DIR")
        os.environ["VOC_LOCAL_MODEL_DIR"] = str(self.model_dir)

    def tearDown(self):
        if self._old_env is None:
            os.environ.pop("VOC_LOCAL_MODEL_DIR", None)
        else:
            os.environ["VOC_LOCAL_MODEL_DIR"] = self._old_env
        self.tmp.cleanup()

    def test_disabled_by_default(self):
        res = analyze_with_ai_fallback("dong co rung manh, keu to bat thuong", config_dir=self.config_dir)
        self.assertFalse(res.get("local_model_used", False))

    def test_enabled_model_enriches_analysis(self):
        save_ai_config({"local_model_enabled": True}, self.config_dir)
        self.assertIsNotNone(load_cached())
        res = analyze_with_ai_fallback("dong co rung manh, keu to bat thuong", config_dir=self.config_dir)
        self.assertTrue(res["local_model_used"])
        self.assertIn("reported_product_concern", res["themes"])

    def test_missing_model_falls_back_to_rules(self):
        save_ai_config({"local_model_enabled": True}, self.config_dir)
        os.environ["VOC_LOCAL_MODEL_DIR"] = str(Path(self.tmp.name) / "nothing_here")
        res = analyze_with_ai_fallback("Giao hàng trễ, không ai báo trước", config_dir=self.config_dir)
        self.assertFalse(res["local_model_used"])
        self.assertIn("delivery_communication", res["themes"])

    def test_reviewer_corrections_become_training_records(self):
        store = VocStore(db_path=Path(self.tmp.name) / "w.db", config_dir=self.config_dir)
        ing = store.ingest_single_feedback(
            {"record_id": "RV-1", "channel": "email", "text": "Cần phòng kế toán xem lại chứng từ báo giá", "event_time": "2026-11-20T08:00:00"},
            actor="admin",
        )
        item_id = ing["created_items"][0]["id"]
        self.assertEqual(reviewed_records_from_store(store), [])
        store.update_themes(item_id, ["quotation_clarity"], reason="sửa nhãn", role="reviewer", aspect_sentiments={"quotation_clarity": "neutral"})
        recs = reviewed_records_from_store(store)
        self.assertEqual(len(recs), 1)
        self.assertEqual(recs[0]["gold_themes"], ["quotation_clarity"])
        self.assertEqual(recs[0]["gold_aspect_sentiments"], {"quotation_clarity": "neutral"})


class LocalModelApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        config_dir = Path(self.tmp.name) / "configs"
        config_dir.mkdir()
        for fname in ("priority_keywords.csv", "taxonomy_v0.1.csv"):
            (config_dir / fname).write_text((ROOT_DIR / "configs" / fname).read_text(encoding="utf-8"), encoding="utf-8")
        self._old_env = os.environ.get("VOC_LOCAL_MODEL_DIR")
        os.environ["VOC_LOCAL_MODEL_DIR"] = str(Path(self.tmp.name) / "model")
        self.store = VocStore(db_path=Path(self.tmp.name) / "api.db", config_dir=config_dir)
        self.server = create_server(host="127.0.0.1", port=0, store=self.store)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.opener = build_opener(ProxyHandler({}))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.tokens = {r: self._login(r, p) for r, p in (("administrator", "admin123"), ("reviewer", "reviewer123"))}

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        if self._old_env is None:
            os.environ.pop("VOC_LOCAL_MODEL_DIR", None)
        else:
            os.environ["VOC_LOCAL_MODEL_DIR"] = self._old_env
        self.tmp.cleanup()

    def _login(self, u, p):
        req = Request(f"{self.base}/api/auth/login", data=json.dumps({"username": u, "password": p}).encode(), headers={"Content-Type": "application/json"}, method="POST")
        with self.opener.open(req) as resp:
            return json.loads(resp.read())["token"]

    def _req(self, method, path, who, payload=None):
        headers = {"Authorization": f"Bearer {self.tokens[who]}"}
        data = None
        if payload is not None:
            data = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
        with self.opener.open(Request(f"{self.base}{path}", data=data, headers=headers, method=method)) as resp:
            return json.loads(resp.read())

    def test_status_toggle_and_permissions(self):
        status = self._req("GET", "/api/ai/local-model", "reviewer")
        self.assertFalse(status["trained"])
        self.assertFalse(status["enabled"])
        with self.assertRaises(HTTPError) as ctx:
            self._req("POST", "/api/ai/local-model", "reviewer", {"enabled": True})
        self.assertEqual(ctx.exception.code, 403)
        with self.assertRaises(HTTPError) as ctx:
            self._req("POST", "/api/ai/local-model/retrain", "reviewer", {})
        self.assertEqual(ctx.exception.code, 403)
        cfg = self._req("POST", "/api/ai/local-model", "administrator", {"enabled": True})
        self.assertTrue(cfg["local_model_enabled"])
        self.assertTrue(self._req("GET", "/api/ai/local-model", "reviewer")["enabled"])


if __name__ == "__main__":
    unittest.main()
