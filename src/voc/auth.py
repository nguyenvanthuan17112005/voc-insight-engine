"""Zero-dependency server-side authentication, session revocation, and audit logging (SEC 01, SEC 02, SEC 07)."""
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import math
import os
import secrets
import threading
import time


VALID_ROLES = {"analyst", "reviewer", "admin", "administrator"}
PBKDF2_ITERATIONS = 120_000
DEFAULT_SESSION_TTL_HOURS = 8

EXTERNAL_CALLS_DISABLED_STATUS = "bị tắt bởi chính sách cục bộ"
EXTERNAL_CALLS_BLOCKED_REASON = (
    "Kết nối dịch vụ ngoài đang bị tắt bởi chính sách cục bộ (VOC_ALLOW_EXTERNAL_CALLS=false)."
)


def external_calls_allowed() -> bool:
    """Global kill-switch for any outbound network call (AI API, Colab, Google Sheet). Default OFF."""
    raw = os.environ.get("VOC_ALLOW_EXTERNAL_CALLS", "").strip().lower()
    return raw in {"1", "true", "yes", "on"}


def normalize_role(role):
    r = (role or "").strip().lower()
    if r == "administrator":
        return "admin"
    return r


def validate_production_security():
    """SEC 07: Refuse startup in production if secret key is missing/weak, demo is enabled, or default passwords remain."""
    env = os.environ.get("VOC_ENV", "development").strip().lower()
    if env == "production":
        secret = os.environ.get("VOC_SECRET_KEY", "").strip()
        if len(secret) < 16 or secret in {"changeme", "default", "dev-secret"}:
            raise RuntimeError("SEC 07: VOC_SECRET_KEY (>=16 ký tự) bắt buộc khi chạy VOC_ENV=production.")
        raw_demo = os.environ.get("VOC_DEMO_ACCOUNTS_ENABLED", "false").strip().lower()
        if raw_demo in {"1", "true", "yes", "on"}:
            raise RuntimeError("SEC 07: VOC_DEMO_ACCOUNTS_ENABLED phải tắt khi chạy VOC_ENV=production.")
        weak_defaults = {"admin123", "reviewer123", "analyst123"}
        for env_key in ("VOC_ADMIN_PASSWORD", "VOC_REVIEWER_PASSWORD", "VOC_ANALYST_PASSWORD"):
            val = os.environ.get(env_key, "").strip()
            if not val:
                raise RuntimeError(f"SEC 07: Thiếu biến môi trường {env_key} khi chạy VOC_ENV=production.")
            if val in weak_defaults:
                raise RuntimeError(f"SEC 07: {env_key} không được dùng mật khẩu mặc định khi chạy VOC_ENV=production.")


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def demo_accounts_enabled():
    if os.environ.get("VOC_ENV", "development").strip().lower() == "production":
        return False
    raw = os.environ.get("VOC_DEMO_ACCOUNTS_ENABLED", "true").strip().lower()
    return raw not in {"0", "false", "no", "off"}


def default_demo_credentials():
    return [
        {
            "username": "administrator",
            "display_name": "Quản trị viên (Administrator)",
            "role": "administrator",
            "password": os.environ.get("VOC_ADMIN_PASSWORD", "admin123"),
        },
        {
            "username": "admin",
            "display_name": "Quản trị viên (Admin)",
            "role": "admin",
            "password": os.environ.get("VOC_ADMIN_PASSWORD", "admin123"),
        },
        {
            "username": "reviewer",
            "display_name": "Kiểm duyệt viên (Reviewer)",
            "role": "reviewer",
            "password": os.environ.get("VOC_REVIEWER_PASSWORD", "reviewer123"),
        },
        {
            "username": "analyst",
            "display_name": "Chuyên viên phân tích (Analyst)",
            "role": "analyst",
            "password": os.environ.get("VOC_ANALYST_PASSWORD", "analyst123"),
        },
    ]


def hash_password(password, salt_hex=None):
    salt = salt_hex or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        (password or "").encode("utf-8"),
        bytes.fromhex(salt),
        PBKDF2_ITERATIONS,
    )
    return dk.hex(), salt


def verify_password(password, expected_hash, salt_hex):
    if not expected_hash or not salt_hex:
        return False
    actual, _ = hash_password(password, salt_hex)
    return hmac.compare_digest(actual, expected_hash)


def hash_token(raw_token):
    return hashlib.sha256((raw_token or "").encode("utf-8")).hexdigest()


def ensure_auth_tables(conn):
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            username TEXT PRIMARY KEY,
            display_name TEXT NOT NULL,
            role TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            revoked_at TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            username TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            revoked_at TEXT NOT NULL DEFAULT '',
            revoked_reason TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (username) REFERENCES users(username)
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ts TEXT NOT NULL,
            actor_username TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            action TEXT NOT NULL,
            target_type TEXT NOT NULL DEFAULT '',
            target_id TEXT NOT NULL DEFAULT '',
            status_code INTEGER NOT NULL DEFAULT 200,
            detail_json TEXT NOT NULL DEFAULT '{}'
        );

        CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(username);
        CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_logs(ts);
        """
    )


def seed_default_users(conn):
    if not demo_accounts_enabled():
        return
    count = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
    if count > 0:
        return
    now = utc_now()
    for acct in default_demo_credentials():
        pw_hash, salt = hash_password(acct["password"])
        conn.execute(
            """
            INSERT INTO users (username, display_name, role, password_hash, salt, is_active, revoked_at, created_at)
            VALUES (?, ?, ?, ?, ?, 1, '', ?)
            """,
            (acct["username"], acct["display_name"], acct["role"], pw_hash, salt, now),
        )


def _set_password(conn, username, password, reason):
    pw_hash, salt = hash_password(password)
    conn.execute("UPDATE users SET password_hash = ?, salt = ? WHERE username = ?", (pw_hash, salt, username))
    conn.execute(
        "UPDATE sessions SET revoked_at = ?, revoked_reason = ? WHERE username = ? AND revoked_at = ''",
        (utc_now(), reason, username),
    )


DEFAULT_PASSWORDS = {
    "administrator": "admin123", "admin": "admin123", "reviewer": "reviewer123", "analyst": "analyst123",
}


def accounts_with_default_password(conn):
    """Active demo accounts that still open with the password printed in the source code."""
    return [
        row["username"]
        for row in conn.execute("SELECT * FROM users WHERE is_active = 1 AND revoked_at = ''").fetchall()
        if row["username"] in DEFAULT_PASSWORDS
        and verify_password(DEFAULT_PASSWORDS[row["username"]], row["password_hash"], row["salt"])
    ]


def ensure_production_users(conn):
    """In production, create the three accounts from the environment and replace known demo passwords.

    A password that somebody already changed is left alone.
    """
    if os.environ.get("VOC_ENV", "development").strip().lower() != "production":
        return
    weak = set(accounts_with_default_password(conn))
    for acct in default_demo_credentials():
        role = normalize_role(acct["role"])
        password = os.environ.get(f"VOC_{role.upper()}_PASSWORD", "").strip()
        if not password:
            continue
        name = acct["username"]
        if name in weak:
            _set_password(conn, name, password, "default_password_replaced")
        elif name != "administrator" and not conn.execute(
            "SELECT 1 FROM users WHERE username = ?", (name,)
        ).fetchone():
            create_user(conn, name, password, role, acct["display_name"])


def reset_password(conn, username, password):
    uname = (username or "").strip().lower()
    if not conn.execute("SELECT 1 FROM users WHERE username = ?", (uname,)).fetchone():
        raise ValueError(f"Không có tài khoản: {uname}")
    if len(password or "") < 4:
        raise ValueError("Mật khẩu phải có ít nhất 4 ký tự.")
    _set_password(conn, uname, password, "password_reset")


def create_user(conn, username, password, role, display_name=""):
    uname = (username or "").strip().lower()
    r = (role or "").strip().lower()
    if not uname:
        raise ValueError("Tên đăng nhập không được để trống.")
    if r not in VALID_ROLES:
        raise ValueError(f"Vai trò không hợp lệ: {role}")
    if len(password or "") < 4:
        raise ValueError("Mật khẩu phải có ít nhất 4 ký tự.")
    pw_hash, salt = hash_password(password)
    now = utc_now()
    conn.execute(
        """
        INSERT INTO users (username, display_name, role, password_hash, salt, is_active, revoked_at, created_at)
        VALUES (?, ?, ?, ?, ?, 1, '', ?)
        """,
        (uname, (display_name or uname).strip(), r, pw_hash, salt, now),
    )
    return {"username": uname, "display_name": (display_name or uname).strip(), "role": r, "is_active": True}


def _create_session_for_row(conn, row):
    ttl_hours = int(os.environ.get("VOC_SESSION_TTL_HOURS", str(DEFAULT_SESSION_TTL_HOURS)))
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat(timespec="seconds")
    expires_iso = (now_dt + timedelta(hours=max(1, ttl_hours))).isoformat(timespec="seconds")

    raw_token = secrets.token_urlsafe(32)
    t_hash = hash_token(raw_token)
    conn.execute(
        """
        INSERT INTO sessions (token_hash, username, role, created_at, expires_at, revoked_at, revoked_reason)
        VALUES (?, ?, ?, ?, ?, '', '')
        """,
        (t_hash, row["username"], row["role"], now_iso, expires_iso),
    )
    return {
        "token": raw_token,
        "token_hash": t_hash,
        "username": row["username"],
        "display_name": row["display_name"],
        "role": row["role"],
        "expires_at": expires_iso,
    }


def authenticate_user(conn, username, password):
    uname = (username or "").strip().lower()
    if not uname or not password:
        return None
    row = conn.execute("SELECT * FROM users WHERE username = ?", (uname,)).fetchone()
    if not row:
        return None
    if not row["is_active"] or row["revoked_at"]:
        return None
    if not verify_password(password, row["password_hash"], row["salt"]):
        return None
    return _create_session_for_row(conn, row)


def authenticate_demo_user(conn, username):
    """Issue a session for an enabled demo account without password when not in production."""
    env = os.environ.get("VOC_ENV", "development").strip().lower()
    if env == "production" or not demo_accounts_enabled():
        return None
    uname = (username or "").strip().lower()
    allowed = {c["username"].strip().lower() for c in default_demo_credentials()}
    if not uname or uname not in allowed:
        return None
    row = conn.execute("SELECT * FROM users WHERE username = ?", (uname,)).fetchone()
    if not row or not row["is_active"] or row["revoked_at"]:
        return None
    return _create_session_for_row(conn, row)


def resolve_session(conn, raw_token):
    """Verify session directly against SQLite (no cache) to guarantee immediate SEC 02 revocation."""
    if not raw_token or not isinstance(raw_token, str):
        return None
    t_hash = hash_token(raw_token.strip())
    row = conn.execute(
        """
        SELECT s.token_hash, s.username, s.role, s.expires_at, s.revoked_at AS s_revoked,
               u.display_name, u.is_active, u.revoked_at AS u_revoked, u.role AS u_role
        FROM sessions s
        JOIN users u ON u.username = s.username
        WHERE s.token_hash = ?
        """,
        (t_hash,),
    ).fetchone()
    if not row:
        return None
    if row["s_revoked"] or row["u_revoked"] or not row["is_active"]:
        return None
    if row["expires_at"] <= utc_now():
        return None
    if row["u_role"] not in VALID_ROLES:
        return None
    return {
        "token_hash": row["token_hash"],
        "username": row["username"],
        "display_name": row["display_name"],
        "role": row["u_role"],
        "expires_at": row["expires_at"],
    }


def revoke_session(conn, raw_token, reason="logout"):
    if not raw_token:
        return 0
    t_hash = hash_token(raw_token.strip())
    cur = conn.execute(
        "UPDATE sessions SET revoked_at = ?, revoked_reason = ? WHERE token_hash = ? AND revoked_at = ''",
        (utc_now(), (reason or "logout").strip(), t_hash),
    )
    return cur.rowcount


def revoke_user(conn, username, reason="admin_revoked", deactivate_user=False):
    uname = (username or "").strip().lower()
    target = conn.execute(
        "SELECT username, role, is_active, revoked_at FROM users WHERE username = ?",
        (uname,),
    ).fetchone()
    if not target:
        raise KeyError(f"Không tìm thấy tài khoản '{uname}'.")

    if deactivate_user and target["is_active"] and not target["revoked_at"]:
        if normalize_role(target["role"]) == "admin":
            active_rows = conn.execute(
                "SELECT username, role FROM users WHERE is_active = 1 AND revoked_at = ''"
            ).fetchall()
            other_admins = [
                r for r in active_rows
                if r["username"] != uname and normalize_role(r["role"]) == "admin"
            ]
            if not other_admins:
                raise ValueError("Không thể khóa quản trị viên hoạt động cuối cùng của hệ thống (SEC 02).")

    now = utc_now()
    reason_clean = (reason or "admin_revoked").strip()
    cur = conn.execute(
        "UPDATE sessions SET revoked_at = ?, revoked_reason = ? WHERE username = ? AND revoked_at = ''",
        (now, reason_clean, uname),
    )
    if deactivate_user:
        conn.execute(
            "UPDATE users SET is_active = 0, revoked_at = ? WHERE username = ?",
            (now, uname),
        )
    return cur.rowcount


def reactivate_user(conn, username):
    uname = (username or "").strip().lower()
    cur = conn.execute(
        "UPDATE users SET is_active = 1, revoked_at = '' WHERE username = ?",
        (uname,),
    )
    return cur.rowcount


def list_users_with_sessions(conn):
    now = utc_now()
    rows = conn.execute(
        """
        SELECT u.username, u.display_name, u.role, u.is_active, u.revoked_at,
               (SELECT COUNT(*) FROM sessions s
                WHERE s.username = u.username AND s.revoked_at = '' AND s.expires_at > ?) AS active_sessions
        FROM users u
        ORDER BY u.username ASC
        """,
        (now,),
    ).fetchall()
    return [
        {
            "username": r["username"],
            "display_name": r["display_name"],
            "role": r["role"],
            "is_active": bool(r["is_active"]),
            "revoked_at": r["revoked_at"],
            "active_sessions": r["active_sessions"],
        }
        for r in rows
    ]


class LoginRateLimiter:
    """In-memory brute-force limiter keyed by (username, client_ip). Never stores passwords."""

    def __init__(self, max_attempts=5, window_seconds=600, lock_seconds=300, clock=time.monotonic):
        self.max_attempts = max(1, int(max_attempts))
        self.window_seconds = max(1, int(window_seconds))
        self.lock_seconds = max(1, int(lock_seconds))
        self.clock = clock
        self._lock = threading.Lock()
        self._attempts = {}
        self._locked_until = {}

    @staticmethod
    def _key(username, client_ip):
        return ((username or "").strip().lower(), (client_ip or "").strip() or "unknown")

    def is_locked(self, username, client_ip):
        key = self._key(username, client_ip)
        now = float(self.clock())
        with self._lock:
            until = self._locked_until.get(key)
            if until is None:
                return False, 0
            remaining = until - now
            if remaining <= 0:
                self._locked_until.pop(key, None)
                return False, 0
            return True, max(1, int(math.ceil(remaining)))

    def record_failure(self, username, client_ip):
        key = self._key(username, client_ip)
        now = float(self.clock())
        with self._lock:
            until = self._locked_until.get(key)
            if until is not None and until > now:
                return True, max(1, int(math.ceil(until - now)))
            self._locked_until.pop(key, None)
            cutoff = now - self.window_seconds
            recent = [ts for ts in self._attempts.get(key, []) if ts > cutoff]
            recent.append(now)
            if len(recent) >= self.max_attempts:
                self._attempts.pop(key, None)
                self._locked_until[key] = now + self.lock_seconds
                return True, self.lock_seconds
            self._attempts[key] = recent
            return False, 0

    def record_success(self, username, client_ip):
        key = self._key(username, client_ip)
        with self._lock:
            self._attempts.pop(key, None)
            self._locked_until.pop(key, None)

    def reset(self):
        with self._lock:
            self._attempts.clear()
            self._locked_until.clear()


def record_audit(conn, actor_username, actor_role, action, target_type="", target_id="", status_code=200, detail=None):
    conn.execute(
        """
        INSERT INTO audit_logs (ts, actor_username, actor_role, action, target_type, target_id, status_code, detail_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            utc_now(),
            (actor_username or "anonymous").strip(),
            (actor_role or "anonymous").strip(),
            (action or "").strip(),
            (target_type or "").strip(),
            str(target_id or "").strip(),
            int(status_code),
            json.dumps(detail or {}, ensure_ascii=False),
        ),
    )


def list_audit_logs(conn, limit=100):
    rows = conn.execute(
        "SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?",
        (max(1, min(500, int(limit))),),
    ).fetchall()
    return [
        {
            "id": r["id"],
            "ts": r["ts"],
            "actor_username": r["actor_username"],
            "actor_role": r["actor_role"],
            "action": r["action"],
            "target_type": r["target_type"],
            "target_id": r["target_id"],
            "status_code": r["status_code"],
            "detail": json.loads(r["detail_json"] or "{}"),
        }
        for r in rows
    ]
