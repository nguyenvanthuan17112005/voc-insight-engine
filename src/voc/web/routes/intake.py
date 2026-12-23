"""Các route nhập liệu CSV, lô CSV, Google Sheet, webhook và tombstone."""
import csv
import hmac
from http import HTTPStatus
import io
import os
import uuid

from ...auth import EXTERNAL_CALLS_BLOCKED_REASON, external_calls_allowed, normalize_role
from .. import adapters
from .params import read_rows


def _ingest_csv_item(handler, user, item):
    from .. import app as app_module

    if not isinstance(item, dict):
        raise ValueError("Mỗi tệp CSV phải là một JSON object.")
    filename = (item.get("filename") or "upload.csv").strip()
    csv_text, schema_name = app_module._prepare_csv_payload(
        item.get("csv_text") or "",
        item.get("schema"),
        filename,
        (item.get("rating_scale") or "0-10").strip(),
    )
    tombstones = item.get("tombstones") if isinstance(item.get("tombstones"), list) else None
    result = handler.store.ingest_csv_text(
        csv_text,
        schema_name,
        source_name=filename,
        tombstones=tombstones,
        actor=user["username"],
    )
    handler.store.audit(
        user["username"],
        user["role"],
        "intake.csv",
        "batch",
        result["batch_id"],
        201,
        {"filename": filename, "schema": schema_name},
    )
    return {**result, "schema": schema_name, "filename": filename}


def handle_intake_overview(handler, query, user):
    handler._send_json(HTTPStatus.OK, adapters.build_intake_payload(handler.store, user["role"]))


def handle_webhook(handler, body, user):
    from .. import app as app_module

    if app_module._core_strict_enabled():
        handler._send_json(HTTPStatus.FORBIDDEN, {"error": "OPT: Webhook trực tiếp nằm ngoài phạm vi Core RFP."})
        return
    expected_wh = os.environ.get("VOC_WEBHOOK_TOKEN", "").strip()
    if not expected_wh:
        handler._send_json(HTTPStatus.FORBIDDEN, {"error": "Webhook đang tắt. Đặt VOC_WEBHOOK_TOKEN trên máy chủ để bật."})
        return
    got_wh = (handler.headers.get("X-Webhook-Token") or "").strip()
    if not hmac.compare_digest(got_wh.encode("utf-8"), expected_wh.encode("utf-8")):
        handler._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Webhook token không hợp lệ."})
        return
    parsed_body = handler._read_json()
    mapped = app_module._extract_webhook_payload(parsed_body)
    result = handler.store.ingest_single_feedback(mapped, source_name="webhook", actor="webhook")
    handler.store.audit("webhook", "system", "intake.webhook", "batch", result["batch_id"], 201)
    handler._send_json(HTTPStatus.CREATED, result)


def handle_intake_single(handler, body, user):
    from .. import app as app_module

    sess = handler._current_session()
    if sess:
        parsed_body = handler._read_json()
        record_id = str((parsed_body or {}).get("record_id") or "").strip()
        if normalize_role(sess["role"]) == "analyst" and record_id and handler.store.record_exists(record_id):
            # A higher record_version would replace the stored feedback, which analysts may not change.
            handler.store.audit(sess["username"], sess["role"], "intake.single", "item", record_id, 403)
            handler._send_json(
                HTTPStatus.FORBIDDEN,
                {"error": "Mã phản hồi này đã có. Vai trò của bạn chỉ thêm được phản hồi mới, không thay được phản hồi cũ."},
            )
            return
        result = handler.store.ingest_single_feedback(parsed_body, source_name="web_form", actor=sess["username"])
        handler.store.audit(sess["username"], sess["role"], "intake.single", "batch", result["batch_id"], 201)
        handler._send_json(HTTPStatus.CREATED, result)
        return
    if not app_module._public_intake_enabled():
        handler._require_session()
        return
    parsed_body = handler._read_json()
    safe_body = {
        k: v
        for k, v in (parsed_body or {}).items()
        if k not in {"record_id", "record_version", "customer_key", "extraction_time"}
    }
    safe_body.update(
        {
            "record_id": f"PUB-{uuid.uuid4().hex[:12].upper()}",
            "record_version": 1,
            "customer_key": "",
            "author_role": "customer",
            "access_label": "internal",
            "source_system": "public_portal",
        }
    )
    result = handler.store.ingest_single_feedback(safe_body, source_name="public_portal", actor="customer_portal")
    handler.store.audit("customer_portal", "public", "intake.public_single", "batch", result["batch_id"], 201)
    handler._send_json(HTTPStatus.CREATED, result)


def handle_intake_csv(handler, body, user):
    handler._send_json(HTTPStatus.CREATED, _ingest_csv_item(handler, user, body))


def handle_intake_csv_bundle(handler, body, user):
    from ...schemas import SCHEMAS, missing_columns_message
    from .. import app as app_module

    files = body.get("files") if isinstance(body, dict) else None
    if not isinstance(files, list) or not files:
        raise ValueError("Cần ít nhất 1 tệp CSV trong `files`.")
    if len(files) > app_module.MAX_CSV_BUNDLE_FILES:
        raise ValueError(f"Mỗi lần chỉ nhập tối đa {app_module.MAX_CSV_BUNDLE_FILES} tệp CSV.")
    for item in files:
        if not isinstance(item, dict):
            raise ValueError("Mỗi tệp CSV phải là một JSON object.")
        fname = item.get("filename") or "upload.csv"
        checked_csv, checked_schema = app_module._prepare_csv_payload(item.get("csv_text") or "", item.get("schema"), fname)
        if checked_schema not in SCHEMAS:
            raise ValueError(f"Loại dữ liệu không hợp lệ: {checked_schema} ({fname}).")
        header = next(csv.reader(io.StringIO(checked_csv.lstrip("\ufeff"))), [])
        missing = [c for c in SCHEMAS[checked_schema] if c not in header]
        if missing:
            raise ValueError(f"Tệp {fname}: {missing_columns_message(missing)}")
    results = [_ingest_csv_item(handler, user, item) for item in files]
    summary = {
        key: sum(int((r.get("manifest") or {}).get(key, 0) or 0) for r in results)
        for key in ("received", "accepted", "quarantined", "duplicate_retries")
    }
    handler._send_json(HTTPStatus.CREATED, {"uploaded": len(results), "results": results, "summary": summary})


def handle_intake_google_sheet(handler, body, user):
    from .. import app as app_module

    if not external_calls_allowed():
        handler._send_json(HTTPStatus.FORBIDDEN, {"error": EXTERNAL_CALLS_BLOCKED_REASON})
        return
    if not app_module._google_sheet_sync_enabled():
        handler._send_json(
            HTTPStatus.FORBIDDEN,
            {"error": "Đồng bộ Google Sheet đang tắt (cần kết nối Internet). Bật bằng VOC_GOOGLE_SHEET_SYNC_ENABLED=true."},
        )
        return
    parsed_body = handler._read_json()
    rating_scale = (parsed_body.get("rating_scale") or "0-10").strip()
    raw_csv, export_url = app_module.fetch_google_sheet_csv((parsed_body.get("sheet_url") or "").strip())
    csv_text, schema_name = app_module._prepare_csv_payload(raw_csv, "auto", "google_sheet", rating_scale)
    result = handler.store.ingest_csv_text(csv_text, schema_name, source_name="google_sheet_sync", actor=user["username"])
    handler.store.audit(
        user["username"],
        user["role"],
        "intake.google_sheet",
        "batch",
        result["batch_id"],
        201,
        {"export_url": export_url, "schema": schema_name},
    )
    handler._send_json(HTTPStatus.CREATED, {**result, "schema": schema_name})


def handle_tombstones(handler, body, user):
    res = handler.store.apply_tombstones(
        body.get("record_ids") or [],
        reason=body.get("reason") or "",
        actor=user["username"],
        batch_id=body.get("batch_id") or "",
    )
    handler._send_json(HTTPStatus.OK, res)


def handle_intake_validate(handler, body, user):
    from ...schemas import SCHEMAS
    from ...validator import read_csv_rows, validate_rows

    schema_name = (body.get("schema_name") or body.get("schema") or "service_case_feedback").strip()
    csv_text = body.get("csv_text") or ""
    if csv_text:
        from .. import app as app_module

        csv_text, schema_name = app_module._prepare_csv_payload(csv_text, schema_name, body.get("filename") or "")
    if schema_name not in SCHEMAS:
        raise ValueError(f"Schema không hợp lệ: {schema_name}")
    if csv_text:
        rows = read_csv_rows(csv_text, schema_name)
    else:
        rows = read_rows(body.get("rows") or [])
    manifest = validate_rows(rows, schema_name)
    handler._send_json(
        HTTPStatus.OK,
        {"schema": schema_name, "report": manifest.summary(), "reconciled": manifest.reconcile()},
    )


def handle_intake_ingest(handler, body, user):
    from .. import app as app_module

    schema_name = (body.get("schema_name") or body.get("schema") or "service_case_feedback").strip()
    csv_text = body.get("csv_text") or ""
    if csv_text:
        source_name = body.get("source_name") or body.get("filename") or "ui_upload"
        csv_text, schema_name = app_module._prepare_csv_payload(
            csv_text, schema_name, source_name, (body.get("rating_scale") or "0-10").strip()
        )
        res = handler.store.ingest_csv_text(csv_text, schema_name, source_name=source_name, actor=user["username"])
        res = {**res, "schema": schema_name, "report": res.get("manifest")}
    else:
        res = handler.store.ingest_single_feedback(body, source_name="ui_single", actor=user["username"])
    handler.store.audit(user["username"], user["role"], "intake.ingest", "batch", res.get("batch_id", ""), 201)
    handler._send_json(HTTPStatus.CREATED, res)
