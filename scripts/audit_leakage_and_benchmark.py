"""Audit Phase 5 train/test template overlap and benchmark on an independent unseen test set."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Dict, List

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from voc_app.hybrid_classifier import HybridVietnameseClassifier

MASK_RE = re.compile(r"(ABB-[A-Z0-9]+|BALDOR-[A-Z0-9]+|DODGE-[A-Z0-9-]+|\[SN-\d+\]|#\d+|\b\d+\b)")


def skeleton(text: str) -> str:
    return re.sub(r"\s+", " ", MASK_RE.sub("<ID>", text.lower())).strip()


UNSEEN_CASES: List[Dict[str, str]] = [
    {"text": "May bien tan chay nong ran va co mui khet o tu dien, xin dung chuyen gap.", "gt_theme": "safety_incident", "gt_sentiment": "negative", "gt_priority": True},
    {"text": "Ky thuat vien xuong ho tro can chinh dong co rat nhanh va nhiet tinh.", "gt_theme": "technical_support", "gt_sentiment": "positive", "gt_priority": False},
    {"text": "Bao gia thieu thue VAT va dieu khoan thanh toan chua ro rang.", "gt_theme": "pricing_quotation", "gt_sentiment": "negative", "gt_priority": False},
    {"text": "Hang giao tre 5 ngay so voi lich hen nhung nhan vien CSKH giai thich rat chu dao.", "gt_theme": "delivery_leadtime", "gt_sentiment": "mixed", "gt_priority": False},
    {"text": "Dong co chay em va ben, tuy nhien tai lieu huong dan tieng Viet hoi kho hieu.", "gt_theme": "product_quality", "gt_sentiment": "mixed", "gt_priority": False},
    {"text": "Hotline goi may lan ko thay ai nghe may, thai do phan hoi qua cham.", "gt_theme": "customer_service", "gt_sentiment": "negative", "gt_priority": False},
    {"text": "Thiet bi hoat dong on dinh, khong co tieng on bat thuong sau bao tri.", "gt_theme": "product_quality", "gt_sentiment": "positive", "gt_priority": False},
    {"text": "Da gui yeu cau bao gia moi cho lo bac dan, nho kinh doanh gui lai trong tuan.", "gt_theme": "pricing_quotation", "gt_sentiment": "neutral", "gt_priority": False},
    {"text": "Tui dien bi chap dien va boc khoi nhẹ luc khoi dong ca sang.", "gt_theme": "safety_incident", "gt_sentiment": "negative", "gt_priority": True},
    {"text": "Doi ky thuat da kiem tra cach dien xong, thiet bi khong bi loi gi them.", "gt_theme": "technical_support", "gt_sentiment": "positive", "gt_priority": False},
    {"text": "Giao nhan dung hen, day du chung tu CO/CQ kem theo lo hang.", "gt_theme": "delivery_leadtime", "gt_sentiment": "positive", "gt_priority": False},
    {"text": "Nhan vien tu van nhiet tinh nhung phan hoi bao gia hoi lau.", "gt_theme": "customer_service", "gt_sentiment": "mixed", "gt_priority": False},
]


def main() -> None:
    splits_dir = PROJECT_ROOT / "5_layer_core" / "2_nlp_classification" / "splits"
    train_rows = [json.loads(l) for l in (splits_dir / "train.jsonl").open(encoding="utf-8") if l.strip()]
    test_rows = [json.loads(l) for l in (splits_dir / "test.jsonl").open(encoding="utf-8") if l.strip()]

    train_skel = {skeleton(r["text"]) for r in train_rows}
    overlap = sum(1 for r in test_rows if skeleton(r["text"]) in train_skel)

    clf = HybridVietnameseClassifier(splits_dir / "train.jsonl")

    # Save unseen independent test set
    unseen_path = splits_dir / "unseen_independent_test.jsonl"
    with unseen_path.open("w", encoding="utf-8") as f:
        for idx, row in enumerate(UNSEEN_CASES, start=1):
            f.write(json.dumps({"record_id": f"UNSEEN_{idx:03d}", **row}, ensure_ascii=False) + "\n")

    t_ok = 0
    s_ok = 0
    p_hits = 0
    p_tot = 0
    for r in UNSEEN_CASES:
        out = clf.predict_one(r["text"])
        if out["theme_id"] == r["gt_theme"]:
            t_ok += 1
        if out["sentiment"] == r["gt_sentiment"]:
            s_ok += 1
        if r["gt_priority"]:
            p_tot += 1
            if out["priority_flag"]:
                p_hits += 1

    audit = {
        "train_size": len(train_rows),
        "test_size": len(test_rows),
        "skeleton_overlap_count": overlap,
        "skeleton_overlap_pct": round(100.0 * overlap / len(test_rows), 2) if test_rows else 0.0,
        "unseen_independent_size": len(UNSEEN_CASES),
        "unseen_theme_accuracy": round(t_ok / len(UNSEEN_CASES), 4),
        "unseen_sentiment_accuracy": round(s_ok / len(UNSEEN_CASES), 4),
        "unseen_safety_recall": round(p_hits / p_tot, 4) if p_tot else 1.0,
    }
    out_file = PROJECT_ROOT / "5_layer_core" / "2_nlp_classification" / "nlp_output" / "leakage_audit_report.json"
    out_file.write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(audit, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
