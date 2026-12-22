"""Bảng định tuyến tập trung cho VoC Web Server."""
from dataclasses import dataclass
from typing import Callable, Optional
from urllib.parse import unquote

from . import admin, ai, auth, intake, overview, reports, review, simulation

PUBLIC_ROUTE = None
ANY_AUTHENTICATED = frozenset({"analyst", "reviewer", "admin"})
REVIEWER_OR_ADMIN = frozenset({"reviewer", "admin"})
ADMIN_ONLY = frozenset({"admin"})
ALL_VALID_ROLES = frozenset({"analyst", "reviewer", "admin"})
SIM_FORBIDDEN = "Chỉ Reviewer hoặc Administrator được tạo hoặc xóa dữ liệu giả."


@dataclass(frozen=True)
class RouteSpec:
    handler: Callable
    roles: Optional[frozenset]
    forbidden_msg: str = "Không có quyền thực hiện thao tác này."
    read_body: bool = True


@dataclass(frozen=True)
class PrefixRouteSpec:
    method: str
    pattern: str
    matcher: Callable
    handler: Callable
    roles: Optional[frozenset]
    forbidden_msg: str = "Không có quyền thực hiện thao tác này."
    read_body: bool = True


def _match_item_detail(path: str):
    if path.startswith("/api/item/"):
        return (unquote(path[len("/api/item/") :].strip("/")),)
    return None


def _match_item_review(path: str):
    if path.startswith("/api/items/") and path.endswith("/review"):
        parts = path.strip("/").split("/")
        if len(parts) == 4 and parts[2].isdigit():
            return (parts[2],)
    return None


def _match_item_themes(path: str):
    if path.startswith("/api/items/") and path.endswith("/themes"):
        parts = path.strip("/").split("/")
        if len(parts) == 4 and parts[2].isdigit():
            return (parts[2],)
    return None


def _match_report_status(path: str):
    if path.startswith("/api/reports/") and (path.endswith("/status") or path.endswith("/transition")):
        parts = path.strip("/").split("/")
        if len(parts) == 4 and parts[2].isdigit():
            return (parts[2],)
    return None


def _match_group_reverse(path: str):
    if path.startswith("/api/groups/") and path.endswith("/reverse"):
        parts = path.strip("/").split("/")
        if len(parts) == 4:
            return (parts[2],)
    return None


def _match_action_status(path: str):
    if path.startswith("/api/actions/") and path.endswith("/status"):
        parts = path.strip("/").split("/")
        if len(parts) == 4 and parts[2].isdigit():
            return (parts[2],)
    return None


def _match_action_update(path: str):
    if path.startswith("/api/actions/") and not path.endswith("/status"):
        parts = path.strip("/").split("/")
        if len(parts) == 3 and parts[2].isdigit():
            return (parts[2],)
    return None


def _register_route(table, method, path, spec):
    key = (method, path)
    if key in table:
        raise ValueError(f"Trùng route trong bảng định tuyến: {key}")
    table[key] = spec


def build_route_tables():
    """Khởi tạo và kiểm tra không trùng lặp route/method."""
    exact: dict[tuple[str, str], RouteSpec] = {}
    entries = [
        # Auth
        ("GET", "/api/auth/demo-accounts", RouteSpec(auth.handle_demo_accounts, PUBLIC_ROUTE)),
        ("GET", "/api/auth/me", RouteSpec(auth.handle_me, ANY_AUTHENTICATED)),
        ("POST", "/api/auth/login", RouteSpec(auth.handle_login, PUBLIC_ROUTE)),
        ("POST", "/api/auth/demo-login", RouteSpec(auth.handle_demo_login, PUBLIC_ROUTE)),
        ("POST", "/api/auth/logout", RouteSpec(auth.handle_logout, PUBLIC_ROUTE, read_body=False)),
        # Overview & Explorer
        ("GET", "/api/overview", RouteSpec(overview.handle_overview, ANY_AUTHENTICATED)),
        ("GET", "/api/explorer", RouteSpec(overview.handle_explorer, ANY_AUTHENTICATED)),
        ("GET", "/api/summary", RouteSpec(overview.handle_summary, ANY_AUTHENTICATED)),
        ("GET", "/api/items", RouteSpec(overview.handle_items, ANY_AUTHENTICATED)),
        ("GET", "/api/evaluation", RouteSpec(overview.handle_evaluation, ANY_AUTHENTICATED)),
        ("GET", "/api/evaluation/at03", RouteSpec(overview.handle_evaluation_at03, ANY_AUTHENTICATED)),
        ("GET", "/api/intelligence/summary", RouteSpec(overview.handle_intelligence_summary, ANY_AUTHENTICATED)),
        # Review & Groups
        ("GET", "/api/review/queue", RouteSpec(review.handle_review_queue, ANY_AUTHENTICATED)),
        (
            "POST",
            "/api/review/decision",
            RouteSpec(review.handle_review_decision, REVIEWER_OR_ADMIN, "SEC 01: Chỉ Reviewer hoặc Administrator được phê duyệt/sửa nhãn."),
        ),
        ("GET", "/api/groups", RouteSpec(review.handle_groups_get, ANY_AUTHENTICATED)),
        (
            "POST",
            "/api/groups",
            RouteSpec(review.handle_groups_create, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Admin được xác nhận gom nhóm bản ghi (DAT 05)."),
        ),
        # Intake & Webhook
        ("GET", "/api/intake", RouteSpec(intake.handle_intake_overview, ANY_AUTHENTICATED)),
        ("POST", "/api/webhook", RouteSpec(intake.handle_webhook, PUBLIC_ROUTE, read_body=False)),
        ("POST", "/api/intake/single", RouteSpec(intake.handle_intake_single, PUBLIC_ROUTE, read_body=False)),
        (
            "POST",
            "/api/intake/csv",
            RouteSpec(intake.handle_intake_csv, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Administrator được nhập tệp CSV."),
        ),
        (
            "POST",
            "/api/intake/csv-bundle",
            RouteSpec(intake.handle_intake_csv_bundle, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Administrator được nhập nhiều tệp CSV."),
        ),
        (
            "POST",
            "/api/intake/google-sheet",
            RouteSpec(
                intake.handle_intake_google_sheet,
                REVIEWER_OR_ADMIN,
                "Chỉ Reviewer hoặc Administrator được đồng bộ Google Sheet.",
                read_body=False,
            ),
        ),
        (
            "POST",
            "/api/tombstones",
            RouteSpec(intake.handle_tombstones, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Admin được gửi yêu cầu xóa tombstone (DAT 08)."),
        ),
        (
            "POST",
            "/api/intake/validate",
            RouteSpec(intake.handle_intake_validate, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Administrator được kiểm tra dữ liệu đầu vào."),
        ),
        (
            "POST",
            "/api/intake/ingest",
            RouteSpec(intake.handle_intake_ingest, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Administrator được nạp dữ liệu phản hồi."),
        ),
        # Reports & Actions
        ("GET", "/api/reports", RouteSpec(reports.handle_reports_list, ANY_AUTHENTICATED)),
        ("GET", "/api/reports/export", RouteSpec(reports.handle_reports_export, ANY_AUTHENTICATED)),
        (
            "POST",
            "/api/reports",
            RouteSpec(reports.handle_reports_create, REVIEWER_OR_ADMIN, "SEC 01: Chỉ Reviewer hoặc Administrator được tạo báo cáo."),
        ),
        (
            "POST",
            "/api/reports/generate",
            RouteSpec(reports.handle_reports_generate, REVIEWER_OR_ADMIN, "SEC 01: Chỉ Reviewer hoặc Administrator được tạo báo cáo."),
        ),
        ("GET", "/api/actions", RouteSpec(reports.handle_actions_list, ANY_AUTHENTICATED)),
        ("POST", "/api/actions", RouteSpec(reports.handle_actions_create, ANY_AUTHENTICATED)),
        # AI & Copilot
        ("GET", "/api/ai/providers", RouteSpec(ai.handle_ai_providers, ANY_AUTHENTICATED)),
        ("GET", "/api/ai/evaluation", RouteSpec(ai.handle_ai_evaluation, ANY_AUTHENTICATED)),
        ("GET", "/api/ai/local-model", RouteSpec(ai.handle_ai_local_model_get, ANY_AUTHENTICATED)),
        (
            "POST",
            "/api/ai/local-model",
            RouteSpec(ai.handle_ai_local_model_toggle, ADMIN_ONLY, "Chỉ Admin được bật/tắt mô hình cục bộ."),
        ),
        (
            "POST",
            "/api/ai/local-model/retrain",
            RouteSpec(ai.handle_ai_local_model_retrain, ADMIN_ONLY, "Chỉ Admin được train lại mô hình cục bộ.", read_body=False),
        ),
        ("GET", "/api/ai/config", RouteSpec(ai.handle_ai_config_get, ANY_AUTHENTICATED)),
        (
            "POST",
            "/api/ai/config",
            RouteSpec(ai.handle_ai_config_save, ADMIN_ONLY, "Chỉ Admin được cấu hình kết nối AI."),
        ),
        ("POST", "/api/ai/analyze", RouteSpec(ai.handle_ai_analyze, ANY_AUTHENTICATED)),
        ("POST", "/api/ai/live", RouteSpec(ai.handle_ai_live, ANY_AUTHENTICATED)),
        ("POST", "/api/ai/health", RouteSpec(ai.handle_ai_health, ANY_AUTHENTICATED, read_body=False)),
        ("POST", "/api/copilot/ask", RouteSpec(ai.handle_copilot_ask, ANY_AUTHENTICATED)),
        # Admin, Governance, Lexicon, Operations
        (
            "GET",
            "/api/auth/users",
            RouteSpec(admin.handle_auth_users, ADMIN_ONLY, "Chỉ Administrator được xem danh sách tài khoản/phiên."),
        ),
        (
            "POST",
            "/api/auth/revoke",
            RouteSpec(admin.handle_auth_revoke, ADMIN_ONLY, "Chỉ Administrator được thu hồi phiên/tài khoản (SEC 02)."),
        ),
        (
            "POST",
            "/api/auth/reactivate",
            RouteSpec(admin.handle_auth_reactivate, ADMIN_ONLY, "Chỉ Administrator được kích hoạt lại tài khoản."),
        ),
        (
            "GET",
            "/api/audit",
            RouteSpec(admin.handle_audit_logs, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Administrator được xem nhật ký kiểm toán."),
        ),
        (
            "GET",
            "/api/invalidations",
            RouteSpec(admin.handle_invalidations, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Administrator được xem lịch sử vô hiệu hóa."),
        ),
        ("GET", "/api/governance", RouteSpec(admin.handle_governance, ANY_AUTHENTICATED)),
        ("GET", "/api/compliance", RouteSpec(admin.handle_compliance, ANY_AUTHENTICATED)),
        ("GET", "/api/lexicon", RouteSpec(admin.handle_lexicon_get, ANY_AUTHENTICATED)),
        (
            "POST",
            "/api/lexicon",
            RouteSpec(admin.handle_lexicon_save, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Admin được cập nhật thư viện từ ngữ."),
        ),
        (
            "POST",
            "/api/lexicon/test",
            RouteSpec(admin.handle_lexicon_test, REVIEWER_OR_ADMIN, "Chỉ Reviewer hoặc Administrator được kiểm thử bộ từ khóa."),
        ),
        ("GET", "/api/sim/presets", RouteSpec(simulation.handle_sim_presets, REVIEWER_OR_ADMIN, SIM_FORBIDDEN)),
        ("GET", "/api/sim/download", RouteSpec(simulation.handle_sim_download, REVIEWER_OR_ADMIN, SIM_FORBIDDEN)),
        ("POST", "/api/sim/preview", RouteSpec(simulation.handle_sim_preview, REVIEWER_OR_ADMIN, SIM_FORBIDDEN)),
        ("POST", "/api/sim/inject", RouteSpec(simulation.handle_sim_inject, REVIEWER_OR_ADMIN, SIM_FORBIDDEN)),
        ("POST", "/api/sim/delete", RouteSpec(simulation.handle_sim_delete, REVIEWER_OR_ADMIN, SIM_FORBIDDEN)),
        ("POST", "/api/sim/generate-bank", RouteSpec(simulation.handle_sim_generate_bank, REVIEWER_OR_ADMIN, SIM_FORBIDDEN)),
        (
            "POST",
            "/api/sample/load",
            RouteSpec(admin.handle_sample_load, ADMIN_ONLY, "Chỉ Admin trong chế độ demo được nạp dữ liệu mẫu.", read_body=False),
        ),
        (
            "POST",
            "/api/reset",
            RouteSpec(admin.handle_reset, ADMIN_ONLY, "Chỉ vai trò Admin được xóa dữ liệu phiên.", read_body=False),
        ),
        (
            "POST",
            "/api/ops/retention",
            RouteSpec(admin.handle_ops_retention, ADMIN_ONLY, "Chỉ Administrator được chạy chính sách retention (SEC 06)."),
        ),
        (
            "POST",
            "/api/ops/backup",
            RouteSpec(admin.handle_ops_backup, ADMIN_ONLY, "Chỉ Administrator được tạo bản sao lưu (NFR 07)."),
        ),
        (
            "POST",
            "/api/ops/export-exit",
            RouteSpec(admin.handle_ops_export_exit, ADMIN_ONLY, "Chỉ Administrator được xuất gói thoát hệ thống (DEL 06)."),
        ),
    ]
    for method, path, spec in entries:
        _register_route(exact, method, path, spec)

    prefixes = [
        PrefixRouteSpec("GET", "/api/item/<id>", _match_item_detail, overview.handle_item_detail, ANY_AUTHENTICATED),
        PrefixRouteSpec(
            "POST",
            "/api/items/<id>/review",
            _match_item_review,
            review.handle_item_review,
            REVIEWER_OR_ADMIN,
            "Chỉ Reviewer hoặc Admin được duyệt bản ghi.",
        ),
        PrefixRouteSpec(
            "POST",
            "/api/items/<id>/themes",
            _match_item_themes,
            review.handle_item_themes,
            REVIEWER_OR_ADMIN,
            "Chỉ Reviewer hoặc Admin được sửa nhãn chủ đề.",
        ),
        PrefixRouteSpec(
            "POST",
            "/api/reports/<id>/status",
            _match_report_status,
            reports.handle_report_status,
            ANY_AUTHENTICATED,
        ),
        PrefixRouteSpec(
            "POST",
            "/api/groups/<id>/reverse",
            _match_group_reverse,
            review.handle_group_reverse,
            REVIEWER_OR_ADMIN,
            "Chỉ Reviewer hoặc Admin được hoàn tác gom nhóm (DAT 05).",
        ),
        PrefixRouteSpec(
            "POST",
            "/api/actions/<id>/status",
            _match_action_status,
            reports.handle_action_status,
            REVIEWER_OR_ADMIN,
            "Chỉ Reviewer hoặc Administrator được cập nhật quyết định hành động.",
        ),
        PrefixRouteSpec(
            "POST",
            "/api/actions/<id>",
            _match_action_update,
            reports.handle_action_update,
            REVIEWER_OR_ADMIN,
            "Chỉ Reviewer hoặc Administrator được cập nhật trạng thái hành động.",
        ),
    ]
    seen_prefix = set()
    for pr in prefixes:
        key = (pr.method, pr.pattern)
        if key in seen_prefix:
            raise ValueError(f"Trùng prefix route: {key}")
        seen_prefix.add(key)

    return exact, prefixes


EXACT_ROUTES, PREFIX_ROUTES = build_route_tables()
