"""Các route tổng quan, khám phá phản hồi và đánh giá chủ đề."""
from http import HTTPStatus

from ...store import _can_view_restricted
from .. import adapters


def handle_overview(handler, query, user):
    handler._send_json(HTTPStatus.OK, adapters.build_overview_payload(handler.store, user["role"], query))


def handle_explorer(handler, query, user):
    handler._send_json(HTTPStatus.OK, adapters.build_explorer_payload(handler.store, user["role"], query))


def handle_item_detail(handler, query, user, rec_id):
    try:
        handler._send_json(HTTPStatus.OK, adapters.build_item_payload(handler.store, user["role"], rec_id))
    except KeyError as exc:
        handler._send_json(HTTPStatus.NOT_FOUND, {"error": str(exc.args[0])})


def handle_summary(handler, query, user):
    view_mode = (query.get("mode") or ["shared"])[0]
    handler._send_json(HTTPStatus.OK, handler.store.get_summary(role=user["role"], view_mode=view_mode))


def handle_items(handler, query, user):
    status = (query.get("status") or [None])[0]
    theme = (query.get("theme") or [None])[0]
    review_status = (query.get("review_status") or [None])[0]
    schema_name = (query.get("schema") or [None])[0]
    search = (query.get("search") or [None])[0]
    priority_only = (query.get("priority_only") or ["false"])[0].lower() == "true"
    abstention_only = (query.get("abstention_only") or ["false"])[0].lower() == "true"
    adjudication_status = (query.get("adjudication_status") or [None])[0]
    limit_raw = (query.get("limit") or [None])[0]
    offset_raw = (query.get("offset") or ["0"])[0]
    limit = int(limit_raw) if limit_raw and limit_raw.isdigit() else None
    offset = int(offset_raw) if offset_raw and offset_raw.isdigit() else 0
    items = handler.store.list_items(
        status=status,
        theme=theme,
        priority_only=priority_only,
        review_status=review_status,
        search=search,
        schema_name=schema_name,
        role=user["role"],
        abstention_only=abstention_only,
        adjudication_status=adjudication_status,
        limit=limit,
        offset=offset,
    )
    if not _can_view_restricted(user["role"]):
        redacted_msg = "[SEC 04: Nội dung chi tiết cần quyền Reviewer hoặc Administrator]"
        for item in items:
            item["text"] = redacted_msg
            item["evidence"] = [
                {**ev, "quote": ""} if isinstance(ev, dict) else ev
                for ev in (item.get("evidence") or [])
            ]
    handler._send_json(HTTPStatus.OK, {"items": items, "count": len(items), "role": user["role"]})


def handle_evaluation(handler, query, user):
    handler._send_json(HTTPStatus.OK, handler.store.get_theme_evaluation(role=user["role"]))


def handle_evaluation_at03(handler, query, user):
    from ...evaluation import run_default_at03_suite

    handler._send_json(HTTPStatus.OK, run_default_at03_suite(config_dir=handler.store.config_dir))


def handle_intelligence_summary(handler, query, user):
    try:
        from ...ai.guarded_adapter import build_intelligence_summary_safe

        handler._send_json(HTTPStatus.OK, build_intelligence_summary_safe(handler.store, user["role"]))
    except ImportError:
        handler._send_json(
            HTTPStatus.OK,
            {"overview": adapters.build_overview_payload(handler.store, user["role"]), "ai_available": False},
        )
