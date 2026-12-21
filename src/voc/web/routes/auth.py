"""Các route xác thực và phiên đăng nhập."""
from http import HTTPStatus
import os

from ...auth import default_demo_credentials, demo_accounts_enabled


def handle_demo_accounts(handler, query, user):
    if demo_accounts_enabled():
        accounts = [
            {
                "username": a["username"],
                "display_name": a["display_name"],
                "role": a["role"],
            }
            for a in default_demo_credentials()
        ]
        handler._send_json(HTTPStatus.OK, {"enabled": True, "accounts": accounts})
    else:
        handler._send_json(HTTPStatus.OK, {"enabled": False, "accounts": []})


def handle_me(handler, query, user):
    handler._send_json(
        HTTPStatus.OK,
        {
            "username": user["username"],
            "display_name": user["display_name"],
            "role": user["role"],
            "expires_at": user["expires_at"],
        },
    )


def handle_login(handler, body, user):
    from .. import app as app_module

    uname = (body.get("username") or "").strip()
    client_ip = handler._client_ip()
    locked, retry_after = handler.login_limiter.is_locked(uname, client_ip)
    if locked:
        handler._send_rate_limited(retry_after)
        return
    sess = handler.store.login(uname, body.get("password") or "")
    if not sess:
        now_locked, retry_after = handler.login_limiter.record_failure(uname, client_ip)
        if now_locked:
            handler._send_rate_limited(retry_after)
            return
        handler._send_json(
            HTTPStatus.UNAUTHORIZED,
            {"error": "Sai tên đăng nhập, mật khẩu hoặc tài khoản đã bị thu hồi."},
        )
        return
    handler.login_limiter.record_success(uname, client_ip)
    cookie = app_module._session_cookie_header(sess["token"])
    handler._send_json(
        HTTPStatus.OK,
        {
            "token": sess["token"],
            "username": sess["username"],
            "display_name": sess["display_name"],
            "role": sess["role"],
            "expires_at": sess["expires_at"],
        },
        extra_headers=[("Set-Cookie", cookie)],
    )


def handle_demo_login(handler, body, user):
    from .. import app as app_module

    env = os.environ.get("VOC_ENV", "development").strip().lower()
    if env == "production" or not demo_accounts_enabled():
        handler._send_json(HTTPStatus.NOT_FOUND, {"error": "Demo login bị tắt trong môi trường hiện tại."})
        return
    uname = (body.get("username") or "").strip().lower()
    client_ip = handler._client_ip()
    locked, retry_after = handler.login_limiter.is_locked(uname, client_ip)
    if locked:
        handler._send_rate_limited(retry_after)
        return
    allowed = {c["username"].strip().lower() for c in default_demo_credentials()}
    if not uname or uname not in allowed:
        now_locked, retry_after = handler.login_limiter.record_failure(uname, client_ip)
        if now_locked:
            handler._send_rate_limited(retry_after)
            return
        handler._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Tài khoản demo không hợp lệ."})
        return
    sess = handler.store.demo_login(uname)
    if not sess:
        now_locked, retry_after = handler.login_limiter.record_failure(uname, client_ip)
        if now_locked:
            handler._send_rate_limited(retry_after)
            return
        handler._send_json(
            HTTPStatus.UNAUTHORIZED,
            {"error": "Tài khoản demo chưa sẵn sàng hoặc đã bị thu hồi."},
        )
        return
    handler.login_limiter.record_success(uname, client_ip)
    cookie = app_module._session_cookie_header(sess["token"])
    handler._send_json(
        HTTPStatus.OK,
        {
            "token": sess["token"],
            "username": sess["username"],
            "display_name": sess["display_name"],
            "role": sess["role"],
            "expires_at": sess["expires_at"],
        },
        extra_headers=[("Set-Cookie", cookie)],
    )


def handle_logout(handler, body, user):
    from .. import app as app_module

    token = handler._extract_token()
    if token:
        handler.store.logout(token)
    clear_cookie = app_module._session_cookie_header("", clear=True)
    handler._send_json(HTTPStatus.OK, {"status": "logged_out"}, extra_headers=[("Set-Cookie", clear_cookie)])
