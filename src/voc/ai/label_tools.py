"""Công cụ tạo phiếu gán nhãn, kiểm tra phiếu và đo độ chính xác trên nhãn người (Bước 4A)."""
from __future__ import annotations

import csv
from datetime import date
import json
from pathlib import Path
import random
import shutil
import sqlite3
import tempfile

from ..evaluation import _cluster_bootstrap_ci, _compute_at01_metrics
from ..pii import mask_pii
from ..rules import analyze_text, load_taxonomy
from .local_model import LocalVocModel, enrich_with_model, load_cached
from .training_data import (
    DEFAULT_TRAINING_DIR,
    OUT_OF_SCOPE_NOTE,
    SELF_LABELED_FILE,
    SENTIMENTS,
    THEMES,
    _AI_CHECKED_MARK,
    _REVIEWED_MARKS,
    augment_multi_aspect,
    load_jsonl,
    load_self_labeled_csv,
    load_visfd_sentiment,
    score,
    template_key,
)

ROOT_DIR = Path(__file__).resolve().parents[3]
DEFAULT_SEED_DB = ROOT_DIR / "data" / "seed" / "voc_demo.db"
LABEL_SHEET_COLUMNS = [
    "id",
    "tap",
    "cau_phan_hoi",
    "chu_de",
    "cam_xuc",
    "da_duyet",
    "ghi_chu",
    "goi_y_chu_de",
    "goi_y_cam_xuc",
]


def _has_unmasked_pii(text: str) -> bool:
    raw = (text or "").strip()
    if not raw:
        return True
    return mask_pii(raw) != raw


def _suggest_labels(text: str, *, config_dir=None, model=None) -> tuple[str, str]:
    base = analyze_text(text, config_dir=config_dir)
    if model is not None:
        res = enrich_with_model(base, text, model)
    else:
        res = base
    themes = [t for t in (res.get("themes") or []) if t in THEMES]
    asp = res.get("aspect_sentiments") or {}
    fallback_sent = res.get("sentiment_hint") or "neutral"
    if fallback_sent not in SENTIMENTS:
        fallback_sent = "neutral"
    sent_parts = []
    for t in themes:
        s = (asp.get(t) or fallback_sent).strip().lower()
        if s not in SENTIMENTS:
            s = "neutral"
        sent_parts.append(f"{t}={s}")
    return ";".join(themes), ";".join(sent_parts)


def generate_label_sheet(
    out_path: Path | str,
    n: int = 300,
    seed: int = 42,
    self_labeled_path: Path | str | None = None,
    db_path: Path | str | None = None,
    config_dir: Path | str | None = None,
) -> dict:
    """Tạo phiếu gán nhãn UTF-8 BOM cho Excel; để trống toàn bộ chu_de, cam_xuc, da_duyet."""
    target_n = max(1, int(n))
    out_file = Path(out_path)
    out_file.parent.mkdir(parents=True, exist_ok=True)
    sl_path = Path(self_labeled_path) if self_labeled_path else (DEFAULT_TRAINING_DIR / SELF_LABELED_FILE)
    src_db = Path(db_path) if db_path else DEFAULT_SEED_DB

    seen_keys: set[str] = set()
    candidates: list[dict] = []

    # 1. Lấy câu từ self_labeled.csv (chỉ lấy văn bản sạch, không chép nhãn/da_duyet)
    if sl_path.exists():
        with sl_path.open(encoding="utf-8-sig", newline="") as fh:
            for row in csv.DictReader(fh):
                text = (row.get("cau_phan_hoi") or "").strip()
                if not text or _has_unmasked_pii(text):
                    continue
                tkey = template_key(text) or text.lower()
                if tkey in seen_keys:
                    continue
                seen_keys.add(tkey)
                candidates.append({"text": text, "origin": "self_labeled"})

    # 2. Lấy thêm câu ngẫu nhiên (seed cố định) từ bản sao tạm của DB mẫu
    db_pool: list[str] = []
    if src_db.exists() and len(candidates) < target_n:
        with tempfile.TemporaryDirectory() as tmp:
            db_copy = Path(tmp) / "voc_demo_copy.db"
            shutil.copy2(src_db, db_copy)
            conn = sqlite3.connect(str(db_copy))
            try:
                rows = conn.execute(
                    "SELECT text FROM items WHERE status = 'accepted' AND is_deleted = 0 AND is_latest_version = 1 ORDER BY id ASC"
                ).fetchall()
                db_pool = [(r[0] or "").strip() for r in rows if (r[0] or "").strip()]
            finally:
                conn.close()

    rng = random.Random(seed)
    rng.shuffle(db_pool)
    for text in db_pool:
        if len(candidates) >= target_n:
            break
        if _has_unmasked_pii(text):
            continue
        tkey = template_key(text) or text.lower()
        if tkey in seen_keys:
            continue
        seen_keys.add(tkey)
        candidates.append({"text": text, "origin": "voc_demo"})

    selected = candidates[:target_n]
    model = load_cached()

    # 3. Sinh gợi ý từ hệ thống hiện tại (chỉ đọc) và nhóm theo chủ đề chính để chia 60/40 phân tầng
    by_stratum: dict[str, list[dict]] = {}
    for item in selected:
        goi_y_cd, goi_y_cx = _suggest_labels(item["text"], config_dir=config_dir, model=model)
        primary = goi_y_cd.split(";")[0] if goi_y_cd else "none"
        item["goi_y_chu_de"] = goi_y_cd
        item["goi_y_cam_xuc"] = goi_y_cx
        by_stratum.setdefault(primary, []).append(item)

    # Chia ~60% train / ~40% test trong từng tầng, bảo đảm test có mặt ở mọi chủ đề có >= 2 câu
    rows_out: list[dict] = []
    for stratum in sorted(by_stratum.keys()):
        group = list(by_stratum[stratum])
        rng.shuffle(group)
        if len(group) == 1:
            test_cnt = 1 if stratum in THEMES else 0
        else:
            test_cnt = max(1, round(len(group) * 0.4))
            if test_cnt >= len(group):
                test_cnt = len(group) - 1
        for idx, it in enumerate(group):
            split = "test" if idx < test_cnt else "train"
            rows_out.append({**it, "tap": split})

    rng.shuffle(rows_out)
    # Sắp xếp gọn: train trước, test sau, gán mã GN-001..
    rows_out.sort(key=lambda r: (0 if r["tap"] == "train" else 1))

    with out_file.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=LABEL_SHEET_COLUMNS)
        writer.writeheader()
        for idx, r in enumerate(rows_out, start=1):
            writer.writerow({
                "id": f"GN-{idx:03d}",
                "tap": r["tap"],
                "cau_phan_hoi": r["text"],
                "chu_de": "",
                "cam_xuc": "",
                "da_duyet": "",
                "ghi_chu": "",
                "goi_y_chu_de": r["goi_y_chu_de"],
                "goi_y_cam_xuc": r["goi_y_cam_xuc"],
            })

    train_n = sum(1 for r in rows_out if r["tap"] == "train")
    test_n = sum(1 for r in rows_out if r["tap"] == "test")
    test_themes = sorted({t for r in rows_out if r["tap"] == "test" for t in r["goi_y_chu_de"].split(";") if t})
    return {
        "out_path": str(out_file),
        "total": len(rows_out),
        "train": train_n,
        "test": test_n,
        "test_suggested_themes": test_themes,
        "human_reviewed": 0,
    }


def _parse_label_row(row: dict, line_no: int) -> tuple[dict | None, str | None]:
    rid = (row.get("id") or f"dong-{line_no}").strip()
    split = (row.get("tap") or "").strip().lower()
    raw_themes = (row.get("chu_de") or "").strip()
    raw_sents = (row.get("cam_xuc") or "").strip()
    note = (row.get("ghi_chu") or "").strip().lower()
    themes = [t.strip() for t in raw_themes.split(";") if t.strip()]
    sents = {}
    bad_parts = []
    for part in raw_sents.split(";"):
        part_s = part.strip()
        if not part_s:
            continue
        if "=" not in part_s:
            bad_parts.append(part_s)
            continue
        k, v = part_s.split("=", 1)
        sents[k.strip()] = v.strip().lower()

    bad = [t for t in themes if t not in THEMES]
    bad += bad_parts
    bad += [f"{k}={v}" for k, v in sents.items() if k not in themes or v not in SENTIMENTS]
    missing = [t for t in themes if t not in sents]

    if split not in ("train", "test"):
        return None, f"Dòng {line_no} ({rid}): cột tap phải là 'train' hoặc 'test' (hiện là '{split}')."
    if not themes:
        if not raw_sents and OUT_OF_SCOPE_NOTE in note:
            return {
                "record_id": rid,
                "case_key": rid,
                "tap": split,
                "text": (row.get("cau_phan_hoi") or "").strip(),
                "gold_themes": [],
                "gold_aspect_sentiments": {},
                "out_of_scope": True,
            }, None
        return None, f"Dòng {line_no} ({rid}): chưa có chủ đề."
    if bad or missing:
        return None, f"Dòng {line_no} ({rid}): nhãn không hợp lệ {bad} / thiếu cảm xúc cho {missing}."

    return {
        "record_id": rid,
        "case_key": rid,
        "tap": split,
        "text": (row.get("cau_phan_hoi") or "").strip(),
        "gold_themes": themes,
        "gold_aspect_sentiments": sents,
        "out_of_scope": False,
    }, None


def find_leakage(sheet_path: Path | str, training_dir: Path | str | None = None) -> dict:
    """Kiểm tra từng câu tap=test của phiếu có trùng template_key với nguồn huấn luyện nào không."""
    path = Path(sheet_path)
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy tệp: {path}")
    tdir = Path(training_dir) if training_dir else DEFAULT_TRAINING_DIR

    source_keys: dict[str, set[str]] = {
        "train.jsonl": {template_key(r.get("text") or "") for r in load_jsonl(tdir / "train.jsonl") if (r.get("text") or "").strip()},
        "val.jsonl": {template_key(r.get("text") or "") for r in load_jsonl(tdir / "val.jsonl") if (r.get("text") or "").strip()},
        "test.jsonl": {template_key(r.get("text") or "") for r in load_jsonl(tdir / "test.jsonl") if (r.get("text") or "").strip()},
        "self_labeled.csv (train)": set(),
        "self_labeled.csv (test)": set(),
    }
    sl_path = tdir / SELF_LABELED_FILE
    if sl_path.exists():
        with sl_path.open(encoding="utf-8-sig", newline="") as fh:
            for row in csv.DictReader(fh):
                txt = (row.get("cau_phan_hoi") or "").strip()
                if not txt:
                    continue
                tkey = template_key(txt) or txt.lower()
                sp = (row.get("tap") or "train").strip().lower()
                if sp == "test":
                    source_keys["self_labeled.csv (test)"].add(tkey)
                else:
                    source_keys["self_labeled.csv (train)"].add(tkey)

    by_source = {name: 0 for name in source_keys}
    leaked_rows: list[dict] = []
    total_test = 0

    with path.open(encoding="utf-8-sig", newline="") as fh:
        for line_no, row in enumerate(csv.DictReader(fh), start=2):
            txt = (row.get("cau_phan_hoi") or "").strip()
            if not txt:
                continue
            if (row.get("tap") or "").strip().lower() != "test":
                continue
            total_test += 1
            tkey = template_key(txt) or txt.lower()
            matched = [name for name, keys in source_keys.items() if tkey in keys]
            if matched:
                for m in matched:
                    by_source[m] += 1
                leaked_rows.append({"id": (row.get("id") or f"dong-{line_no}").strip(), "sources": matched})

    return {
        "total_test": total_test,
        "leaked_test_count": len(leaked_rows),
        "clean_test_count": total_test - len(leaked_rows),
        "by_source": by_source,
        "leaked_rows": leaked_rows,
    }


def check_label_sheet(csv_path: Path | str, training_dir: Path | str | None = None) -> dict:
    """Kiểm tra lỗi từng dòng trên phiếu gán nhãn và đếm số dòng người đã duyệt."""
    path = Path(csv_path)
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy tệp: {path}")

    errors: list[str] = []
    total_rows = 0
    human_reviewed = 0
    ai_checked = 0
    unreviewed = 0
    out_of_scope_count = 0

    with path.open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for line_no, row in enumerate(reader, start=2):
            text = (row.get("cau_phan_hoi") or "").strip()
            if not text:
                continue
            total_rows += 1
            mark = (row.get("da_duyet") or "").strip().lower()
            has_any_label = bool((row.get("chu_de") or "").strip() or (row.get("cam_xuc") or "").strip())

            if mark == _AI_CHECKED_MARK:
                ai_checked += 1
            elif mark in _REVIEWED_MARKS:
                human_reviewed += 1
            else:
                unreviewed += 1

            # Kiểm tra nhãn nếu dòng đã được gán hoặc đã đánh dấu duyệt
            if mark in _REVIEWED_MARKS or mark == _AI_CHECKED_MARK or has_any_label:
                parsed, err = _parse_label_row(row, line_no)
                if err:
                    errors.append(err)
                elif parsed and parsed.get("out_of_scope"):
                    out_of_scope_count += 1

    leakage = find_leakage(path, training_dir=training_dir)
    return {
        "path": str(path),
        "total_rows": total_rows,
        "human_reviewed": human_reviewed,
        "ai_checked": ai_checked,
        "unreviewed": unreviewed,
        "out_of_scope_count": out_of_scope_count,
        "valid": len(errors) == 0,
        "errors": errors,
        "leakage": {
            "total_test": leakage["total_test"],
            "leaked_test_count": leakage["leaked_test_count"],
            "clean_test_count": leakage["clean_test_count"],
            "by_source": leakage["by_source"],
        },
    }


def _theme_confusion_matrix(records: list[dict], preds: list[dict], theme_names: list[str]) -> dict:
    cols = list(theme_names) + ["none"]
    cm = {g: {p: 0 for p in cols} for g in cols}
    for r, p in zip(records, preds):
        g_themes = [t for t in (r.get("gold_themes") or []) if t in theme_names] or ["none"]
        p_themes = [t for t in (p.get("themes") or []) if t in theme_names] or ["none"]
        for gt in g_themes:
            for pt in p_themes:
                cm[gt][pt] += 1
    return cm


def _compute_ai_human_agreement(human_records: list[dict], self_labeled_path: Path) -> dict:
    if not self_labeled_path.exists() or not human_records:
        return {"overlap_count": 0, "theme_exact_match_pct": None, "aspect_sentiment_match_pct": None}

    ai_by_text: dict[str, dict] = {}
    with self_labeled_path.open(encoding="utf-8-sig", newline="") as fh:
        for line_no, row in enumerate(csv.DictReader(fh), start=2):
            if (row.get("da_duyet") or "").strip().lower() != _AI_CHECKED_MARK:
                continue
            parsed, err = _parse_label_row(row, line_no)
            if parsed and not err:
                ai_by_text[parsed["text"].strip().lower()] = parsed

    overlap = 0
    theme_exact = 0
    asp_total = 0
    asp_match = 0
    for hr in human_records:
        ai_rec = ai_by_text.get(hr["text"].strip().lower())
        if not ai_rec:
            continue
        overlap += 1
        if set(hr["gold_themes"]) == set(ai_rec["gold_themes"]):
            theme_exact += 1
        for t, hs in hr["gold_aspect_sentiments"].items():
            asp_total += 1
            if ai_rec["gold_aspect_sentiments"].get(t) == hs:
                asp_match += 1

    return {
        "overlap_count": overlap,
        "theme_exact_match_pct": round(100.0 * theme_exact / overlap, 1) if overlap else None,
        "aspect_sentiment_match_pct": round(100.0 * asp_match / asp_total, 1) if asp_total else None,
    }


def _train_holdout_model(
    test_template_keys: set[str],
    training_dir: Path | str | None = None,
    epochs: int = 250,
    include_visfd: bool = True,
) -> tuple[LocalVocModel, dict]:
    """Huấn luyện lại mô hình tạm trên dữ liệu đã loại sạch mọi câu trùng tap=test."""
    tdir = Path(training_dir) if training_dir else DEFAULT_TRAINING_DIR
    train_raw = load_jsonl(tdir / "train.jsonl")
    val_raw = load_jsonl(tdir / "val.jsonl")
    self_labeled = load_self_labeled_csv(tdir / SELF_LABELED_FILE, include_unreviewed=False)
    sl_train_raw = list(self_labeled.get("train") or [])

    def _is_clean(rec: dict) -> bool:
        txt = (rec.get("text") or "").strip()
        if not txt:
            return False
        tkey = template_key(txt) or txt.lower()
        return tkey not in test_template_keys

    train_clean = [r for r in train_raw if _is_clean(r)]
    val_clean = [r for r in val_raw if _is_clean(r)]
    sl_train_clean = [r for r in sl_train_raw if _is_clean(r)]

    base_train = train_clean + sl_train_clean * 2
    if len(base_train) < 5:
        raise ValueError(f"Chưa đủ dữ liệu huấn luyện sạch sau khi loại câu test (hiện có {len(base_train)}).")
    augmented = [r for r in augment_multi_aspect(base_train, n=len(base_train) // 2) if _is_clean(r)]
    visfd = [r for r in (load_visfd_sentiment() if include_visfd else []) if _is_clean(r)]
    full_train = base_train + augmented + visfd

    remaining_overlap = sum(
        1 for r in full_train if (template_key(r.get("text") or "") or (r.get("text") or "").strip().lower()) in test_template_keys
    )
    if remaining_overlap != 0:
        raise RuntimeError(f"Phát hiện rò rỉ sau khi lọc: còn {remaining_overlap} bản ghi trùng câu test.")

    model = LocalVocModel().fit(full_train, val_clean or None, epochs=epochs)
    with tempfile.TemporaryDirectory() as tmp:
        tmp_model_dir = Path(tmp) / "holdout_model"
        model.save(tmp_model_dir)
        reloaded = LocalVocModel.load(tmp_model_dir)

    stats = {
        "train_before": len(train_raw) + len(sl_train_raw) * 2,
        "train_after": len(base_train),
        "full_train_after": len(full_train),
        "val_before": len(val_raw),
        "val_after": len(val_clean),
        "removed_count": (len(train_raw) - len(train_clean)) + (len(sl_train_raw) - len(sl_train_clean)),
        "remaining_overlap": remaining_overlap,
    }
    return reloaded, stats


def _sentiment_confusion_and_accuracy(records: list[dict], preds: list[dict]) -> tuple[dict, dict]:
    """Ma trận nhầm lẫn cảm xúc 4x5 và tỷ lệ đúng cảm xúc trên các chủ đề tìm đúng."""
    cols = ["positive", "negative", "mixed", "neutral", "missing_theme"]
    cm = {s: {c: 0 for c in cols} for s in SENTIMENTS}
    matched_total = 0
    matched_correct = 0
    for r, p in zip(records, preds):
        gold_asp = r.get("gold_aspect_sentiments") or {}
        pred_themes = set(p.get("themes") or [])
        pred_asp = p.get("aspect_sentiments") or {}
        for theme_name, gs in gold_asp.items():
            if gs not in SENTIMENTS:
                continue
            if theme_name not in pred_themes:
                cm[gs]["missing_theme"] += 1
                continue
            ps = (pred_asp.get(theme_name) or "neutral").strip().lower()
            if ps not in SENTIMENTS:
                ps = "neutral"
            cm[gs][ps] += 1
            matched_total += 1
            if ps == gs:
                matched_correct += 1
    pct = round(100.0 * matched_correct / matched_total, 1) if matched_total else 0.0
    return cm, {"correct": matched_correct, "total": matched_total, "pct": pct}


def _render_eval_markdown(summary: dict) -> str:
    mode_label = "holdout-retrain (mô hình tạm đã loại sạch câu test)" if summary.get("holdout_retrain") else "production-model (mô hình đang lưu)"
    split_name = summary.get("split", "test")
    lines = [
        f"# Kết quả đánh giá trên nhãn người duyệt ({date.today().isoformat()})",
        "",
        f"- **Phiếu đánh giá:** `{summary['csv_path']}`",
        f"- **Tập đo (`split`):** `{split_name}`",
        f"- **Chế độ đo:** `{mode_label}`",
        f"- **Số câu `tap={split_name}` tính F1:** **{summary['evaluated_test_count']}** "
        f"(ngoài 6 chủ đề: {summary.get('out_of_scope_count', 0)}, bỏ qua `ai`: {summary['ignored_ai_count']}, "
        f"tập còn lại đã duyệt: {summary['ignored_train_count']}, chưa duyệt: {summary['ignored_unreviewed_count']})",
    ]
    leak = summary.get("leakage") or {}
    lines.append(
        f"- **Kiểm tra rò rỉ tập test:** {leak.get('leaked_test_count', 0)}/{leak.get('total_test', 0)} câu trùng nguồn huấn luyện."
    )
    rs = summary.get("retrain_stats")
    if rs:
        lines.append(
            f"- **Dữ liệu huấn luyện mô hình tạm:** trước lọc `{rs['train_before']}` → sau khi loại câu test `{rs['train_after']}` "
            f"(đầy đủ sau augment: `{rs['full_train_after']}`, val `{rs['val_before']}` → `{rs['val_after']}`, "
            f"số câu test còn trùng sau khi loại: **`{rs['remaining_overlap']}`**)."
        )
    if summary.get("excluded_by_note_count", 0) > 0 or summary.get("exclude_note"):
        lines.append(
            f"- **Lọc theo ghi chú (`{summary.get('exclude_note') or ''}`):** đã bỏ **{summary.get('excluded_by_note_count', 0)}** dòng."
        )
    if summary.get("production_warning"):
        lines.append(f"- **Cảnh báo mô hình:** {summary['production_warning']}")
    if summary.get("warning"):
        lines.append(f"- **Cảnh báo:** {summary['warning']}")
    lines.append("- **Lưu ý:** `rules_only` dùng bộ từ khóa viết tay, có thể đã được chỉnh dựa trên chính các câu này → con số `rules_only` chỉ mang tính tham khảo.")
    lines.append("")

    if summary["evaluated_test_count"] == 0:
        lines.extend([
            "Chưa có câu `tap=test` nào được người duyệt để đo độ chính xác.",
            "",
            "## Khuyến nghị",
            "- Tiếp tục gán nhãn và điền `da_duyet = x` trên phiếu gán nhãn, sau đó chạy lại `eval-human`.",
        ])
        return "\n".join(lines) + "\n"

    lines.append("## 1. Số lượng câu theo chủ đề (tập test người duyệt)")
    for t, cnt in summary["theme_support"].items():
        lines.append(f"- `{t}`: {cnt}")
    lines.append("")

    lines.extend([
        "## 2. So sánh 3 cấu hình",
        "",
        "| Cấu hình | F1 macro chủ đề | 95% CI (bootstrap) | F1 chủ đề thấp nhất | F1 cảm xúc khía cạnh |",
        "|---|---:|---:|---:|---:|",
    ])
    for mode_name in ("rules_only", "model_only", "hybrid"):
        m = summary["modes"][mode_name]
        ci = m["ci_95"]
        lines.append(
            f"| `{mode_name}` | {m['theme_macro_f1']:.4f} | [{ci['low']:.4f}, {ci['high']:.4f}] "
            f"| {m['theme_min_f1']:.4f} | {m['aspect_sentiment_e2e_macro_f1']:.4f} |"
        )
    lines.append("")

    for mode_name in ("rules_only", "model_only", "hybrid"):
        m = summary["modes"][mode_name]
        acc = m.get("matched_theme_sentiment_accuracy") or {}
        lines.extend([
            f"### Chi tiết cảm xúc `{mode_name}`",
            f"- Tỷ lệ đúng cảm xúc trên chủ đề tìm đúng: **{acc.get('correct', 0)}/{acc.get('total', 0)} ({acc.get('pct', 0.0)}%)**",
            f"- Câu ngoài 6 chủ đề bị gắn nhầm chủ đề: **{m.get('out_of_scope_false_positives', 0)}/{summary.get('out_of_scope_count', 0)}**",
            "",
            "| Cảm xúc | Support | F1 |",
            "|---|---:|---:|",
        ])
        for s_name in SENTIMENTS:
            s_row = (m.get("per_sentiment") or {}).get(s_name) or {}
            lines.append(f"| `{s_name}` | {s_row.get('support', 0)} | {s_row.get('f1', 0.0):.4f} |")
        lines.append("")
        cm_s = m.get("sentiment_confusion") or {}
        s_cols = ["positive", "negative", "mixed", "neutral", "missing_theme"]
        lines.append("| Nhãn đúng \\ Dự đoán | " + " | ".join(s_cols) + " |")
        lines.append("|---|" + "|".join(["---:"] * len(s_cols)) + "|")
        for g in SENTIMENTS:
            row_map = cm_s.get(g) or {}
            lines.append(f"| `{g}` | " + " | ".join(str(row_map.get(c, 0)) for c in s_cols) + " |")
        lines.append("")

    best_mode = summary["best_mode"]
    lines.append(f"## 3. F1 từng chủ đề của cấu hình tốt nhất (`{best_mode}`)")
    lines.append("")
    lines.append("| Chủ đề | Support | Precision | Recall | F1 |")
    lines.append("|---|---:|---:|---:|---:|")
    for t, row in summary["modes"][best_mode]["per_theme"].items():
        lines.append(f"| `{t}` | {row['support']} | {row['precision']:.4f} | {row['recall']:.4f} | {row['f1']:.4f} |")
    lines.append("")

    lines.append(f"## 4. Bảng nhầm lẫn chủ đề (`{best_mode}`)")
    cm = summary["modes"][best_mode]["confusion_matrix"]
    cols = list(cm.keys())
    lines.append("| Nhãn người \\ Dự đoán | " + " | ".join(cols) + " |")
    lines.append("|---|" + "|".join(["---:"] * len(cols)) + "|")
    for g in cols:
        lines.append(f"| `{g}` | " + " | ".join(str(cm[g][c]) for c in cols) + " |")
    lines.append("")

    ag = summary["ai_vs_human_agreement"]
    lines.extend([
        "## 5. Độ đồng ý giữa nhãn `ai` cũ (`self_labeled.csv`) và nhãn người",
        f"- Số câu trùng: **{ag['overlap_count']}**",
        f"- Khớp chính xác tập chủ đề: **{ag['theme_exact_match_pct']}%**" if ag["theme_exact_match_pct"] is not None else "- Khớp chính xác tập chủ đề: N/A",
        f"- Khớp cảm xúc theo khía cạnh: **{ag['aspect_sentiment_match_pct']}%**" if ag["aspect_sentiment_match_pct"] is not None else "- Khớp cảm xúc theo khía cạnh: N/A",
        "",
        f"## 6. Tối đa 10 câu sai điển hình (`{best_mode}`)",
    ])
    if not summary["typical_errors"]:
        lines.append("- Không có câu sai nào trên tập đã đo.")
    else:
        for err in summary["typical_errors"]:
            lines.append(
                f"- **{err['id']}**: \"{err['text']}\" | Người: `{','.join(err['gold_themes'])}` "
                f"vs Máy: `{','.join(err['pred_themes']) or 'none'}`"
            )
    lines.extend([
        "",
        "## 7. Khuyến nghị (không tự thay đổi cấu hình đang chạy)",
        f"- {summary['recommendation']}",
    ])
    return "\n".join(lines) + "\n"


def evaluate_human_labels(
    csv_path: Path | str,
    *,
    config_dir: Path | str | None = None,
    out_path: Path | str | None = None,
    self_labeled_path: Path | str | None = None,
    n_bootstrap: int = 200,
    holdout_retrain: bool = True,
    training_dir: Path | str | None = None,
    retrain_epochs: int = 250,
    include_visfd: bool = True,
    exclude_note: str = "câu do nhân viên viết",
    split: str = "test",
) -> dict:
    """Đo và so sánh rules_only, model_only, hybrid trên dòng tap=<split> do người duyệt."""
    target_split = (split or "test").strip().lower()
    if target_split not in ("train", "test"):
        raise ValueError(f"split phải là 'train' hoặc 'test' (nhận '{split}').")

    path = Path(csv_path)
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy tệp: {path}")

    tdir = Path(training_dir) if training_dir else DEFAULT_TRAINING_DIR
    sl_path = Path(self_labeled_path) if self_labeled_path else (tdir / SELF_LABELED_FILE)
    out_file = Path(out_path) if out_path else (ROOT_DIR / "docs" / "evidence" / "BUOC_4A" / f"KET_QUA_{date.today().isoformat()}.md")
    out_file.parent.mkdir(parents=True, exist_ok=True)

    eval_records: list[dict] = []
    out_of_scope_records: list[dict] = []
    all_split_template_keys: set[str] = set()
    ignored_ai = 0
    ignored_other_split = 0
    ignored_unreviewed = 0
    excluded_by_note_count = 0
    errors: list[str] = []
    exclude_needle = (exclude_note or "").strip().lower()

    with path.open(encoding="utf-8-sig", newline="") as fh:
        for line_no, row in enumerate(csv.DictReader(fh), start=2):
            text = (row.get("cau_phan_hoi") or "").strip()
            if not text:
                continue
            row_tap = (row.get("tap") or "").strip().lower()
            if row_tap == target_split:
                all_split_template_keys.add(template_key(text) or text.lower())
            note = (row.get("ghi_chu") or "").strip().lower()
            if exclude_needle and exclude_needle in note:
                excluded_by_note_count += 1
                continue
            mark = (row.get("da_duyet") or "").strip().lower()
            if mark == _AI_CHECKED_MARK:
                ignored_ai += 1
                continue
            if mark not in _REVIEWED_MARKS:
                ignored_unreviewed += 1
                continue
            parsed, err = _parse_label_row(row, line_no)
            if err:
                errors.append(err)
                continue
            if parsed["tap"] != target_split:
                ignored_other_split += 1
                continue
            if parsed.get("out_of_scope"):
                out_of_scope_records.append(parsed)
            else:
                eval_records.append(parsed)

    if errors:
        raise ValueError("Phiếu gán nhãn có lỗi:\n" + "\n".join(errors))

    leakage = find_leakage(path, training_dir=tdir)
    insufficient = len(eval_records) < 50
    warning = (
        f"chưa đủ dữ liệu để kết luận (cần >= 50 câu {target_split} do người duyệt, hiện có {len(eval_records)} câu)."
        if insufficient
        else ""
    )

    retrain_stats = None
    production_warning = ""
    if holdout_retrain:
        if eval_records:
            model, retrain_stats = _train_holdout_model(
                all_split_template_keys,
                training_dir=tdir,
                epochs=retrain_epochs,
                include_visfd=include_visfd,
            )
        else:
            model = None
    else:
        model = load_cached()
        leaked_cnt = leakage.get("leaked_test_count", 0)
        if leaked_cnt > 0:
            production_warning = f"mô hình đã thấy {leaked_cnt} câu test, kết quả bị thổi phồng."

    def predict_rules(text: str) -> dict:
        return analyze_text(text, config_dir=config_dir)

    def predict_model(text: str) -> dict:
        if model is None:
            return {"themes": [], "aspect_sentiments": {}}
        p = model.predict(text)
        return {"themes": p["themes"], "aspect_sentiments": {t: a["sentiment"] for t, a in p["aspects"].items()}}

    def predict_hybrid(text: str) -> dict:
        base = analyze_text(text, config_dir=config_dir)
        if model is None:
            return base
        return enrich_with_model(base, text, model)

    modes_out: dict[str, dict] = {}
    preds_by_mode: dict[str, list[dict]] = {}
    for mode_name, fn in (("rules_only", predict_rules), ("model_only", predict_model), ("hybrid", predict_hybrid)):
        preds = [fn(r["text"]) for r in eval_records]
        preds_by_mode[mode_name] = preds
        sc = score(eval_records, fn) if eval_records else {
            "records": 0,
            "abstentions": 0,
            "theme_macro_f1": 0.0,
            "theme_min_f1": 0.0,
            "aspect_sentiment_e2e_macro_f1": 0.0,
            "per_theme": {},
            "per_sentiment": {},
        }
        ci = _cluster_bootstrap_ci(list(zip(eval_records, preds)), THEMES, n_bootstrap=n_bootstrap) if eval_records else {"low": 0.0, "high": 0.0, "clusters": 0, "n_bootstrap": n_bootstrap}
        sc["ci_95"] = ci
        sc["confusion_matrix"] = _theme_confusion_matrix(eval_records, preds, THEMES)
        sent_cm, sent_acc = _sentiment_confusion_and_accuracy(eval_records, preds)
        sc["sentiment_confusion"] = sent_cm
        sc["matched_theme_sentiment_accuracy"] = sent_acc
        oos_fp = sum(1 for r in out_of_scope_records if (fn(r["text"]).get("themes") or []))
        sc["out_of_scope_false_positives"] = oos_fp
        modes_out[mode_name] = sc

    best_mode = max(("hybrid", "rules_only", "model_only"), key=lambda m: modes_out[m]["theme_macro_f1"])
    typical_errors = []
    for r, p in zip(eval_records, preds_by_mode[best_mode]):
        if set(r["gold_themes"]) != set(p.get("themes") or []):
            typical_errors.append({
                "id": r["record_id"],
                "text": r["text"],
                "gold_themes": r["gold_themes"],
                "pred_themes": p.get("themes") or [],
            })
        if len(typical_errors) >= 10:
            break

    theme_support = {t: sum(1 for r in eval_records if t in r["gold_themes"]) for t in THEMES}
    agreement = _compute_ai_human_agreement(eval_records, sl_path)

    if insufficient:
        recommendation = f"Chưa đủ 50 câu {target_split} do người duyệt; giữ nguyên cấu hình hiện tại và tiếp tục gán nhãn."
    else:
        recommendation = f"Cấu hình `{best_mode}` đạt F1 macro cao nhất ({modes_out[best_mode]['theme_macro_f1']:.4f}); cân nhắc dùng cấu hình này sau khi rà thêm 10 câu sai điển hình."

    summary = {
        "csv_path": str(path),
        "report_path": str(out_file),
        "split": target_split,
        "holdout_retrain": holdout_retrain,
        "retrain_stats": retrain_stats,
        "leakage": {
            "total_test": leakage["total_test"],
            "leaked_test_count": leakage["leaked_test_count"],
            "clean_test_count": leakage["clean_test_count"],
        },
        "production_warning": production_warning,
        "evaluated_test_count": len(eval_records),
        "out_of_scope_count": len(out_of_scope_records),
        "excluded_by_note_count": excluded_by_note_count,
        "exclude_note": exclude_note,
        "ignored_ai_count": ignored_ai,
        "ignored_train_count": ignored_other_split,
        "ignored_unreviewed_count": ignored_unreviewed,
        "insufficient_data": insufficient,
        "warning": warning,
        "model_loaded": model is not None,
        "theme_support": theme_support,
        "modes": modes_out,
        "best_mode": best_mode,
        "ai_vs_human_agreement": agreement,
        "typical_errors": typical_errors,
        "recommendation": recommendation,
    }
    out_file.write_text(_render_eval_markdown(summary), encoding="utf-8")
    return summary
