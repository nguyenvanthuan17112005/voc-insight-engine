# Nâng cấp bởi: Minh_Trung
"""Optional Google Colab Pro AI client with SEC 03 PII masking and rule-based fallback."""
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
from pathlib import Path
import urllib.error
import urllib.request

from .intake_controls import MAX_PASS_INPUT_TOKENS, estimate_tokens
from .pii import detect_prompt_injection, frame_untrusted_text_for_ai, mask_pii
from .rules import (
    DEFAULT_CONFIG_DIR,
    THEME_KEYWORDS,
    analyze_text,
    load_taxonomy,
    record_backlog_label,
)


def _config_path(config_dir=None):
    base = Path(config_dir) if config_dir else DEFAULT_CONFIG_DIR
    return base / "ai_config.json"


def load_ai_config(config_dir=None):
    path = _config_path(config_dir)
    cfg = {
        "enabled": False,
        "colab_url": os.environ.get("VOC_COLAB_URL", "").strip().rstrip("/"),
        "api_token": os.environ.get("VOC_COLAB_TOKEN", "").strip(),
        "timeout_sec": 15,
    }
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            cfg["enabled"] = bool(data.get("enabled", cfg["enabled"]))
            if data.get("colab_url") is not None:
                cfg["colab_url"] = str(data.get("colab_url") or "").strip().rstrip("/")
            if data.get("api_token"):
                cfg["api_token"] = str(data.get("api_token") or "").strip()
            if data.get("timeout_sec"):
                cfg["timeout_sec"] = max(2, min(30, int(data["timeout_sec"])))
    return cfg


def save_ai_config(payload, config_dir=None):
    if not isinstance(payload, dict):
        raise ValueError("Cấu hình AI phải là JSON object.")
    current = load_ai_config(config_dir)
    colab_url = str(payload.get("colab_url") if "colab_url" in payload else current["colab_url"]).strip().rstrip("/")
    if colab_url and not (colab_url.startswith("http://") or colab_url.startswith("https://")):
        raise ValueError("URL Colab Pro phải bắt đầu bằng http:// hoặc https://")
    token = str(payload.get("api_token") if payload.get("api_token") else current["api_token"]).strip()
    enabled = bool(payload.get("enabled", current["enabled"]))
    timeout_sec = max(2, min(30, int(payload.get("timeout_sec") or current["timeout_sec"])))

    saved = {
        "enabled": enabled,
        "colab_url": colab_url,
        "api_token": token,
        "timeout_sec": timeout_sec,
    }
    path = _config_path(config_dir)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(saved, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return saved


def public_ai_config(cfg):
    token = cfg.get("api_token") or ""
    masked_token = f"{token[:4]}***{token[-2:]}" if len(token) > 6 else ("***" if token else "")
    return {
        "enabled": bool(cfg.get("enabled")),
        "colab_url": cfg.get("colab_url") or "",
        "has_token": bool(token),
        "masked_token": masked_token,
        "timeout_sec": cfg.get("timeout_sec", 15),
    }


def _open_url(req, timeout):
    host = (req.full_url or "").lower()
    if "127.0.0.1" in host or "localhost" in host:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        return opener.open(req, timeout=timeout)
    return urllib.request.urlopen(req, timeout=timeout)


def check_colab_health(config_dir=None):
    cfg = load_ai_config(config_dir)
    if not cfg["colab_url"]:
        raise ValueError("Chưa cấu hình URL Google Colab Pro.")
    headers = {"ngrok-skip-browser-warning": "true"}
    if cfg["api_token"]:
        headers["Authorization"] = f"Bearer {cfg['api_token']}"
    req = urllib.request.Request(f"{cfg['colab_url']}/health", headers=headers, method="GET")
    with _open_url(req, timeout=cfg["timeout_sec"]) as resp:
        return json.loads(resp.read().decode("utf-8"))


def generate_sim_text_bank(config_dir=None, count_per_bucket=3, style_notes=""):
    """Call Colab Pro /generate endpoint to create a synthetic Vietnamese B2B text bank."""
    cfg = load_ai_config(config_dir)
    if not cfg["colab_url"]:
        raise ValueError("Chưa cấu hình URL Google Colab Pro ở trang 06_LEXICON.")
    payload = {
        "count_per_bucket": max(1, min(8, int(count_per_bucket or 3))),
        "style_notes": str(style_notes or "").strip()[:500],
    }
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
    }
    if cfg["api_token"]:
        headers["Authorization"] = f"Bearer {cfg['api_token']}"
    timeout = max(int(cfg.get("timeout_sec") or 15), 120)
    req = urllib.request.Request(f"{cfg['colab_url']}/generate", data=body, headers=headers, method="POST")
    with _open_url(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Colab Pro /generate trả về dữ liệu không hợp lệ.")
    return data


def _call_colab_analyze(masked_text, cfg):
    body = json.dumps({"text": masked_text}, ensure_ascii=False).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
    }
    if cfg["api_token"]:
        headers["Authorization"] = f"Bearer {cfg['api_token']}"
    req = urllib.request.Request(f"{cfg['colab_url']}/analyze", data=body, headers=headers, method="POST")
    with _open_url(req, timeout=cfg["timeout_sec"]) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _call_colab_analyze_batch(masked_texts, cfg):
    body = json.dumps({"texts": masked_texts}, ensure_ascii=False).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
    }
    if cfg["api_token"]:
        headers["Authorization"] = f"Bearer {cfg['api_token']}"
    timeout = max(int(cfg.get("timeout_sec") or 15), 45)
    req = urllib.request.Request(f"{cfg['colab_url']}/analyze_batch", data=body, headers=headers, method="POST")
    with _open_url(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    results = data.get("results") if isinstance(data, dict) else None
    if not isinstance(results, list) or len(results) != len(masked_texts):
        raise ValueError("Colab Pro /analyze_batch trả về số lượng kết quả không khớp.")
    return results


def _apply_ai_result(base, text, masked, ai_res, config_dir):
    # [RFP: ANL 01 / Pilot Taxonomy]
    # - Chặn nhãn mới do mô hình tự sinh vào production; đưa nhãn lạ vào label_review_backlog.
    # - Chủ đề ở chế độ manual_only không được mô hình tự gắn nhãn.
    taxonomy = load_taxonomy(config_dir)
    valid_themes = {t["theme_name"] for t in taxonomy} if taxonomy else set(THEME_KEYWORDS.keys())
    manual_only_themes = {t["theme_name"] for t in taxonomy if t.get("mode") == "manual_only"}

    raw_ai_themes = [str(t).strip() for t in (ai_res.get("themes") or []) if str(t).strip()]
    unknown_ai_themes = [t for t in raw_ai_themes if t not in valid_themes]
    for unk in unknown_ai_themes:
        record_backlog_label(unk, source_text=masked, source="ai_model", config_dir=config_dir)
    if unknown_ai_themes:
        base["unapproved_ai_labels"] = unknown_ai_themes

    ai_themes = [t for t in raw_ai_themes if t in valid_themes and t not in manual_only_themes]
    merged_themes = list(base["themes"])
    for t in ai_themes:
        if t not in merged_themes:
            merged_themes.append(t)
    base["themes"] = merged_themes

    ai_sent = (ai_res.get("sentiment_hint") or "").strip().lower()
    if not base["priority_flags"] and ai_sent in {"negative", "positive", "mixed", "neutral"}:
        base["sentiment_hint"] = ai_sent

    valid_sentiments = {"negative", "positive", "mixed", "neutral"}
    ai_aspects = ai_res.get("aspect_sentiments") if isinstance(ai_res.get("aspect_sentiments"), dict) else {}
    aspect_sentiments = dict(base.get("aspect_sentiments") or {})
    for t in merged_themes:
        if t in ai_aspects and str(ai_aspects[t]).strip().lower() in valid_sentiments:
            aspect_sentiments[t] = str(ai_aspects[t]).strip().lower()
        elif t not in aspect_sentiments:
            aspect_sentiments[t] = base["sentiment_hint"]
    base["aspect_sentiments"] = aspect_sentiments

    # Ground AI-returned quotes strictly against original text
    for q_item in ai_res.get("evidence_quotes") or []:
        if not isinstance(q_item, dict):
            continue
        quote = (q_item.get("quote") or "").strip()
        theme = (q_item.get("theme") or "ai_evidence").strip()
        if not quote:
            continue
        idx = text.lower().find(quote.lower())
        if idx != -1:
            base["evidence"].append({
                "type": "theme",
                "label": f"ai:{theme}",
                "start": idx,
                "end": idx + len(quote),
                "quote": text[idx : idx + len(quote)],
            })

    base["evidence"].sort(key=lambda e: (e["start"], e["end"]))
    base["ai_used"] = True
    return base


def _prepare_base_analysis(text, config_dir=None):
    base = analyze_text(text, config_dir=config_dir)
    inj_detected, inj_patterns = detect_prompt_injection(text)
    base["ai_used"] = False
    base["ai_error"] = ""
    base["ai_held_reason"] = ""
    base["token_estimate"] = estimate_tokens(text)
    base["prompt_injection_detected"] = inj_detected
    base["injection_patterns"] = inj_patterns
    return base


def analyze_with_ai_fallback(text, config_dir=None, use_ai=True):
    """Run deterministic rules first, then enrich with Colab Pro AI if enabled.

    DAT 03: If estimated tokens exceed MAX_PASS_INPUT_TOKENS (4,000), hold model
    analysis while preserving deterministic priority scan and rule baseline.
    """
    base = _prepare_base_analysis(text, config_dir=config_dir)

    if not use_ai or not (text or "").strip():
        return base

    if os.environ.get("VOC_DISABLE_AI", "").strip().lower() in {"1", "true", "yes"}:
        return base

    if base["token_estimate"] > MAX_PASS_INPUT_TOKENS:
        base["ai_held_reason"] = "token_limit_exceeded"
        base["needs_review"] = True
        base["needs_review_reason"] = base.get("needs_review_reason") or "token_limit_exceeded"
        return base

    cfg = load_ai_config(config_dir)
    if not cfg["enabled"] or not cfg["colab_url"]:
        return base

    try:
        masked = mask_pii(text)
        framed = frame_untrusted_text_for_ai(masked) if base["prompt_injection_detected"] else masked
        ai_res = _call_colab_analyze(framed, cfg)
        _apply_ai_result(base, text, masked, ai_res, config_dir)
    except (urllib.error.URLError, http.client.HTTPException, OSError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
        base["ai_error"] = str(exc)

    return base


def analyze_batch_with_ai_fallback(texts, config_dir=None, use_ai=True, batch_size=12, max_workers=4):
    """Fast batch analysis via Colab Pro /analyze_batch with parallel fallback & circuit breaker.

    - Tries POST /analyze_batch first (single HTTP round-trip per chunk).
    - If server returns 404/405 (older notebook), falls back to parallel /analyze calls.
    - If Colab is unreachable/times out, trips circuit breaker and returns rule baseline immediately.
    """
    results = [_prepare_base_analysis(t, config_dir=config_dir) for t in texts]
    if not use_ai or not texts:
        return results
    if os.environ.get("VOC_DISABLE_AI", "").strip().lower() in {"1", "true", "yes"}:
        return results

    cfg = load_ai_config(config_dir)
    if not cfg["enabled"] or not cfg["colab_url"]:
        return results

    eligible = []
    for idx, text in enumerate(texts):
        if not (text or "").strip():
            continue
        base = results[idx]
        if base["token_estimate"] > MAX_PASS_INPUT_TOKENS:
            base["ai_held_reason"] = "token_limit_exceeded"
            base["needs_review"] = True
            base["needs_review_reason"] = base.get("needs_review_reason") or "token_limit_exceeded"
            continue
        masked = mask_pii(text)
        framed = frame_untrusted_text_for_ai(masked) if base["prompt_injection_detected"] else masked
        eligible.append((idx, text, masked, framed))

    if not eligible:
        return results

    use_batch_endpoint = True
    circuit_open_err = ""
    chunk_size = max(1, min(32, int(batch_size or 12)))

    for start in range(0, len(eligible), chunk_size):
        chunk = eligible[start : start + chunk_size]
        if circuit_open_err:
            for idx, _, _, _ in chunk:
                results[idx]["ai_error"] = f"circuit_open: {circuit_open_err}"
            continue

        if use_batch_endpoint:
            try:
                ai_list = _call_colab_analyze_batch([item[3] for item in chunk], cfg)
                for (idx, text, masked, _), ai_res in zip(chunk, ai_list):
                    if isinstance(ai_res, dict):
                        _apply_ai_result(results[idx], text, masked, ai_res, config_dir)
                continue
            except urllib.error.HTTPError as exc:
                if exc.code in (404, 405):
                    use_batch_endpoint = False
                else:
                    circuit_open_err = str(exc)
                    for idx, _, _, _ in chunk:
                        results[idx]["ai_error"] = circuit_open_err
                    continue
            except (urllib.error.URLError, http.client.HTTPException, OSError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
                circuit_open_err = str(exc)
                for idx, _, _, _ in chunk:
                    results[idx]["ai_error"] = circuit_open_err
                continue

        # Parallel fallback for older Colab notebook without /analyze_batch
        def _run_one(item):
            idx, text, masked, framed = item
            try:
                return idx, text, masked, _call_colab_analyze(framed, cfg), ""
            except (urllib.error.URLError, http.client.HTTPException, OSError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
                return idx, text, masked, None, str(exc)

        workers = max(1, min(int(max_workers or 4), len(chunk)))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            for idx, text, masked, ai_res, err in pool.map(_run_one, chunk):
                if err:
                    results[idx]["ai_error"] = err
                    if not circuit_open_err:
                        circuit_open_err = err
                elif isinstance(ai_res, dict):
                    _apply_ai_result(results[idx], text, masked, ai_res, config_dir)

    return results
