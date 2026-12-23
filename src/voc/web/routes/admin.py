"""Các route quản trị người dùng, kiểm toán, từ điển và vận hành."""
from http import HTTPStatus
import os

from ...auth import demo_accounts_enabled
from ...compliance import get_compliance_report
from ...operations import apply_retention, create_backup, export_portable_exit
from ...rules import (
    load_keyword_library,
    load_priority_rules,
    load_taxonomy,
    save_keyword_library,
    save_priority_rules,
)
from .. import adapters
from .params import read_limit


def handle_auth_users(handler, query, user):
    handler._send_json(HTTPStatus.OK, {"users": handler.store.list_users()})


def handle_auth_revoke(handler, body, user):
    target_user = (body.get("username") or "").strip()
    if not target_user:
        raise ValueError("Thiếu username cần thu hồi.")
    res = handler.store.revoke_user(
        target_user,
        reason=body.get("reason") or "admin_revoked",
        deactivate_user=bool(body.get("deactivate_user", False)),
        actor_username=user["username"],
        actor_role=user["role"],
    )
    handler._send_json(HTTPStatus.OK, res)


def handle_auth_reactivate(handler, body, user):
    target_user = (body.get("username") or "").strip()
    if not target_user:
        raise ValueError("Thiếu username cần kích hoạt lại.")
    res = handler.store.reactivate_user(target_user, actor_username=user["username"], actor_role=user["role"])
    handler._send_json(HTTPStatus.OK, res)


def handle_audit_logs(handler, query, user):
    limit = read_limit(query)
    handler._send_json(HTTPStatus.OK, {"logs": handler.store.list_audit_logs(limit=limit)})


def handle_invalidations(handler, query, user):
    limit = read_limit(query)
    handler._send_json(HTTPStatus.OK, {"events": handler.store.list_invalidations(limit=limit)})


def handle_governance(handler, query, user):
    handler._send_json(HTTPStatus.OK, adapters.build_governance_payload(handler.store, user["role"]))


def handle_compliance(handler, query, user):
    handler._send_json(HTTPStatus.OK, get_compliance_report())


def handle_lexicon_get(handler, query, user):
    library = load_keyword_library(handler.store.config_dir)
    handler._send_json(
        HTTPStatus.OK,
        {
            "priority_rules": load_priority_rules(handler.store.config_dir),
            "theme_keywords": library["theme_keywords"],
            "negative_hints": library["negative_hints"],
            "positive_hints": library["positive_hints"],
            "taxonomy": load_taxonomy(handler.store.config_dir),
        },
    )


def handle_lexicon_save(handler, body, user):
    saved_rules = (
        save_priority_rules(body["priority_rules"], handler.store.config_dir)
        if "priority_rules" in body
        else load_priority_rules(handler.store.config_dir)
    )
    saved_lib = save_keyword_library(body, handler.store.config_dir)
    handler.store.audit(user["username"], user["role"], "lexicon.save", "config", "keyword_library", 200)
    handler._send_json(
        HTTPStatus.OK,
        {
            "priority_rules": saved_rules,
            "theme_keywords": saved_lib["theme_keywords"],
            "negative_hints": saved_lib["negative_hints"],
            "positive_hints": saved_lib["positive_hints"],
        },
    )


def handle_lexicon_test(handler, body, user):
    from .. import app as app_module

    use_ai = bool(body.get("use_ai", False))
    result = app_module.analyze_with_ai_fallback(
        body.get("text") or "",
        config_dir=handler.store.config_dir,
        use_ai=use_ai,
    )
    handler._send_json(HTTPStatus.OK, result)


def handle_sample_load(handler, body, user):
    if not demo_accounts_enabled():
        handler._send_json(HTTPStatus.FORBIDDEN, {"error": "Chỉ Admin trong chế độ demo được nạp dữ liệu mẫu."})
        return
    results = handler.store.load_sample_data(actor=user["username"])
    handler.store.audit(user["username"], user["role"], "intake.load_sample", "sample", "3_csvs", 201)
    handler._send_json(HTTPStatus.CREATED, {"loaded": len(results), "batches": results})


def handle_reset(handler, body, user):
    if os.environ.get("VOC_ENV", "development").strip().lower() == "production":
        handler._send_json(HTTPStatus.FORBIDDEN, {"error": "Không được xóa toàn bộ dữ liệu trên bản vận hành thật."})
        return
    if body.get("confirm") != "XOA":
        raise ValueError('Thao tác này xóa toàn bộ dữ liệu. Bắt buộc gửi kèm confirm: "XOA".')
    # If the backup fails, the error stops the request here and nothing is deleted.
    backup = create_backup(handler.store, backup_dir=handler.store.db_path.parent / "backups", actor=user["username"])
    handler.store.reset(actor_username=user["username"], actor_role=user["role"])
    handler._send_json(HTTPStatus.OK, {"status": "reset", "backup_db_path": backup["backup_db_path"]})


def handle_ops_retention(handler, body, user):
    raw_days = body.get("raw_days", 90)
    corpus_days = body.get("corpus_days", 365)
    if isinstance(raw_days, bool) or not isinstance(raw_days, int):
        raise ValueError("raw_days phải là số nguyên.")
    if isinstance(corpus_days, bool) or not isinstance(corpus_days, int):
        raise ValueError("corpus_days phải là số nguyên.")

    dry_run = body.get("dry_run", True) if "dry_run" in body else True
    if not isinstance(dry_run, bool):
        raise ValueError("dry_run phải là giá trị boolean (true hoặc false).")
    if dry_run is False and body.get("confirm") != "XOA":
        raise ValueError('Khi chạy xóa thật (dry_run=false), bắt buộc gửi kèm confirm: "XOA".')

    res = apply_retention(
        handler.store,
        raw_days=raw_days,
        corpus_days=corpus_days,
        dry_run=dry_run,
        actor=user["username"],
    )
    handler._send_json(HTTPStatus.OK, res)


def handle_ops_backup(handler, body, user):
    backup_dir = body.get("backup_dir") or str(handler.store.db_path.parent / "backups")
    res = create_backup(handler.store, backup_dir=backup_dir, actor=user["username"])
    handler._send_json(HTTPStatus.CREATED, res)


def handle_ops_export_exit(handler, body, user):
    out_dir = body.get("output_dir") or str(handler.store.db_path.parent / "exit_export")
    res = export_portable_exit(
        handler.store,
        output_dir=out_dir,
        actor=user["username"],
        create_zip=bool(body.get("create_zip", True)),
    )
    handler._send_json(HTTPStatus.CREATED, res)
