"""Train the local VoC classifier (no API, no GPU) and report accuracy before/after.

Usage (from the repo root):
    # 1) one-off: import project A's labelled splits into data/training/ (app taxonomy)
    python scripts/train_local_model.py --import-a "<path to>/5_layer_core/2_nlp_classification/splits"

    # 2) train (+ learn from reviewer corrections in the workspace DB) and save the model
    python scripts/train_local_model.py --db data/runtime/voc_workspace.db

Outputs: models/local_voc_model/ (weights, vocab, meta with metrics)
         docs/evidence/local-model-eval.json and local-model-eval.md
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from voc.ai.local_model import DEFAULT_MODEL_DIR, THEMES  # noqa: E402
from voc.ai.training_data import (  # noqa: E402
    DEFAULT_TRAINING_DIR,
    import_project_a_splits,
    load_visfd_sentiment,
    reviewed_records_from_store,
    train_and_evaluate,
)


def _fmt(x):
    return f"{x:.3f}"


def write_markdown(report: dict, path: Path) -> None:
    lines = [
        "# Đánh giá mô hình phân loại cục bộ (không dùng API)",
        "",
        f"- Thời điểm train: {report['meta']['trained_at']}",
        f"- Dữ liệu train: {report['data']['train_records']} bản ghi + {report['data']['human_review_records']} bản ghi do nhân viên kiểm duyệt "
        f"(nhân trọng số x{report['data']['human_review_weight']}); val: {report['data']['val_records']}; test: {report['data']['test_records']}",
        f"- Câu tự gán nhãn đã duyệt (`self_labeled.csv`): {report['data'].get('self_labeled_train_records', 0)} câu train (x{report['data']['human_review_weight']}), "
        f"{report['data'].get('self_labeled_test_records', 0)} câu test độc lập; trong đó {report['data'].get('self_labeled_human_reviewed', 0)} câu người duyệt, "
        f"{report['data'].get('self_labeled_ai_checked', 0)} câu **chỉ do AI kiểm tra** (chưa có người duyệt); còn {report['data'].get('self_labeled_unreviewed', 0)} câu chưa duyệt (không dùng)",
        f"- Thời gian train: {report['train_seconds']} giây; dự đoán trung bình: {report['predict_ms']} ms/bản ghi",
        "- **Lưu ý:** dữ liệu hiện là dữ liệu tổng hợp (synthetic) của nhóm, chưa phải dữ liệu thật của Song Nhật. "
        "Số liệu dưới đây chỉ so sánh các cách làm với nhau, không dùng để nghiệm thu AT 01/AT 02.",
        "",
    ]
    if "test" in report:
        lines += [
            "## So sánh trên tập test (không dùng khi train)",
            "",
            "| Cách | Theme macro F1 | Theme F1 thấp nhất | Aspect sentiment F1 (e2e) | Không gán được chủ đề |",
            "|---|---|---|---|---|",
        ]
        for name, label in (("rules_only", "Chỉ luật từ khóa (trước)"), ("model_only", "Chỉ mô hình"), ("hybrid", "Luật + mô hình (đang dùng)")):
            s = report["test"][name]
            lines.append(f"| {label} | {_fmt(s['theme_macro_f1'])} | {_fmt(s['theme_min_f1'])} | {_fmt(s['aspect_sentiment_e2e_macro_f1'])} | {s['abstentions']}/{s['records']} |")
        lines += ["", "## F1 theo chủ đề (luật + mô hình)", "", "| Chủ đề | Support | Precision | Recall | F1 |", "|---|---|---|---|---|"]
        for t in THEMES:
            p = report["test"]["hybrid"]["per_theme"][t]
            lines.append(f"| {t} | {p['support']} | {_fmt(p['precision'])} | {_fmt(p['recall'])} | {_fmt(p['f1'])} |")
    if report.get("independent"):
        lines += [
            "",
            "## Bộ kiểm tra độc lập (câu viết tay, không sinh từ cùng mẫu)",
            "",
            "| Bộ | Cách | Theme macro F1 | Aspect sentiment F1 (e2e) | Không gán được |",
            "|---|---|---|---|---|",
        ]
        for set_name, res in report["independent"].items():
            for name, label in (("rules_only", "Chỉ luật"), ("model_only", "Chỉ mô hình"), ("hybrid", "Luật + mô hình")):
                s = res[name]
                lines.append(f"| {set_name} | {label} | {_fmt(s['theme_macro_f1'])} | {_fmt(s['aspect_sentiment_e2e_macro_f1'])} | {s['abstentions']}/{s['records']} |")
    lines += [
        "",
        "## Ghi chú phương pháp",
        "",
        "- Dữ liệu dự án A (891 câu, 1 chủ đề/câu) được quy đổi sang 6 chủ đề của ứng dụng và **chia lại theo mẫu câu** "
        "(template) để câu test không trùng mẫu với câu train. Chia ngẫu nhiên ban đầu làm 66% câu test giống câu train ≥ 50% "
        "và cho F1 ảo 0,99.",
        "- Dữ liệu dự án A không có chủ đề `product_documentation`; chủ đề này chỉ được học từ câu tự gán nhãn (nếu đã duyệt).",
        "- Câu tự gán nhãn (`self_labeled.csv`) do AI soạn và gợi ý nhãn; dòng đánh dấu `ai` mới chỉ được AI rà lại, dòng `x` đã có người duyệt. Đây chưa phải phản hồi thật của khách hàng, và bộ test 60 câu cũng do cùng nguồn soạn nên số đo trên đó có thể cao hơn thực tế.",
        "- Nhãn gốc chỉ có 1 chủ đề/câu nên khi luật gắn thêm chủ đề phụ đúng thực tế vẫn bị tính là sai — F1 của cách "
        "\"Luật + mô hình\" trên tập test vì vậy thấp hơn thực tế.",
        "- Cờ cảnh báo an toàn (ANL 05) luôn do luật xác định quyết định; mô hình không bật/tắt cờ này.",
    ]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--import-a", type=Path, help="project A splits dir to import into data/training/")
    ap.add_argument("--training-dir", type=Path, default=DEFAULT_TRAINING_DIR)
    ap.add_argument("--model-dir", type=Path, default=DEFAULT_MODEL_DIR)
    ap.add_argument("--db", type=Path, help="workspace DB to learn reviewer corrections from")
    ap.add_argument("--evidence-dir", type=Path, default=ROOT / "docs" / "evidence")
    ap.add_argument("--epochs", type=int, default=250)
    ap.add_argument("--include-unreviewed", action="store_true",
                    help="also use rows of self_labeled.csv not yet marked da_duyet (trial runs only)")
    ap.add_argument("--visfd-limit", type=int, default=0,
                    help="add N sentiment-only comments from UIT-ViSFD (data/external/visfd/ViSFD.csv); 0 = off")
    args = ap.parse_args(argv)

    if args.import_a:
        rep = import_project_a_splits(args.import_a, args.training_dir)
        print("Imported:", json.dumps(rep, ensure_ascii=False))

    extra = []
    if args.db:
        from voc.store import VocStore

        extra = reviewed_records_from_store(VocStore(db_path=args.db))
        print(f"Human-reviewed records from DB: {len(extra)}")

    t0 = time.perf_counter()
    external = load_visfd_sentiment(limit=args.visfd_limit) if args.visfd_limit else []
    model, report = train_and_evaluate(args.training_dir, extra_train=extra, epochs=args.epochs,
                                       include_unreviewed=args.include_unreviewed, external_sentiment=external)
    print(f"External sentiment records (UIT-ViSFD): {report['data']['external_sentiment_records']}")
    d = report["data"]
    print(f"Self-labelled: train {d['self_labeled_train_records']}, test {d['self_labeled_test_records']}, "
          f"not yet reviewed {d['self_labeled_unreviewed']}")
    train_seconds = round(time.perf_counter() - t0, 1)

    sample = ["Giao hàng trễ 3 ngày, không ai báo trước."] * 50
    t1 = time.perf_counter()
    for s in sample:
        model.predict(s)
    predict_ms = round((time.perf_counter() - t1) * 1000 / len(sample), 2)

    report["train_seconds"] = train_seconds
    report["predict_ms"] = predict_ms
    summary = {k: report["test"][k] for k in report.get("test", {})}
    model.save(args.model_dir, extra_meta={"evaluation": {k: {m: v[m] for m in ("theme_macro_f1", "theme_min_f1", "aspect_sentiment_e2e_macro_f1", "abstentions", "records")} for k, v in summary.items()}, "data": report["data"]})
    report["meta"] = model.meta
    (args.evidence_dir).mkdir(parents=True, exist_ok=True)
    (args.evidence_dir / "local-model-eval.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    write_markdown(report, args.evidence_dir / "local-model-eval.md")

    print(f"Model saved to {args.model_dir} (train {train_seconds}s, predict {predict_ms} ms/record)")
    for k, s in summary.items():
        print(f"  {k:<11} theme macro F1={s['theme_macro_f1']:.3f}  min={s['theme_min_f1']:.3f}  aspect-sent F1={s['aspect_sentiment_e2e_macro_f1']:.3f}  abstain={s['abstentions']}/{s['records']}")
    for set_name, res in report.get("independent", {}).items():
        print(f"  [{set_name}] " + "  ".join(
            f"{k}: theme {v['theme_macro_f1']:.3f} / sent {v['aspect_sentiment_e2e_macro_f1']:.3f}" for k, v in res.items()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
