"""Hybrid Vietnamese VoC Classifier (Rule-based + Supervised TF-IDF Ridge + Contrastive ABSA).

Trained strictly on `splits/train.jsonl`, tuned on `splits/val.jsonl`, and evaluated on
held-out `splits/test.jsonl` to prevent data leakage.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

THEME_LABELS: Dict[str, str] = {
    "product_quality": "Chất lượng & Vận hành thiết bị",
    "technical_support": "Hỗ trợ kỹ thuật & Bảo hành",
    "delivery_leadtime": "Tiến độ giao hàng & Cung ứng",
    "customer_service": "Thái độ & Quy trình CSKH",
    "pricing_quotation": "Báo giá & Thanh toán",
    "safety_incident": "An toàn & Sự cố nghiêm trọng",
}

SAFETY_PRIORITY_RE = re.compile(
    r"quá nhiệt|nóng bất thường|nóng máy|nóng ran|cháy nổ|mùi khét|bốc khói|chập điện|rò rỉ|mất an toàn|nguy hiểm|dừng dây chuyền|dừng khẩn cấp|ngừng hoạt động|quá áp|"
    r"qua nhiet|nong bat thuong|nong may|nong ran|chay no|mui khet|boc khoi|chap dien|ro ri|mat an toan|nguy hiem|dung day chuyen|dung khan cap|dung chuyen|ngung hoat dong|qua ap",
    re.IGNORECASE,
)

CONTRASTIVE_RE = re.compile(r"\b(nhưng|tuy nhiên|tuy vậy|song|mặc dù|nhung|tuy nhien|mac du)\b", re.IGNORECASE)
SARCASM_RE = re.compile(r"(rất nhanh|nhanh ghê|tuyệt vời|quá ổn|rat nhanh|nhanh ghe).{0,80}\b(mà|ma)\b", re.IGNORECASE)


def normalize_nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text or "")


def strip_diacritics(text: str) -> str:
    s = unicodedata.normalize("NFD", text or "").replace("đ", "d").replace("Đ", "D")
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


def _tokenize(text: str) -> List[str]:
    low = normalize_nfc(text).lower()
    words = re.findall(r"[a-z0-9àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ_]+", low)
    nd_words = re.findall(r"[a-z0-9_]+", strip_diacritics(low))
    feats = list(words) + [f"nd:{w}" for w in nd_words]
    # Word bigrams (both accented and diacritic-free for VN-01)
    for i in range(len(words) - 1):
        feats.append(f"{words[i]}_{words[i+1]}")
    for i in range(len(nd_words) - 1):
        feats.append(f"nd:{nd_words[i]}_{nd_words[i+1]}")
    # Char 4-grams on diacritic-free text
    compact = " ".join(nd_words)
    for i in range(max(0, len(compact) - 3)):
        feats.append(f"c:{compact[i:i+4]}")
    return feats


class TfidfRidgeModel:
    """Lightweight pure-NumPy TF-IDF + L2-regularized Ridge multi-class classifier."""

    def __init__(self, alpha: float = 1.5, max_features: int = 6000) -> None:
        self.alpha = alpha
        self.max_features = max_features
        self.vocab: Dict[str, int] = {}
        self.idf: Optional[np.ndarray] = None
        self.classes: List[str] = []
        self.weights: Optional[np.ndarray] = None  # shape (D, C)

    def _vectorize(self, texts: List[str], fit: bool = False) -> np.ndarray:
        tokenized = [_tokenize(t) for t in texts]
        if fit:
            df: Counter[str] = Counter()
            for toks in tokenized:
                df.update(set(toks))
            most_common = [tok for tok, _ in df.most_common(self.max_features)]
            self.vocab = {tok: idx for idx, tok in enumerate(most_common)}
            n_docs = len(texts)
            self.idf = np.array(
                [math.log((1.0 + n_docs) / (1.0 + df[tok])) + 1.0 for tok in most_common],
                dtype=np.float32,
            )

        assert self.idf is not None
        X = np.zeros((len(texts), len(self.vocab)), dtype=np.float32)
        for i, toks in enumerate(tokenized):
            counts = Counter(toks)
            for tok, cnt in counts.items():
                j = self.vocab.get(tok)
                if j is not None:
                    X[i, j] = (1.0 + math.log(cnt)) * self.idf[j]
            norm = np.linalg.norm(X[i])
            if norm > 0:
                X[i] /= norm
        return X

    def fit(self, texts: List[str], labels: List[str]) -> "TfidfRidgeModel":
        X = self._vectorize(texts, fit=True)
        self.classes = sorted(set(labels))
        cls_idx = {c: i for i, c in enumerate(self.classes)}
        Y = np.zeros((len(labels), len(self.classes)), dtype=np.float32)
        for i, lbl in enumerate(labels):
            Y[i, cls_idx[lbl]] = 1.0

        # Dual ridge solution: W = X^T (X X^T + alpha I)^-1 Y (fast when N ~ 500-2000)
        K = X @ X.T + self.alpha * np.eye(len(texts), dtype=np.float32)
        dual = np.linalg.solve(K, Y)
        self.weights = X.T @ dual
        return self

    def predict_proba(self, texts: List[str]) -> List[Dict[str, float]]:
        assert self.weights is not None
        X = self._vectorize(texts, fit=False)
        scores = X @ self.weights
        # Softmax
        exp = np.exp(scores - np.max(scores, axis=1, keepdims=True))
        probs = exp / np.sum(exp, axis=1, keepdims=True)
        out: List[Dict[str, float]] = []
        for row in probs:
            out.append({c: float(row[i]) for i, c in enumerate(self.classes)})
        return out


class HybridVietnameseClassifier:
    """Combines Supervised TF-IDF Ridge + Deterministic Safety Rules + Contrastive ABSA."""

    model_version = "hybrid-tfidf-ridge-vn-v1.0.0"

    def __init__(self, train_jsonl_path: Path, alpha_theme: float = 1.2, alpha_sent: float = 1.5) -> None:
        rows = [json.loads(l) for l in train_jsonl_path.open(encoding="utf-8") if l.strip()]
        texts = [r["text"] for r in rows]
        themes = [r["gt_theme"] for r in rows]
        sents = [r["gt_sentiment"] for r in rows]

        self.theme_model = TfidfRidgeModel(alpha=alpha_theme).fit(texts, themes)
        self.sent_model = TfidfRidgeModel(alpha=alpha_sent).fit(texts, sents)

    def _extract_best_span(self, text: str) -> Tuple[int, int, str]:
        # Prefer sentence/clause containing safety or contrastive cue, else first informative sentence
        sentences = [s.strip() for s in re.split(r"(?<=[.!?\n])\s+", text) if s.strip()]
        if not sentences:
            return 0, min(len(text), 80), text[:80]
        best = sentences[0]
        for s in sentences:
            if SAFETY_PRIORITY_RE.search(s):
                best = s
                break
        idx = text.find(best)
        if idx == -1:
            idx = 0
        return idx, idx + len(best), best[:160]

    def predict_one(self, text: str) -> Dict[str, Any]:
        clean = normalize_nfc(text).strip()
        t_probs = self.theme_model.predict_proba([clean])[0]
        s_probs = self.sent_model.predict_proba([clean])[0]

        # Deterministic safety override (ANL-05)
        safety_match = bool(SAFETY_PRIORITY_RE.search(clean))
        if safety_match:
            t_probs["safety_incident"] = max(t_probs.get("safety_incident", 0.0), 0.92)

        pred_theme = max(t_probs.items(), key=lambda kv: kv[1])[0]
        pred_conf = t_probs[pred_theme]

        # Linguistic adjustments for contrastive & sarcasm cues (VN-01 / ANL-03)
        if SARCASM_RE.search(clean):
            s_probs["negative"] = max(s_probs.get("negative", 0.0), 0.75)
        elif CONTRASTIVE_RE.search(clean) and s_probs.get("mixed", 0.0) > 0.20:
            s_probs["mixed"] = max(s_probs.get("mixed", 0.0), 0.65)

        pred_sent = max(s_probs.items(), key=lambda kv: kv[1])[0]
        s_idx, e_idx, span = self._extract_best_span(clean)

        aspects = [
            {
                "theme_id": pred_theme,
                "theme_label": THEME_LABELS.get(pred_theme, pred_theme),
                "sentiment": pred_sent,
                "evidence_span": span,
                "span_start": s_idx,
                "span_end": e_idx,
                "confidence": round(float(pred_conf), 3),
            }
        ]
        # Secondary theme if strong multi-label signal (> 0.28)
        for tid, prob in sorted(t_probs.items(), key=lambda kv: kv[1], reverse=True):
            if tid != pred_theme and prob >= 0.28:
                aspects.append(
                    {
                        "theme_id": tid,
                        "theme_label": THEME_LABELS.get(tid, tid),
                        "sentiment": pred_sent,
                        "evidence_span": span,
                        "span_start": s_idx,
                        "span_end": e_idx,
                        "confidence": round(float(prob), 3),
                    }
                )
                break

        return {
            "theme_id": pred_theme,
            "sentiment": pred_sent,
            "priority_flag": safety_match,
            "aspects": aspects,
            "needs_review": pred_conf < 0.45,
        }
