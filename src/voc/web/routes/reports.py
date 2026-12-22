"""Các route báo cáo và sổ hành động."""
from http import HTTPStatus
import json

from ...auth import normalize_role
from ...pdf_export import render_report_pdf
from .. import adapters


def handle_reports_list(handler, query, user):
    handler._send_json(HTTPStatus.OK, {"reports": handler.store.list_reports(role=user["role"])})


def handle_reports_export(handler, query, user):
    role = user["role"]
    norm_role = normalize_role(role)
    fmt = (query.get("format") or ["csv"])[0].strip().lower()
    rid = (query.get("report_id") or [""])[0].strip()
    reports = handler.store.list_reports(role=role)
    target_rep = None
    if rid and rid.isdigit():
        target_rep = next((r for r in reports if int(r["id"]) == int(rid)), None)
        if not target_rep:
            handler._send_json(HTTPStatus.NOT_FOUND, {"error": "Không tìm thấy báo cáo yêu cầu."})
            return
        if norm_role == "analyst" and target_rep.get("status") != "approved":
            handler._send_json(
                HTTPStatus.FORBIDDEN,
                {"error": "Phân tích viên chỉ được xuất báo cáo đã phê duyệt (INS 05)."},
            )
            return
    elif norm_role == "analyst":
        target_rep = next((r for r in reports if r.get("status") == "approved"), None)
        if not target_rep:
            handler._send_json(HTTPStatus.NOT_FOUND, {"error": "Không có báo cáo đã phê duyệt nào để xuất."})
            return
    elif reports:
        target_rep = reports[0]
    if not target_rep:
        handler._send_json(HTTPStatus.NOT_FOUND, {"error": "Không có báo cáo nào để xuất."})
        return
    summary = target_rep.get("summary") or handler.store.get_summary(role=role, view_mode="shared")
    redact_contact = normalize_role(role) != "admin"
    handler.store.audit(user["username"], role, "report.export", "report", target_rep["id"], 200, {"format": fmt})
    if fmt == "pdf":
        pdf_bytes = render_report_pdf(target_rep, summary=summary, redact_contact=redact_contact)
        handler._send_bytes(pdf_bytes, "application/pdf", filename=f"songnhat_report_{target_rep['id']}.pdf")
    elif fmt == "markdown" or fmt == "md":
        md_bytes = adapters.render_report_markdown(target_rep, summary, redact_contact=redact_contact)
        handler._send_bytes(md_bytes, "text/markdown; charset=utf-8", filename=f"songnhat_report_{target_rep['id']}.md")
    elif fmt == "json":
        raw = json.dumps(target_rep, ensure_ascii=False, indent=2).encode("utf-8")
        handler._send_bytes(raw, "application/json; charset=utf-8", filename=f"songnhat_report_{target_rep['id']}.json")
    else:
        csv_bytes = adapters.render_report_csv(target_rep, summary, redact_contact=redact_contact)
        handler._send_bytes(csv_bytes, "text/csv; charset=utf-8", filename=f"songnhat_report_{target_rep['id']}.csv")


def handle_reports_create(handler, body, user):
    report = handler.store.create_report(
        body.get("title") or "",
        body.get("notes") or "",
        role=user["role"],
        actor=user["username"],
    )
    handler.store.audit(user["username"], user["role"], "report.create", "report", report["id"], 201)
    handler._send_json(HTTPStatus.CREATED, report)


def handle_reports_generate(handler, body, user):
    report = handler.store.create_report(
        body.get("title") or "",
        body.get("notes") or "",
        role=user["role"],
        actor=user["username"],
    )
    report.setdefault("report_id", report.get("id"))
    handler.store.audit(user["username"], user["role"], "report.generate", "report", report["id"], 201)
    handler._send_json(HTTPStatus.CREATED, report)


def handle_report_status(handler, body, user, report_id_str):
    from .. import app as app_module

    role = user["role"]
    next_status = (body.get("status") or body.get("next_status") or "").strip()
    if next_status in {"approved", "rejected", "superseded"} and not handler._require_role(
        role,
        app_module.REVIEWER_OR_ADMIN,
        "Chỉ Reviewer hoặc Administrator được phê duyệt, từ chối hoặc vô hiệu hóa báo cáo.",
    ):
        return
    updated = handler.store.update_report_status(
        int(report_id_str),
        next_status,
        body.get("notes") or body.get("reason"),
        role=role,
        actor=user["username"],
    )
    handler.store.audit(user["username"], role, "report.status", "report", report_id_str, 200, {"status": next_status})
    handler._send_json(HTTPStatus.OK, updated)


def handle_actions_list(handler, query, user):
    handler._send_json(HTTPStatus.OK, {"actions": handler.store.list_actions()})


def handle_actions_create(handler, body, user):
    created = handler.store.create_action(
        body.get("title") or "",
        body.get("theme_name") or "",
        body.get("owner") or "",
        body.get("due_date") or "",
        body.get("evidence_ref") or "",
        review_date=body.get("review_date") or "",
        role=user["role"],
    )
    created.setdefault("action_id", created.get("id"))
    handler.store.audit(user["username"], user["role"], "action.create", "action", created["id"], 201)
    handler._send_json(HTTPStatus.CREATED, created)


def handle_action_update(handler, body, user, action_id_str):
    updated = handler.store.update_action_status(
        int(action_id_str),
        (body.get("status") or body.get("decision") or "").strip(),
        outcome_note=body.get("outcome_note") or body.get("implementation_evidence"),
        reason=body.get("reason") or body.get("decision_reason"),
        review_date=body.get("review_date"),
        actor=user["username"],
    )
    handler.store.audit(
        user["username"],
        user["role"],
        "action.update",
        "action",
        action_id_str,
        200,
        {
            "status": updated["status"],
            "reason": updated.get("decision_reason", ""),
            "review_date": updated.get("review_date", ""),
        },
    )
    handler._send_json(HTTPStatus.OK, updated)


def handle_action_status(handler, body, user, action_id_str):
    updated = handler.store.update_action_status(
        int(action_id_str),
        (body.get("status") or "").strip(),
        outcome_note=body.get("outcome_note") or body.get("implementation_evidence"),
        reason=body.get("reason") or body.get("decision_reason"),
        review_date=body.get("review_date"),
        actor=user["username"],
    )
    handler.store.audit(
        user["username"],
        user["role"],
        "action.status",
        "action",
        action_id_str,
        200,
        {
            "status": updated["status"],
            "reason": updated.get("decision_reason", ""),
            "review_date": updated.get("review_date", ""),
        },
    )
    handler._send_json(HTTPStatus.OK, updated)
