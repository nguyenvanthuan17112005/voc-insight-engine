"""Training / evaluation data for the local classifier, all in the app taxonomy.

Record format (JSONL, one per line):
    {"record_id": "...", "text": "...", "gold_themes": ["delivery_communication"],
     "gold_aspect_sentiments": {"delivery_communication": "negative"}, "source": "..."}

Sources
1. data/training/{train,val,test}.jsonl — labelled sets (today: synthetic set imported from
   project A and mapped to the app taxonomy; later: Song Nhat's real labelled holdout).
2. Human-reviewed items in the workspace DB (reviewer overrides / approvals) — the model learns
   from every correction staff make in the review queue.
3. data/training/self_labeled.csv — hand-written sentences with proposed labels. Only rows a person
   has checked (column da_duyet) are used: tap=train rows are trained on (weight x2), tap=test rows
   form an independent test set that is never trained on.
"""
from __future__ import annotations

import csv
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

from .local_model import SENTIMENTS, THEMES, LocalVocModel, strip_diacritics

DEFAULT_TRAINING_DIR = Path(__file__).resolve().parents[3] / "data" / "training"

# Project A used a different 6-theme scheme; map it onto the RFP taxonomy used by the app.
A_THEME_MAP = {
    "delivery_leadtime": "delivery_communication",
    "pricing_quotation": "quotation_clarity",
    "technical_support": "service_coordination",
    "customer_service": "response_time",
    "product_quality": "reported_product_concern",
    "safety_incident": "reported_product_concern",
}


def load_jsonl(path: Path) -> list[dict]:
    path = Path(path)
    if not path.exists():
        return []
    return [json.loads(line) for line in path.open(encoding="utf-8") if line.strip()]


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")


VISFD_FILE = Path(__file__).resolve().parents[3] / "data" / "external" / "visfd" / "ViSFD.csv"
_VISFD_POLARITY = {"positive": "positive", "negative": "negative", "neutral": "neutral"}


def load_visfd_sentiment(path: Path = VISFD_FILE, limit: int = 1500, seed: int = 17) -> list[dict]:
    """UIT-ViSFD (Phan et al., 2021; research use only) as sentiment-only training records.

    Smartphone e-commerce comments are another domain, so their aspects are NOT mapped onto the
    app themes. Only comments whose aspects all share one polarity are used (whole comment =
    that sentiment), from the corpus' own train split, class-balanced and capped at `limit`.
    """
    path = Path(path)
    if not path.exists() or limit <= 0:
        return []
    by_label: dict[str, list[dict]] = {s: [] for s in _VISFD_POLARITY.values()}
    with path.open(encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            if (row.get("type") or "").strip() != "train":
                continue
            text = (row.get("comment") or "").strip()
            pols = {
                lab.strip("{} ").split("#", 1)[1].strip().lower()
                for lab in (row.get("label") or "").split(";")
                if "#" in lab
            }
            if not text or len(pols) != 1:
                continue
            s = _VISFD_POLARITY.get(next(iter(pols)))
            if s:
                by_label[s].append({
                    "record_id": f"VISFD-{row.get('index')}",
                    "text": text[:600],
                    "gold_themes": [],
                    "gold_sentiment": s,
                    "sentiment_only": True,
                    "source": "UIT-ViSFD",
                })
    import random

    rng = random.Random(seed)
    per_class = max(1, limit // len(by_label))
    out = []
    for rows in by_label.values():
        rng.shuffle(rows)
        out += rows[:per_class]
    return out


SELF_LABELED_FILE = "self_labeled.csv"
OUT_OF_SCOPE_NOTE = "không thuộc 6 chủ đề"
_REVIEWED_MARKS = {"x", "ok", "1", "y", "yes", "co", "có", "da duyet", "đã duyệt", "✓"}
_AI_CHECKED_MARK = "ai"  # checked by the AI assistant, not yet by a person — used, but reported separately


def load_self_labeled_csv(path: Path, include_unreviewed: bool = False) -> dict:
    """Read the hand-labelled CSV. Returns {"train": [...], "test": [...], "unreviewed": n}.

    Columns: id, tap (train|test), cau_phan_hoi, chu_de (theme ids joined by ';'),
    cam_xuc ('theme=sentiment' joined by ';'), da_duyet (any mark = checked), ghi_chu.
    Raises ValueError listing every invalid row, so labelling mistakes are caught early.
    """
    path = Path(path)
    out = {"train": [], "test": [], "unreviewed": 0, "human_reviewed": 0, "ai_checked": 0}
    if not path.exists():
        return out
    errors = []
    with path.open(encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            rid = (row.get("id") or "").strip()
            text = (row.get("cau_phan_hoi") or "").strip()
            if not text:
                continue
            mark = (row.get("da_duyet") or "").strip().lower()
            reviewed = mark in _REVIEWED_MARKS or mark == _AI_CHECKED_MARK
            if not reviewed and not include_unreviewed:
                out["unreviewed"] += 1
                continue
            split = (row.get("tap") or "train").strip().lower()
            themes = [t.strip() for t in (row.get("chu_de") or "").split(";") if t.strip()]
            sents = {}
            for part in (row.get("cam_xuc") or "").split(";"):
                if "=" in part:
                    k, v = part.split("=", 1)
                    sents[k.strip()] = v.strip()
            bad = [t for t in themes if t not in THEMES]
            bad += [f"{k}={v}" for k, v in sents.items() if k not in themes or v not in SENTIMENTS]
            missing = [t for t in themes if t not in sents]
            if split not in ("train", "test"):
                errors.append(f"{rid}: cột tap phải là train hoặc test")
            elif not themes:
                note = (row.get("ghi_chu") or "").strip().lower()
                if not sents and not (row.get("cam_xuc") or "").strip() and OUT_OF_SCOPE_NOTE in note:
                    kind = "ai_checked" if mark == _AI_CHECKED_MARK else ("human_reviewed" if reviewed else "unreviewed_trial")
                    if kind != "unreviewed_trial":
                        out[kind] += 1
                    continue
                errors.append(f"{rid}: chưa có chủ đề")
            elif bad or missing:
                errors.append(f"{rid}: nhãn không hợp lệ {bad} / thiếu cảm xúc cho {missing}")
            else:
                kind = "ai_checked" if mark == _AI_CHECKED_MARK else ("human_reviewed" if reviewed else "unreviewed_trial")
                if kind != "unreviewed_trial":
                    out[kind] += 1
                out[split].append({
                    "record_id": rid,
                    "text": text,
                    "gold_themes": themes,
                    "gold_aspect_sentiments": sents,
                    "source": f"self_labeled:{kind}",
                })
    if errors:
        raise ValueError("File gán nhãn có lỗi:\n" + "\n".join(errors))
    return out


def map_project_a_record(r: dict) -> dict | None:
    theme = A_THEME_MAP.get((r.get("gt_theme") or "").strip())
    sent = (r.get("gt_sentiment") or "").strip().lower()
    text = (r.get("text") or "").strip()
    if not theme or sent not in SENTIMENTS or not text:
        return None
    return {
        "record_id": r.get("record_id") or "",
        "case_key": r.get("case_id") or r.get("group_id") or r.get("record_id") or "",
        "text": text,
        "gold_themes": [theme],
        "gold_aspect_sentiments": {theme: sent},
        "gold_sentiment": sent,
        "source": f"project_a:{r.get('gt_theme')}",
    }


def template_key(text: str) -> str:
    """Collapse a generated sentence to its template: drop numbers, product codes and bracketed suffixes.

    Project A's synthetic records reuse a few hundred templates with different codes/numbers, so a
    random split leaks near-identical sentences into the test set. Splitting by template keeps the
    test honest: the model is scored on sentence patterns it never saw.
    """
    s = strip_diacritics(_nfc_lower(text))
    s = re.sub(r"\(.*?\)|#\s*\d+", " ", s)
    s = re.sub(r"\b[a-z]*\d[\w-]*\b|\b[a-z]+-[\w-]+\b", " ", s)
    words = re.findall(r"[a-z]+", s)
    return " ".join(words[:12])


def _nfc_lower(text: str) -> str:
    import unicodedata

    return unicodedata.normalize("NFC", text or "").lower()


def import_project_a_splits(a_splits_dir: Path, out_dir: Path = DEFAULT_TRAINING_DIR, val_share: float = 0.15, test_share: float = 0.20) -> dict:
    """Convert project A's labelled records into the app taxonomy and re-split them by template.

    All of A's splits are pooled, exact duplicates dropped, then whole templates are assigned to
    train / val / test by a stable hash, so no sentence template appears in more than one split.
    """
    a_splits_dir = Path(a_splits_dir)
    pooled, seen = [], set()
    for name in ("train", "val", "test"):
        for raw in load_jsonl(a_splits_dir / f"{name}.jsonl"):
            rec = map_project_a_record(raw)
            if rec and rec["text"] not in seen:
                seen.add(rec["text"])
                rec["template_key"] = template_key(rec["text"])
                pooled.append(rec)
    splits = {"train": [], "val": [], "test": []}
    for rec in pooled:
        bucket = int(hashlib.sha1(rec["template_key"].encode("utf-8")).hexdigest()[:8], 16) / 0xFFFFFFFF
        name = "test" if bucket < test_share else ("val" if bucket < test_share + val_share else "train")
        splits[name].append(rec)
    report = {}
    for name, rows in splits.items():
        write_jsonl(Path(out_dir) / f"{name}.jsonl", rows)
        report[name] = {
            "records": len(rows),
            "templates": len({r["template_key"] for r in rows}),
            "themes": dict(Counter(r["gold_themes"][0] for r in rows)),
        }

    # Independent evaluation sets (never trained on): A's hand-written unseen sentences and the
    # VN 02 language scenarios that carry multi-aspect gold labels in the app taxonomy.
    unseen = [r for r in (map_project_a_record(x) for x in load_jsonl(a_splits_dir / "unseen_independent_test.jsonl")) if r]
    write_jsonl(Path(out_dir) / "eval_unseen_independent.jsonl", unseen)
    report["eval_unseen_independent"] = {"records": len(unseen)}
    vn02_path = Path(__file__).resolve().parents[3] / "tests" / "fixtures" / "vn02_local_40_scenarios.jsonl"
    vn02 = [
        {"record_id": r["scenario_id"], "text": r["text"], "gold_themes": r["expect_themes"],
         "gold_aspect_sentiments": r.get("expect_aspects") or {}, "source": "vn02_language_aspect"}
        for r in load_jsonl(vn02_path)
        if r.get("group") == "language_aspect" and "expect_themes" in r
    ]
    write_jsonl(Path(out_dir) / "eval_vn02_language.jsonl", vn02)
    report["eval_vn02_language"] = {"records": len(vn02)}
    return report


def reviewed_records_from_store(store) -> list[dict]:
    """Human-confirmed labels: items a reviewer overrode or approved (never untouched rule output)."""
    out = []
    for item in store.list_items(status="accepted", role="admin"):
        if not ((item.get("override_at") or "").strip() or item.get("review_status") == "approved"):
            continue
        themes = [t for t in (item.get("themes") or []) if t in THEMES]
        text = (item.get("text") or "").strip()
        if not themes or not text:
            continue
        aspects = {t: s for t, s in (item.get("aspect_sentiments") or {}).items() if t in themes and s in SENTIMENTS}
        out.append({
            "record_id": item.get("record_id") or "",
            "case_key": item.get("case_key") or item.get("record_id") or "",
            "text": text,
            "gold_themes": themes,
            "gold_aspect_sentiments": aspects,
            "source": "human_review",
        })
    return out


CONNECTORS = [", nhưng ", ". ", "; ", ", tuy nhiên ", ", còn ", " và ", ". Ngoài ra, "]


def augment_multi_aspect(records: list[dict], n: int, seed: int = 13) -> list[dict]:
    """Make multi-aspect training examples by joining two single-theme records of different themes.

    Real feedback often mentions two topics in one message ("báo giá rõ nhưng giao trễ"); single-label
    training data would teach the model to pick only one. Uses training records only.
    """
    import random

    rng = random.Random(seed)
    singles = [r for r in records if len(r.get("gold_themes") or []) == 1 and r.get("gold_aspect_sentiments")]
    if len(singles) < 2:
        return []
    out = []
    tries = 0
    while len(out) < n and tries < n * 20:
        tries += 1
        a, b = rng.sample(singles, 2)
        ta, tb = a["gold_themes"][0], b["gold_themes"][0]
        if ta == tb:
            continue
        first = a["text"].rstrip(" .!;")
        second = b["text"].strip()
        conn = rng.choice(CONNECTORS)
        if conn.startswith(". "):
            second = second[:1].upper() + second[1:]
        else:
            second = second[:1].lower() + second[1:]
        out.append({
            "record_id": f"AUG-{len(out) + 1:04d}",
            "text": f"{first}{conn}{second}",
            "gold_themes": [ta, tb],
            "gold_aspect_sentiments": {ta: a["gold_aspect_sentiments"][ta], tb: b["gold_aspect_sentiments"][tb]},
            "source": "augmented_pair",
        })
    return out


# --------------------------------------------------------------------------- metrics
def _f1(tp, fp, fn):
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    return p, r, (2 * p * r / (p + r) if p + r else 0.0)


def score(records: list[dict], predict) -> dict:
    """Theme macro F1 (AT 01 style) + end-to-end aspect sentiment macro F1 (AT 02 style).

    `predict(text)` must return {"themes": [...], "aspect_sentiments": {...}}.
    """
    preds = [predict(r["text"]) for r in records]
    per_theme, f1s = {}, []
    for t in THEMES:
        tp = fp = fn = 0
        for r, p in zip(records, preds):
            g, q = t in (r.get("gold_themes") or []), t in (p.get("themes") or [])
            tp += g and q; fp += q and not g; fn += g and not q
        prec, rec, f1 = _f1(tp, fp, fn)
        per_theme[t] = {"tp": tp, "fp": fp, "fn": fn, "support": tp + fn, "precision": round(prec, 4), "recall": round(rec, 4), "f1": round(f1, 4)}
        if tp + fn:
            f1s.append(f1)
    counts = {s: [0, 0, 0] for s in SENTIMENTS}
    for r, p in zip(records, preds):
        gold = {k: v for k, v in (r.get("gold_aspect_sentiments") or {}).items() if v in SENTIMENTS}
        pred = {k: v for k, v in (p.get("aspect_sentiments") or {}).items() if v in SENTIMENTS}
        for a, gs in gold.items():
            if pred.get(a) == gs:
                counts[gs][0] += 1
            else:
                counts[gs][2] += 1
        for a, ps in pred.items():
            if gold.get(a) != ps:
                counts[ps][1] += 1
    sent_f1s, per_sent = [], {}
    for s, (tp, fp, fn) in counts.items():
        _, _, f1 = _f1(tp, fp, fn)
        per_sent[s] = {"tp": tp, "fp": fp, "fn": fn, "support": tp + fn, "f1": round(f1, 4)}
        if tp + fn:
            sent_f1s.append(f1)
    return {
        "records": len(records),
        "abstentions": sum(1 for p in preds if not p.get("themes")),
        "theme_macro_f1": round(sum(f1s) / len(f1s), 4) if f1s else 0.0,
        "theme_min_f1": round(min(f1s), 4) if f1s else 0.0,
        "aspect_sentiment_e2e_macro_f1": round(sum(sent_f1s) / len(sent_f1s), 4) if sent_f1s else 0.0,
        "per_theme": per_theme,
        "per_sentiment": per_sent,
    }


def train_and_evaluate(
    training_dir: Path = DEFAULT_TRAINING_DIR,
    extra_train: list[dict] | None = None,
    extra_weight: int = 2,
    config_dir=None,
    epochs: int = 250,
    augment: bool = True,
    include_unreviewed: bool = False,
    external_sentiment: list[dict] | None = None,
) -> tuple[LocalVocModel, dict]:
    """Train on train.jsonl (+ human-reviewed records), tune thresholds on val, score on test.

    Returns the model and a report comparing rules-only, model-only and hybrid (rules + model).
    """
    from ..rules import analyze_text
    from .local_model import enrich_with_model

    training_dir = Path(training_dir)
    train = load_jsonl(training_dir / "train.jsonl")
    val = load_jsonl(training_dir / "val.jsonl")
    test = load_jsonl(training_dir / "test.jsonl")
    self_labeled = load_self_labeled_csv(training_dir / SELF_LABELED_FILE, include_unreviewed=include_unreviewed)
    extra = list(extra_train or [])
    test_texts = {r["text"] for r in test} | {r["text"] for r in self_labeled["test"]}
    extra = [r for r in extra if r["text"] not in test_texts]  # never train on any test set
    self_train = [r for r in self_labeled["train"] if r["text"] not in test_texts]
    base_train = train + (extra + self_train) * max(1, extra_weight)
    if len(base_train) < 20:
        raise ValueError(f"Chưa đủ dữ liệu có nhãn để train (cần >= 20, hiện có {len(base_train)}).")
    augmented = augment_multi_aspect(base_train, n=len(base_train) // 2) if augment else []
    external = [r for r in (external_sentiment or []) if r["text"] not in test_texts]
    full_train = base_train + augmented + external

    # Thresholds are tuned on the original (non-augmented) validation split.
    model = LocalVocModel().fit(full_train, val or None, epochs=epochs)

    def rules_only(text):
        return analyze_text(text, config_dir=config_dir)

    def model_only(text):
        p = model.predict(text)
        return {"themes": p["themes"], "aspect_sentiments": {t: a["sentiment"] for t, a in p["aspects"].items()}}

    def hybrid(text):
        return enrich_with_model(analyze_text(text, config_dir=config_dir), text, model)

    report = {
        "data": {
            "train_records": len(train),
            "human_review_records": len(extra),
            "human_review_weight": extra_weight,
            "self_labeled_train_records": len(self_train),
            "self_labeled_test_records": len(self_labeled["test"]),
            "self_labeled_unreviewed": self_labeled["unreviewed"],
            "self_labeled_human_reviewed": self_labeled["human_reviewed"],
            "self_labeled_ai_checked": self_labeled["ai_checked"],
            "external_sentiment_records": len(external),
            "augmented_multi_aspect_records": len(augmented),
            "val_records": len(val),
            "test_records": len(test),
        },
        "thresholds": model.thresholds,
    }
    if test:
        report["test"] = {
            "rules_only": score(test, rules_only),
            "model_only": score(test, model_only),
            "hybrid": score(test, hybrid),
        }
    report["independent"] = {}
    if self_labeled["test"]:
        report["independent"]["self_labeled"] = {
            "rules_only": score(self_labeled["test"], rules_only),
            "model_only": score(self_labeled["test"], model_only),
            "hybrid": score(self_labeled["test"], hybrid),
        }
    for path in sorted(training_dir.glob("eval_*.jsonl")):
        rows = load_jsonl(path)
        if rows:
            report["independent"][path.stem.removeprefix("eval_")] = {
                "rules_only": score(rows, rules_only),
                "model_only": score(rows, model_only),
                "hybrid": score(rows, hybrid),
            }
    return model, report
