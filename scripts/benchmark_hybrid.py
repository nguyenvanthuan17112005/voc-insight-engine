"""Benchmark Lexicon Baseline (Before) vs Hybrid Vietnamese Classifier (After) on held-out test split."""

from __future__ import annotations

import importlib.util
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from voc_app.hybrid_classifier import HybridVietnameseClassifier


def _load_nlp_mod() -> Any:
    p = PROJECT_ROOT / "5_layer_core" / "2_nlp_classification" / "nlp_classification_engine.py"
    spec = importlib.util.spec_from_file_location("nlp_cls", str(p))
    mod = importlib.util.module_from_spec(spec)
    sys.modules["nlp_cls"] = mod
    spec.loader.exec_module(mod)
    return mod


def compute_metrics(y_true: List[str], y_pred: List[str], labels: List[str]) -> Dict[str, Any]:
    cm: Dict[str, Dict[str, int]] = {t: {p: 0 for p in labels} for t in labels}
    for t, p in zip(y_true, y_pred):
        if t in cm and p in cm[t]:
            cm[t][p] += 1

    per_class: Dict[str, Dict[str, float]] = {}
    f1s: List[float] = []
    for c in labels:
        tp = cm[c][c]
        fp = sum(cm[t][c] for t in labels if t != c)
        fn = sum(cm[c][p] for p in labels if p != c)
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
        per_class[c] = {
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
            "support": tp + fn,
        }
        f1s.append(f1)

    acc = sum(1 for t, p in zip(y_true, y_pred) if t == p) / len(y_true) if y_true else 0.0
    return {
        "accuracy": round(acc, 4),
        "macro_f1": round(sum(f1s) / len(f1s), 4) if f1s else 0.0,
        "per_class": per_class,
        "confusion_matrix": cm,
    }


def main() -> None:
    splits_dir = PROJECT_ROOT / "5_layer_core" / "2_nlp_classification" / "splits"
    train_path = splits_dir / "train.jsonl"
    test_path = splits_dir / "test.jsonl"

    test_rows = [json.loads(l) for l in test_path.open(encoding="utf-8") if l.strip()]
    themes = sorted({r["gt_theme"] for r in test_rows})
    sents = ["positive", "negative", "mixed", "neutral"]

    # 1. Baseline (Before)
    nlp_mod = _load_nlp_mod()
    tax_path = PROJECT_ROOT / "5_layer_core" / "2_nlp_classification" / "taxonomy_v1.json"
    base_clf = nlp_mod.DeterministicLexiconClassifier(tax_path)

    base_theme_preds: List[str] = []
    base_sent_preds: List[str] = []
    base_safety_hits = 0
    safety_total = 0

    for r in test_rows:
        asps = base_clf.predict(r["text"])
        if asps:
            top = max(asps, key=lambda a: a.confidence)
            base_theme_preds.append(top.theme_id)
            base_sent_preds.append(top.sentiment)
        else:
            base_theme_preds.append("uncategorized")
            base_sent_preds.append("neutral")
        if r["gt_priority"]:
            safety_total += 1
            if any(a.theme_id == "safety_incident" for a in asps):
                base_safety_hits += 1

    # 2. Hybrid (After) - trained strictly on train.jsonl
    hyb_clf = HybridVietnameseClassifier(train_path)
    hyb_theme_preds: List[str] = []
    hyb_sent_preds: List[str] = []
    hyb_safety_hits = 0

    for r in test_rows:
        out = hyb_clf.predict_one(r["text"])
        hyb_theme_preds.append(out["theme_id"])
        hyb_sent_preds.append(out["sentiment"])
        if r["gt_priority"] and (out["priority_flag"] or out["theme_id"] == "safety_incident"):
            hyb_safety_hits += 1

    gt_themes = [r["gt_theme"] for r in test_rows]
    gt_sents = [r["gt_sentiment"] for r in test_rows]

    report = {
        "test_split_size": len(test_rows),
        "before_lexicon_baseline": {
            "theme": compute_metrics(gt_themes, base_theme_preds, themes),
            "sentiment": compute_metrics(gt_sents, base_sent_preds, sents),
            "safety_recall": round(base_safety_hits / safety_total, 4) if safety_total else 1.0,
        },
        "after_hybrid_vietnamese": {
            "theme": compute_metrics(gt_themes, hyb_theme_preds, themes),
            "sentiment": compute_metrics(gt_sents, hyb_sent_preds, sents),
            "safety_recall": round(hyb_safety_hits / safety_total, 4) if safety_total else 1.0,
        },
    }

    out_path = PROJECT_ROOT / "5_layer_core" / "2_nlp_classification" / "nlp_output" / "hybrid_benchmark_report.json"
    out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print("=== HELD-OUT TEST BENCHMARK (N =", len(test_rows), ") ===")
    print(f"BEFORE Theme Macro F1    : {report['before_lexicon_baseline']['theme']['macro_f1']}")
    print(f"AFTER  Theme Macro F1    : {report['after_hybrid_vietnamese']['theme']['macro_f1']}")
    print(f"BEFORE Sentiment Macro F1: {report['before_lexicon_baseline']['sentiment']['macro_f1']}")
    print(f"AFTER  Sentiment Macro F1: {report['after_hybrid_vietnamese']['sentiment']['macro_f1']}")
    print(f"BEFORE Safety Recall     : {report['before_lexicon_baseline']['safety_recall']}")
    print(f"AFTER  Safety Recall     : {report['after_hybrid_vietnamese']['safety_recall']}")


if __name__ == "__main__":
    main()
