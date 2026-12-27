"""Local Vietnamese VoC classifier — pure NumPy, no external API, no GPU.

What it does
- Multi-label theme classification over the app taxonomy (configs/taxonomy_v0.1.csv),
  one-vs-rest logistic regression on TF-IDF features.
- Aspect sentiment: a 4-class softmax model (positive / negative / mixed / neutral)
  applied to the clause that best explains each predicted theme.

Features are built for Vietnamese customer text: accented and diacritic-free words
(VN 01 — "giao hang tre" == "giao hàng trễ"), word bigrams, negation scope marks
("không nhanh" -> neg:nhanh) and character 4-grams that absorb typos and product codes.

Safety priority flags stay 100 % rule-based (ANL 05): the model never sets or clears them.
Training data, model files and metrics stay on this machine.
"""
from __future__ import annotations

import json
import math
import os
import re
import threading
import uuid
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from ..fileio import write_text_atomic

MODEL_FORMAT = "voc-local-logreg-v1"
DEFAULT_MODEL_DIR = Path(__file__).resolve().parents[3] / "models" / "local_voc_model"


def active_model_dir() -> Path:
    """Model location; VOC_LOCAL_MODEL_DIR overrides the default (used by tests and deployments)."""
    env = os.environ.get("VOC_LOCAL_MODEL_DIR", "").strip()
    return Path(env) if env else DEFAULT_MODEL_DIR

THEMES = [
    "response_time",
    "quotation_clarity",
    "delivery_communication",
    "product_documentation",
    "service_coordination",
    "reported_product_concern",
]
SENTIMENTS = ["positive", "negative", "mixed", "neutral"]

NEGATION_CUES = {"khong", "chua", "chang", "cha", "ko", "k", "hok", "khg", "kg", "thieu"}
CLAUSE_SPLIT_RE = re.compile(
    r"[.;!?\n]+|,|\b(?:nhưng|tuy nhiên|tuy vậy|song|mặc dù|nhung|tuy nhien|mac du)\b",
    re.IGNORECASE,
)
WORD_RE = re.compile(r"[^\W_]+", re.UNICODE)


# --------------------------------------------------------------------------- features
def _nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text or "")


def strip_diacritics(text: str) -> str:
    s = unicodedata.normalize("NFD", text or "").replace("đ", "d").replace("Đ", "D")
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


def featurize(text: str) -> list[str]:
    low = _nfc(text).lower()
    words = WORD_RE.findall(low)
    plain = [strip_diacritics(w) for w in words]
    feats: list[str] = []
    feats += [f"w:{w}" for w in words]
    feats += [f"p:{w}" for w in plain]
    feats += [f"b:{plain[i]}_{plain[i + 1]}" for i in range(len(plain) - 1)]
    # Negation scope: the two words after a negation cue get a neg: feature.
    for i, w in enumerate(plain):
        if w in NEGATION_CUES:
            for j in (i + 1, i + 2):
                if j < len(plain):
                    feats.append(f"n:{plain[j]}")
    compact = " ".join(plain)
    feats += [f"c:{compact[i:i + 4]}" for i in range(max(0, len(compact) - 3))]
    return feats


class TfidfVectorizer:
    def __init__(self, max_features: int = 20000, min_df: int = 1):
        self.max_features = max_features
        self.min_df = min_df
        self.vocab: dict[str, int] = {}
        self.idf = np.zeros(0, dtype=np.float32)

    def fit(self, texts: list[str]) -> "TfidfVectorizer":
        df: Counter[str] = Counter()
        for t in texts:
            df.update(set(featurize(t)))
        kept = [(tok, n) for tok, n in df.items() if n >= self.min_df]
        kept.sort(key=lambda kv: (-kv[1], kv[0]))
        kept = kept[: self.max_features]
        self.vocab = {tok: i for i, (tok, _) in enumerate(kept)}
        n_docs = max(1, len(texts))
        self.idf = np.array([math.log((1 + n_docs) / (1 + n)) + 1.0 for _, n in kept], dtype=np.float32)
        return self

    def transform(self, texts: list[str]) -> np.ndarray:
        X = np.zeros((len(texts), len(self.vocab)), dtype=np.float32)
        for i, t in enumerate(texts):
            for tok, cnt in Counter(featurize(t)).items():
                j = self.vocab.get(tok)
                if j is not None:
                    X[i, j] = (1.0 + math.log(cnt)) * self.idf[j]
            norm = float(np.linalg.norm(X[i]))
            if norm > 0:
                X[i] /= norm
        return X


# --------------------------------------------------------------------------- training
def _adam_train(X, Y, *, multilabel: bool, l2: float, epochs: int, lr: float, class_weight=None, seed: int = 7):
    rng = np.random.default_rng(seed)
    n, d = X.shape
    k = Y.shape[1]
    W = (rng.standard_normal((d, k)) * 0.01).astype(np.float32)
    b = np.zeros(k, dtype=np.float32)
    mW = np.zeros_like(W); vW = np.zeros_like(W)
    mb = np.zeros_like(b); vb = np.zeros_like(b)
    b1, b2, eps = 0.9, 0.999, 1e-8
    weights = np.ones_like(Y) if class_weight is None else class_weight
    for t in range(1, epochs + 1):
        Z = X @ W + b
        if multilabel:
            P = 1.0 / (1.0 + np.exp(-np.clip(Z, -30, 30)))
        else:
            Z = Z - Z.max(axis=1, keepdims=True)
            E = np.exp(Z)
            P = E / E.sum(axis=1, keepdims=True)
        G = (P - Y) * weights / n
        gW = X.T @ G + l2 * W
        gb = G.sum(axis=0)
        mW = b1 * mW + (1 - b1) * gW; vW = b2 * vW + (1 - b2) * gW * gW
        mb = b1 * mb + (1 - b1) * gb; vb = b2 * vb + (1 - b2) * gb * gb
        W -= lr * (mW / (1 - b1 ** t)) / (np.sqrt(vW / (1 - b2 ** t)) + eps)
        b -= lr * (mb / (1 - b1 ** t)) / (np.sqrt(vb / (1 - b2 ** t)) + eps)
    return W.astype(np.float32), b.astype(np.float32)


def _sigmoid(z):
    return 1.0 / (1.0 + np.exp(-np.clip(z, -30, 30)))


def _softmax(z):
    z = z - z.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)


def _best_threshold(probs: np.ndarray, gold: np.ndarray) -> float:
    best_t, best_f1 = 0.5, -1.0
    for t in np.arange(0.35, 0.81, 0.05):
        pred = probs >= t
        tp = float(np.sum(pred & gold)); fp = float(np.sum(pred & ~gold)); fn = float(np.sum(~pred & gold))
        f1 = (2 * tp) / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else 0.0
        if f1 > best_f1 + 1e-9:
            best_t, best_f1 = float(round(t, 2)), f1
    return best_t


def split_clauses(text: str) -> list[tuple[int, int]]:
    """Return (start, end) offsets of non-empty clauses in the original text."""
    spans, pos = [], 0
    for m in CLAUSE_SPLIT_RE.finditer(text):
        spans.append((pos, m.start()))
        pos = m.end()
    spans.append((pos, len(text)))
    out = []
    for s, e in spans:
        while s < e and text[s].isspace():
            s += 1
        while e > s and text[e - 1].isspace():
            e -= 1
        if e - s >= 3:
            out.append((s, e))
    return out or [(0, len(text))]


class LocalVocModel:
    def __init__(self):
        self.vectorizer = TfidfVectorizer()
        self.theme_W = self.theme_b = None
        self.sent_W = self.sent_b = None
        self.thresholds = {t: 0.5 for t in THEMES}
        self.meta: dict = {}

    # ----- training
    def fit(self, train: list[dict], val: list[dict] | None = None, *, epochs: int = 250) -> "LocalVocModel":
        # Records flagged sentiment_only (external corpora in another domain) teach the sentiment
        # model only; the theme model and its thresholds use in-domain records exclusively.
        all_train = train
        train = [r for r in all_train if not r.get("sentiment_only")]
        self.vectorizer = TfidfVectorizer().fit([r["text"] for r in all_train])
        texts = [r["text"] for r in train]
        X = self.vectorizer.transform(texts)

        Yt = np.array([[1.0 if t in (r.get("gold_themes") or []) else 0.0 for t in THEMES] for r in train], dtype=np.float32)
        pos = Yt.sum(axis=0)
        # Up-weight positives of rare themes so they are not drowned out.
        pos_w = np.where(pos > 0, np.clip((len(train) - pos) / np.maximum(pos, 1), 1.0, 8.0), 1.0).astype(np.float32)
        cw = np.where(Yt > 0, pos_w, 1.0).astype(np.float32)
        self.theme_W, self.theme_b = _adam_train(X, Yt, multilabel=True, l2=1e-4, epochs=epochs, lr=0.05, class_weight=cw)

        sent_rows = self._sentiment_rows(all_train)
        Xs = self.vectorizer.transform([t for t, _ in sent_rows]) if sent_rows else X[:0]
        Ys = np.array([[1.0 if s == c else 0.0 for c in SENTIMENTS] for _, s in sent_rows], dtype=np.float32)
        counts = Ys.sum(axis=0)
        sw = np.where(counts > 0, len(sent_rows) / (len(SENTIMENTS) * np.maximum(counts, 1)), 1.0).astype(np.float32)
        self.sent_W, self.sent_b = _adam_train(Xs, Ys, multilabel=False, l2=1e-4, epochs=epochs, lr=0.05, class_weight=np.tile(sw, (len(sent_rows), 1)))

        if val:
            P = self._theme_probs_matrix([r["text"] for r in val])
            G = np.array([[t in (r.get("gold_themes") or []) for t in THEMES] for r in val], dtype=bool)
            for k, t in enumerate(THEMES):
                if G[:, k].any():
                    self.thresholds[t] = _best_threshold(P[:, k], G[:, k])
        self.meta = {
            "format": MODEL_FORMAT,
            "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "train_records": len(train),
            "sentiment_only_records": len(all_train) - len(train),
            "val_records": len(val or []),
            "theme_support": {t: int(pos[k]) for k, t in enumerate(THEMES)},
            "sentiment_support": {s: int(counts[k]) for k, s in enumerate(SENTIMENTS)},
            "vocab_size": len(self.vectorizer.vocab),
        }
        return self

    def _sentiment_rows(self, train: list[dict]) -> list[tuple[str, str]]:
        """Sentiment training pairs at the same granularity used at prediction time (the clause).

        A record whose aspects all share one sentiment is used whole. A record whose aspects differ
        (e.g. "quote is clear but delivery is late") is NOT labelled "mixed" as a whole: each clause
        is aligned to the gold theme the (already trained) theme model finds most likely in it and
        takes that theme's sentiment. Records that cannot be split are skipped instead of mislabelled.
        """
        rows = []
        for r in train:
            text = _nfc(r.get("text") or "")
            aspects = {t: s for t, s in (r.get("gold_aspect_sentiments") or {}).items() if t in THEMES and s in SENTIMENTS}
            if r.get("gold_sentiment") or len(set(aspects.values())) <= 1:
                s = _record_sentiment(r)
                if s in SENTIMENTS:
                    rows.append((text, s))
                continue
            clauses = split_clauses(text)
            if len(clauses) < 2:
                continue
            clause_texts = [text[a:b] for a, b in clauses]
            probs = self._theme_probs_matrix(clause_texts)
            gold = list(aspects)
            for ci, ct in enumerate(clause_texts):
                best = max(gold, key=lambda t: probs[ci, THEMES.index(t)])
                if probs[ci, THEMES.index(best)] >= 0.3:
                    rows.append((ct, aspects[best]))
        return rows

    # ----- inference
    def _theme_probs_matrix(self, texts):
        return _sigmoid(self.vectorizer.transform(texts) @ self.theme_W + self.theme_b)

    def _sent_probs_matrix(self, texts):
        return _softmax(self.vectorizer.transform(texts) @ self.sent_W + self.sent_b)

    def predict(self, text: str) -> dict:
        text = _nfc(text or "")
        clauses = split_clauses(text)
        clause_texts = [text[s:e] for s, e in clauses]
        doc_tp = self._theme_probs_matrix([text])[0]
        clause_tp = self._theme_probs_matrix(clause_texts)
        clause_sp = self._sent_probs_matrix(clause_texts)
        doc_sp = self._sent_probs_matrix([text])[0]

        theme_probs = {t: float(doc_tp[k]) for k, t in enumerate(THEMES)}
        themes = [t for t in THEMES if theme_probs[t] >= self.thresholds.get(t, 0.5)]
        aspects = {}
        for t in themes:
            k = THEMES.index(t)
            ci = int(np.argmax(clause_tp[:, k]))
            sp = clause_sp[ci] if len(clauses) > 1 else doc_sp
            si = int(np.argmax(sp))
            s, e = clauses[ci]
            aspects[t] = {
                "sentiment": SENTIMENTS[si],
                "sentiment_confidence": float(sp[si]),
                "theme_confidence": theme_probs[t],
                "start": s,
                "end": e,
                "quote": text[s:e],
            }
        di = int(np.argmax(doc_sp))
        return {
            "themes": themes,
            "theme_probs": theme_probs,
            "aspects": aspects,
            "sentiment": SENTIMENTS[di],
            "sentiment_confidence": float(doc_sp[di]),
        }

    # ----- persistence
    def save(self, model_dir: Path | str = DEFAULT_MODEL_DIR, extra_meta: dict | None = None) -> Path:
        model_dir = Path(model_dir)
        model_dir.mkdir(parents=True, exist_ok=True)
        # New files get new names and meta.json, written last, points at them: a reader, or a crash
        # half way, always finds three files that belong together.
        build = uuid.uuid4().hex[:12]
        files = {"weights": f"weights-{build}.npz", "vocab": f"vocab-{build}.json"}
        np.savez_compressed(
            model_dir / files["weights"],
            idf=self.vectorizer.idf, theme_W=self.theme_W, theme_b=self.theme_b,
            sent_W=self.sent_W, sent_b=self.sent_b,
        )
        vocab = [None] * len(self.vectorizer.vocab)
        for tok, i in self.vectorizer.vocab.items():
            vocab[i] = tok
        meta = {**self.meta, **(extra_meta or {}), "files": files, "themes": THEMES, "sentiments": SENTIMENTS, "thresholds": self.thresholds}
        write_text_atomic(model_dir / files["vocab"], json.dumps(vocab, ensure_ascii=False))
        write_text_atomic(model_dir / "meta.json", json.dumps(meta, ensure_ascii=False, indent=2))
        for old in [*model_dir.glob("weights*.npz"), *model_dir.glob("vocab*.json")]:
            if old.name not in files.values():
                try:
                    old.unlink()
                except OSError:  # still open in another process; the next save removes it
                    pass
        return model_dir

    @classmethod
    def load(cls, model_dir: Path | str = DEFAULT_MODEL_DIR) -> "LocalVocModel":
        model_dir = Path(model_dir)
        meta = json.loads((model_dir / "meta.json").read_text(encoding="utf-8"))
        if meta.get("format") != MODEL_FORMAT:
            raise ValueError(f"Định dạng mô hình không hỗ trợ: {meta.get('format')}")
        files = meta.get("files") or {}
        vocab = json.loads((model_dir / files.get("vocab", "vocab.json")).read_text(encoding="utf-8"))
        with np.load(model_dir / files.get("weights", "weights.npz")) as npz:
            w = {name: npz[name] for name in npz.files}
        m = cls()
        m.vectorizer.vocab = {tok: i for i, tok in enumerate(vocab)}
        m.vectorizer.idf = w["idf"]
        m.theme_W, m.theme_b = w["theme_W"], w["theme_b"]
        m.sent_W, m.sent_b = w["sent_W"], w["sent_b"]
        m.thresholds = {t: float(v) for t, v in (meta.get("thresholds") or {}).items()}
        m.meta = meta
        return m


def _record_sentiment(r: dict) -> str:
    s = (r.get("gold_sentiment") or "").strip().lower()
    if s:
        return s
    vals = [str(v).strip().lower() for v in (r.get("gold_aspect_sentiments") or {}).values()]
    vals = [v for v in vals if v in SENTIMENTS]
    if not vals:
        return ""
    uniq = set(vals)
    if len(uniq) == 1:
        return vals[0]
    if {"positive", "negative"} <= uniq or "mixed" in uniq:
        return "mixed"
    return Counter(vals).most_common(1)[0][0]


# --------------------------------------------------------------------------- runtime cache
_CACHE: dict = {"dir": None, "mtime": None, "model": None, "error": ""}
_LOCK = threading.Lock()


def load_cached(model_dir: Path | str | None = None):
    """Load the model once; reload automatically when meta.json changes (after a retrain)."""
    model_dir = Path(model_dir) if model_dir else active_model_dir()
    meta_path = model_dir / "meta.json"
    with _LOCK:
        if not meta_path.exists():
            _CACHE.update(dir=str(model_dir), mtime=None, model=None, error="model_not_trained")
            return None
        mtime = meta_path.stat().st_mtime
        if _CACHE["model"] is not None and _CACHE["dir"] == str(model_dir) and _CACHE["mtime"] == mtime:
            return _CACHE["model"]
        try:
            try:
                model = LocalVocModel.load(model_dir)
            except FileNotFoundError:  # replaced by a retrain between reading meta.json and the other files
                mtime = meta_path.stat().st_mtime
                model = LocalVocModel.load(model_dir)
            _CACHE.update(dir=str(model_dir), mtime=mtime, model=model, error="")
            return model
        except Exception as exc:  # corrupt or partial files: fall back to rules
            _CACHE.update(dir=str(model_dir), mtime=mtime, model=None, error=str(exc))
            return None


def model_status(model_dir: Path | str | None = None) -> dict:
    model_dir = Path(model_dir) if model_dir else active_model_dir()
    meta_path = model_dir / "meta.json"
    if not meta_path.exists():
        return {"trained": False, "model_dir": str(model_dir)}
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    return {"trained": True, "model_dir": str(model_dir), **{k: v for k, v in meta.items() if k != "themes"}}


# --------------------------------------------------------------------------- hybrid merge
MODEL_ADD_MIN_PROB = 0.60       # model may add a theme the rules missed only when fairly sure
MODEL_SENTIMENT_MIN_CONF = 0.65  # model sentiment overrides the rule heuristic only when fairly sure (Bước 4E K5)

_REQUEST_RE = re.compile(r"^\W*(?:nhờ|cho\s+(?:em\s+|mình\s+|tôi\s+)?(?:hỏi|xin)|xin|đề\s+nghị|vui\s+lòng)\b", re.IGNORECASE)


# "đảm bảo hoạt động ổn định" is an aim, not praise.
_AIM_RE = re.compile(r"\b(?:đảm\s+bảo|bảo\s+đảm|nhằm)\b", re.IGNORECASE)


def _clause_sentiment(text: str, theme: str, aspect: dict, other_spans: list[tuple[int, int]]) -> str:
    """Sentiment stated by praise/complaint words next to a theme the rules could not judge ("" if none).

    Reads the theme's clause, then the following clauses of the sentence up to one about another theme.
    """
    from ..rules import NEGATIVE_HINTS, POSITIVE_HINTS, _score_sentiment_window, sentence_clauses

    start, end = aspect["start"], aspect["end"]
    for s, e in other_spans:
        # The clause also names another subject ("tài liệu"), so its words cannot be credited to this one.
        # A span that is part of the praise or complaint itself ("quá lâu") names no subject.
        if start <= s < end:
            whole, without = text[start:end], text[start:s] + " " + text[min(e, end):end]
            if _score_sentiment_window(whole, NEGATIVE_HINTS, POSITIVE_HINTS) == _score_sentiment_window(
                without, NEGATIVE_HINTS, POSITIVE_HINTS
            ):
                return ""
    sentence_end = re.search(r"[.!?\n]", text[end:])
    limit = end + sentence_end.start() if sentence_end else len(text)
    limit = min([limit] + [s for s, _ in other_spans if s >= end])
    parts = [text[start:end]]
    pos = end
    breaks = [m.end() + end for m in CLAUSE_SPLIT_RE.finditer(text[end:limit])] + [limit]
    for brk in breaks:
        # A clause cut short by another theme belongs to that theme.
        if brk == limit and limit < len(text) and any(s == limit for s, _ in other_spans):
            break
        parts.append(text[pos:brk])
        pos = brk
    neg = posi = 0
    for part in parts:
        n, p = _score_sentiment_window(_AIM_RE.split(part)[0], NEGATIVE_HINTS, POSITIVE_HINTS)
        neg, posi = neg + n, posi + p
    for clause in (c for sentence in sentence_clauses(text) for c in sentence):
        if clause["asking"] and clause["start"] < end and clause["end"] > start:
            return "neutral"
        if clause["inferred"] and clause["start"] < limit and clause["end"] > start:
            if not any(clause["start"] <= s < clause["end"] for s, _ in other_spans):
                neg, posi = neg + clause["neg"], posi + clause["pos"]
    if neg or posi:
        return "mixed" if neg and posi else "negative" if neg else "positive"
    return "neutral" if _REQUEST_RE.search(text[start:end]) else ""


REVIEW_MANY_THEMES = 3


def _doubt_reason(pred: dict, themes: list, aspect_sent: dict, basis: dict) -> str:
    """Why a confident-looking result still deserves a human look ("" if nothing stands out).

    Chosen on the training part of the label sheet: these three signs caught 35 of the 47 wrong
    results that used to skip the review queue, for 49 extra items out of 175.
    """
    if len(themes) >= REVIEW_MANY_THEMES:
        return "many_themes"
    for t in themes:
        a = pred["aspects"].get(t)
        if a and a["sentiment"] != aspect_sent.get(t) and a["sentiment_confidence"] >= MODEL_SENTIMENT_MIN_CONF:
            return "model_disagrees"
    for t in themes:
        a = pred["aspects"].get(t)
        if basis.get(t) != "rule" and (not a or a["sentiment_confidence"] < MODEL_SENTIMENT_MIN_CONF):
            return "weak_sentiment"
    return ""


def enrich_with_model(base: dict, text: str, model: "LocalVocModel") -> dict:
    """Merge model output into the rule baseline.

    - Rules keep their themes and every priority flag (deterministic, auditable).
    - The model adds a theme the rules missed when prob >= max(threshold, MODEL_ADD_MIN_PROB),
      with the best-matching clause as grounded evidence (exact substring of the source).
    - Per-aspect sentiment: a rule label grounded in sentiment cues (basis "rule") is kept; the model
      fills in only where the rules had no cue, when its clause confidence is high.
    - Before the model's guess, praise or complaint words in the theme's own clause decide.
    - Themes in base["model_blocked_themes"] are never added (invoicing remarks are out of scope).
    - A statement of no complaint ("không có gì phàn nàn") never receives a model theme (ANL 03).
    """
    pred = model.predict(text)
    themes = list(base.get("themes") or [])
    evidence = list(base.get("evidence") or [])
    aspect_sent = dict(base.get("aspect_sentiments") or {})
    basis = base.get("aspect_sentiment_basis") or {}
    added = []
    rules_abstained = not themes
    blocked = base.get("model_blocked_themes") or []
    for t in ([] if base.get("no_complaint_statement") else pred["themes"]):
        if t in themes or t in blocked:
            continue
        # When the rules found nothing, the model's tuned threshold is enough (the item is then
        # sent to review if the model is not sure); otherwise it must clear the higher bar.
        min_prob = model.thresholds.get(t, 0.5) if rules_abstained else max(model.thresholds.get(t, 0.5), MODEL_ADD_MIN_PROB)
        if pred["theme_probs"][t] >= min_prob:
            themes.append(t)
            added.append(t)
            a = pred["aspects"][t]
            evidence.append({"type": "theme", "label": f"model:{t}", "start": a["start"], "end": a["end"], "quote": a["quote"]})

    has_priority = bool(base.get("priority_flags"))
    theme_spans = [(e["label"].removeprefix("model:"), e["start"], e["end"]) for e in evidence if e.get("type") == "theme"]
    for t in themes:
        a = pred["aspects"].get(t)
        if t == "reported_product_concern" and has_priority:
            aspect_sent[t] = "negative"
            continue
        if basis.get(t) in ("rule", "contrast") and t in aspect_sent:
            continue
        stated = _clause_sentiment(text, t, a, [(s, e) for name, s, e in theme_spans if name != t]) if a else ""
        if stated:
            aspect_sent[t] = stated
            continue
        if a and a["sentiment_confidence"] >= MODEL_SENTIMENT_MIN_CONF:
            cand_sent = a["sentiment"]
            if cand_sent == "mixed":
                from ..rules import NEGATIVE_HINTS, POSITIVE_HINTS, _score_sentiment_window

                wn, wp = _score_sentiment_window(a.get("quote") or "", NEGATIVE_HINTS, POSITIVE_HINTS)
                if not (wn > 0 and wp > 0):
                    if t not in aspect_sent:
                        aspect_sent[t] = base.get("sentiment_hint") or "neutral"
                    continue
            aspect_sent[t] = cand_sent
        elif t not in aspect_sent:
            aspect_sent[t] = (a or {}).get("sentiment") or base.get("sentiment_hint") or "neutral"

    out = dict(base)
    out["themes"] = themes
    out["aspect_sentiments"] = aspect_sent
    out["evidence"] = sorted(evidence, key=lambda e: (e["start"], e["end"]))
    if (not has_priority and base.get("sentiment_basis") != "rule"
            and pred["sentiment_confidence"] >= MODEL_SENTIMENT_MIN_CONF):
        out["sentiment_hint"] = pred["sentiment"]
    if themes and base.get("needs_review_reason") == "no_supported_theme":
        out["needs_review"] = False
        out["needs_review_reason"] = ""
    if added and max(pred["theme_probs"][t] for t in added) < 0.75:
        out["needs_review"] = True
        out["needs_review_reason"] = out.get("needs_review_reason") or "model_low_confidence"
    if not out.get("needs_review") and not has_priority:
        doubt = _doubt_reason(pred, themes, aspect_sent, basis)
        if doubt:
            out["needs_review"] = True
            out["needs_review_reason"] = doubt
    out["local_model_used"] = True
    out["local_model_added_themes"] = added
    out["local_model_version"] = model.meta.get("trained_at", "")
    return out
