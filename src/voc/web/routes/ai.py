"""Các route AI, mô hình cục bộ và Trợ lý Copilot."""
from http import HTTPStatus
import threading
import time

from ...ai_client import (
    check_colab_health,
    load_ai_config,
    local_model_problem,
    public_ai_config,
    save_ai_config,
)

_RETRAIN_LOCK = threading.Lock()


def handle_ai_providers(handler, query, user):
    try:
        from ...ai.guarded_adapter import list_providers_safe

        handler._send_json(HTTPStatus.OK, {"providers": list_providers_safe(handler.store.config_dir)})
    except ImportError:
        handler._send_json(
            HTTPStatus.OK,
            {
                "providers": [
                    {
                        "id": "deterministic_rules",
                        "name": "Bộ luật xác định Song Nhật",
                        "status": "active",
                        "mode": "local",
                    }
                ]
            },
        )


def handle_ai_evaluation(handler, query, user):
    handler._send_json(HTTPStatus.OK, handler.store.get_theme_evaluation(role=user["role"]))


def handle_ai_local_model_get(handler, query, user):
    problem = local_model_problem(handler.store.config_dir)
    enabled = bool(load_ai_config(handler.store.config_dir).get("local_model_enabled"))
    if problem == "numpy_missing":
        handler._send_json(HTTPStatus.OK, {"trained": False, "enabled": enabled, "problem": problem})
        return
    from ...ai.local_model import model_status
    from ...ai.training_data import reviewed_records_from_store

    status = model_status()
    status["enabled"] = enabled
    status["problem"] = problem
    status["human_review_records_available"] = len(reviewed_records_from_store(handler.store))
    handler._send_json(HTTPStatus.OK, status)


def handle_ai_local_model_toggle(handler, body, user):
    saved_cfg = save_ai_config({"local_model_enabled": bool(body.get("enabled"))}, handler.store.config_dir)
    handler.store.audit(
        user["username"],
        user["role"],
        "ai.local_model_toggle",
        "config",
        "ai_config",
        200,
        {"enabled": saved_cfg["local_model_enabled"]},
    )
    handler._send_json(HTTPStatus.OK, public_ai_config(saved_cfg))


def handle_ai_local_model_retrain(handler, body, user):
    if local_model_problem(handler.store.config_dir) == "numpy_missing":
        handler._send_json(
            HTTPStatus.SERVICE_UNAVAILABLE,
            {"error": "Máy chủ chưa cài thư viện numpy nên không huấn luyện được. Chạy: pip install -r requirements.txt"},
        )
        return
    if not _RETRAIN_LOCK.acquire(blocking=False):
        handler._send_json(HTTPStatus.CONFLICT, {"error": "Mô hình đang được huấn luyện. Vui lòng đợi xong rồi thử lại."})
        return
    try:
        _retrain_local_model(handler, user)
    finally:
        _RETRAIN_LOCK.release()


def _retrain_local_model(handler, user):
    from ...ai.local_model import active_model_dir, model_status
    from ...ai.training_data import reviewed_records_from_store, train_and_evaluate

    reviewed = reviewed_records_from_store(handler.store)
    started = time.perf_counter()
    model, report = train_and_evaluate(extra_train=reviewed, config_dir=handler.store.config_dir)
    evaluation = {
        name: {
            k: res[k]
            for k in ("theme_macro_f1", "theme_min_f1", "aspect_sentiment_e2e_macro_f1", "abstentions", "records")
        }
        for name, res in (report.get("test") or {}).items()
    }
    model.save(active_model_dir(), extra_meta={"evaluation": evaluation, "data": report["data"]})
    seconds = round(time.perf_counter() - started, 1)
    handler.store.audit(
        user["username"],
        user["role"],
        "ai.local_model_retrain",
        "model",
        "local_voc_model",
        200,
        {"human_review_records": len(reviewed), "seconds": seconds, "hybrid": evaluation.get("hybrid", {})},
    )
    handler._send_json(HTTPStatus.OK, {**model_status(), "train_seconds": seconds, "evaluation": evaluation})


def handle_ai_config_get(handler, query, user):
    handler._send_json(HTTPStatus.OK, public_ai_config(load_ai_config(handler.store.config_dir)))


def handle_ai_config_save(handler, body, user):
    saved_cfg = save_ai_config(body, handler.store.config_dir)
    handler.store.audit(
        user["username"],
        user["role"],
        "ai.config_save",
        "config",
        "ai_config",
        200,
        {"enabled": saved_cfg["enabled"]},
    )
    handler._send_json(HTTPStatus.OK, public_ai_config(saved_cfg))


def handle_ai_analyze(handler, body, user):
    text = body.get("text") or ""
    if not isinstance(text, str):
        raise ValueError("Trường text phải là chuỗi ký tự.")
    if len(text) > 8000:
        raise ValueError("Nội dung phân tích thử vượt quá giới hạn 8.000 ký tự.")
    try:
        from ...ai.guarded_adapter import analyze_guarded

        res = analyze_guarded(text, config_dir=handler.store.config_dir)
    except ImportError:
        from .. import app as app_module

        res = app_module.analyze_with_ai_fallback(text, config_dir=handler.store.config_dir, use_ai=False)
    handler._send_json(HTTPStatus.OK, res)


def handle_ai_live(handler, body, user):
    from ...ai.live_breakdown import live_breakdown
    from ..adapters import THEME_LABELS_VI

    text = body.get("text") or ""
    if not isinstance(text, str):
        raise ValueError("Trường text phải là chuỗi ký tự.")
    handler._send_json(HTTPStatus.OK, live_breakdown(text, THEME_LABELS_VI, config_dir=handler.store.config_dir))


def handle_ai_health(handler, body, user):
    try:
        health = check_colab_health(handler.store.config_dir)
        handler._send_json(HTTPStatus.OK, {"ok": True, "remote": health})
    except Exception as exc:
        handler._send_json(HTTPStatus.BAD_GATEWAY, {"ok": False, "error": f"Không kết nối được Colab Pro: {exc}"})


def handle_copilot_ask(handler, body, user):
    try:
        from ...ai.guarded_adapter import answer_copilot_safe

        res = answer_copilot_safe(
            handler.store,
            role=user["role"],
            question=body.get("question") or "",
            history=body.get("history"),
        )
    except ImportError:
        res = {
            "answer": "Trợ lý AI đang ngoại tuyến. Vui lòng xem số liệu xác định từ bảng Tổng quan.",
            "citations": [],
            "deterministic_only": True,
            "model_version": "deterministic_fallback",
        }
    handler.store.audit(user["username"], user["role"], "copilot.ask", "copilot", "query", 200)
    handler._send_json(HTTPStatus.OK, res)
