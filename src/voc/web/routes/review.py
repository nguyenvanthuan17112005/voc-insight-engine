"""Các route kiểm duyệt nhãn và gom nhóm bản ghi trùng lặp."""
from http import HTTPStatus

from .params import read_id


def handle_review_queue(handler, query, user):
    from .. import adapters

    handler._send_json(HTTPStatus.OK, adapters.build_review_queue_payload(handler.store, user["role"], query))


def handle_review_decision(handler, body, user):
    actor = user["username"]
    role = user["role"]
    item_id = body.get("item_id") or body.get("id")
    if not item_id:
        raise ValueError("Thiếu item_id để kiểm duyệt.")
    item_id = read_id(item_id)
    decision = (body.get("decision") or body.get("review_status") or "approved").strip()
    reason = (body.get("reason") or body.get("review_note") or "").strip()
    if "themes" in body or "aspect_sentiments" in body:
        updated = handler.store.update_themes(
            item_id,
            body.get("themes") or [],
            body.get("sentiment_hint"),
            reason=reason,
            role=role,
            aspect_sentiments=body.get("aspect_sentiments"),
            adjudication_status=body.get("adjudication_status") or "resolved",
            actor_username=actor,
            mark_reviewed=decision == "approved",
            expected_version=body.get("label_version") or "",
        )
    else:
        updated = handler.store.update_review(
            item_id, decision, review_note=reason, role=role, expected_version=body.get("label_version") or ""
        )
    handler.store.audit(actor, role, "review.decision", "item", item_id, 200, {"decision": decision})
    handler._send_json(HTTPStatus.OK, updated)


def handle_item_review(handler, body, user, item_id_str):
    actor = user["username"]
    role = user["role"]
    item_id = int(item_id_str)
    updated = handler.store.update_review(
        item_id,
        (body.get("review_status") or "").strip(),
        body.get("review_note") or "",
        role=role,
        expected_version=body.get("label_version") or "",
    )
    handler.store.audit(actor, role, "item.review", "item", item_id, 200, {"review_status": updated["review_status"]})
    handler._send_json(HTTPStatus.OK, updated)


def handle_item_themes(handler, body, user, item_id_str):
    actor = user["username"]
    role = user["role"]
    item_id = int(item_id_str)
    updated = handler.store.update_themes(
        item_id,
        body.get("themes") if "themes" in body else [],
        body.get("sentiment_hint"),
        reason=body.get("reason") or "",
        role=role,
        aspect_sentiments=body.get("aspect_sentiments"),
        adjudication_status=body.get("adjudication_status"),
        actor_username=actor,
        expected_version=body.get("label_version") or "",
    )
    handler.store.audit(actor, role, "item.override_themes", "item", item_id, 200, {"themes": updated["themes"]})
    handler._send_json(HTTPStatus.OK, updated)


def handle_groups_get(handler, query, user):
    include_rev = (query.get("include_reversed") or ["false"])[0].lower() == "true"
    handler._send_json(
        HTTPStatus.OK,
        {
            "groups": handler.store.list_groups(include_reversed=include_rev, role=user["role"]),
            "suggestions": handler.store.suggest_duplicate_groups(role=user["role"]),
        },
    )


def handle_groups_create(handler, body, user):
    created = handler.store.create_group(
        [read_id(x) for x in body["item_ids"]] if isinstance(body.get("item_ids"), list) else [],
        group_type=body.get("group_type") or "forwarded_duplicate",
        reason=body.get("reason") or "",
        actor=user["username"],
        role=user["role"],
    )
    handler._send_json(HTTPStatus.CREATED, created)


def handle_group_reverse(handler, body, user, group_id):
    updated = handler.store.reverse_group(
        group_id,
        reason=body.get("reason") or "",
        actor=user["username"],
        role=user["role"],
    )
    handler._send_json(HTTPStatus.OK, updated)
