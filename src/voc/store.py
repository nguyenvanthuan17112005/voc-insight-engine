"""SQLite-backed workspace store for VoC batches, items, auth, disclosure controls, and human review decisions."""
from array import array
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
import hashlib
import json
import logging
from pathlib import Path
import re
import sqlite3
import uuid

from .ai_client import analyze_with_ai_fallback
from .auth import (
    VALID_ROLES,
    authenticate_demo_user,
    authenticate_user,
    create_user,
    accounts_with_default_password,
    ensure_auth_tables,
    ensure_production_users,
    list_audit_logs,
    list_users_with_sessions,
    normalize_role,
    reactivate_user,
    record_audit,
    resolve_session,
    revoke_session,
    revoke_user,
    seed_default_users,
)
from .counting import SPAM_THEME, compute_period_trends, count_units, csat, is_spam_item, known_key, nps, nps_details, parse_event_period, theme_share
from .intake_controls import (
    compute_content_hash,
    estimate_tokens,
    is_stale_extraction,
    normalize_text,
    parse_version_tuple,
    strip_quoted_history,
)
from .pii import mask_pii
from .reporting import build_structured_report, redact_structured_report_for_role
from .rules import load_taxonomy, scan_priority_only
from .schemas import SCHEMAS
from .simulator import SIM_FILE_PREFIX, SIM_RECORD_PREFIX, SIM_SOURCE_TAG
from .validator import read_csv_rows, validate_rows


DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "runtime" / "voc_workspace.db"
DEFAULT_SAMPLE_DIR = Path(__file__).resolve().parents[2] / "data" / "sample"
DELETED_CONTENT_PLACEHOLDER = "[Đã xóa theo yêu cầu]"

ALLOWED_REPORT_TRANSITIONS = {
    "draft": {"under_review", "superseded"},
    "under_review": {"approved", "rejected", "superseded"},
    "approved": {"superseded"},
    "rejected": set(),
    "superseded": set(),
}


ACTION_STATUSES = {"proposed", "accepted", "deferred", "rejected", "implemented", "outcome_reviewed", "completed"}
ALLOWED_ACTION_TRANSITIONS = {
    "proposed": {"accepted", "deferred", "rejected"},
    "deferred": {"accepted", "deferred", "rejected"},
    "accepted": {"implemented", "completed", "deferred", "rejected"},
    "implemented": {"outcome_reviewed"},
    "completed": {"outcome_reviewed"},
    "rejected": set(),
    "outcome_reviewed": set(),
}
# INS 06: an owner decision (accept / defer / reject) must carry a reason.
ACTION_DECISION_STATUSES = {"accepted", "deferred", "rejected"}
MIN_DECISION_REASON_CHARS = 5
# Actions in these states no longer need a review reminder.
ACTION_CLOSED_STATUSES = {"rejected", "outcome_reviewed", "completed"}
_NON_RECORD_ID_PREFIX_RE = re.compile(r"^(?:BC|RPT|CLM|GRP|ACT)[_-]", re.IGNORECASE)
_RECORD_ID_SHAPE_RE = re.compile(r"^(?:REC[_-]|SC[_-]|FB[_-]|WEB[_-]|DEMO[_-]|[A-Z][A-Z0-9_-]*\d+)")


def _utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _vn_date(moment):
    """Calendar date in Vietnam of an ISO time in UTC, dd/mm/yyyy as on the other screens."""
    return datetime.fromisoformat(moment).astimezone(timezone(timedelta(hours=7))).strftime("%d/%m/%Y")


def _normalize_date(value, label="Ngày review"):
    """Return an ISO date string (YYYY-MM-DD), '' when empty; raise ValueError when malformed."""
    value = (value or "").strip()
    if not value:
        return ""
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        raise ValueError(f"{label} phải theo định dạng YYYY-MM-DD.") from None


class LabelConflictError(Exception):
    """The labels changed after the caller opened the item, so saving would silently undo that change."""


def _label_version(row):
    """Changes whenever a person changes the labels or the review state of an item."""
    state = [
        row[k] for k in (
            "themes_json", "aspect_sentiments_json", "sentiment_hint", "review_status", "review_note", "reviewed_at",
            "override_at", "adjudication_status",
        )
    ]
    return hashlib.sha256(json.dumps(state, ensure_ascii=False).encode("utf-8")).hexdigest()[:16]


def _check_label_version(row, expected):
    if expected and expected != _label_version(row):
        raise LabelConflictError(
            "Câu này vừa được người khác cập nhật sau khi bạn mở. Hãy xem lại nhãn mới rồi lưu lại nếu cần."
        )


def _can_view_restricted(role):
    return normalize_role(role) in {"reviewer", "admin"}


def _apply_sec04_summary_masking(summary, enforce_shared=True):
    """SEC 04 server-side masking: strip raw numbers on suppressed cells/periods before sending JSON."""
    if not enforce_shared:
        return summary
    masked = json.loads(json.dumps(summary, ensure_ascii=False))
    disclosure = masked.get("disclosure") or {}
    overall_ok = bool(disclosure.get("overall_threshold_met", False))
    disclosure["shared_mode_enforced"] = True
    disclosure["disclosure_blocked"] = not overall_ok
    disclosure["ranking_suppressed"] = not bool(disclosure.get("ranking_safe", False))

    for seg in masked.get("themes") or []:
        if not overall_ok and (seg.get("count") or 0) > 0:
            seg["suppressed"] = True
            if not seg.get("suppression_reason"):
                seg["suppression_reason"] = "overall_below_k5"
        if seg.get("suppressed"):
            seg["count"] = None
            seg["share_pct"] = None
            seg["distinct_customers"] = None
            seg["sentiment_breakdown"] = None
            seg["display"] = "[SUPPRESSED]"
        else:
            seg["display"] = str(seg.get("count", 0))

    for ch in masked.get("channel_mix") or []:
        if not overall_ok and (ch.get("count") or 0) > 0:
            ch["suppressed"] = True
            if not ch.get("suppression_reason"):
                ch["suppression_reason"] = "overall_below_k5"
        if ch.get("suppressed"):
            ch["count"] = None
            ch["share_pct"] = None
            ch["distinct_customers"] = None
            ch["display"] = "[SUPPRESSED]"
        else:
            ch["display"] = str(ch.get("count", 0))

    for p in disclosure.get("periods") or []:
        if not overall_ok or p.get("suppressed") or not p.get("diff_safe", True):
            p["suppressed"] = True
            p["distinct_customers"] = None
            p["display"] = "[SUPPRESSED]"
        else:
            p["display"] = str(p.get("distinct_customers", 0))

    # SEC 04 masking on ANL 06 period trends
    trends = masked.get("trends") or {}
    period_diff_map = {p["period"]: p.get("diff_safe", True) for p in (disclosure.get("periods") or [])}
    for entry in trends.get("series") or []:
        p_diff_ok = period_diff_map.get(entry.get("period"), True)
        if not overall_ok or entry.get("suppressed") or not p_diff_ok:
            entry["suppressed"] = True
            entry["items"] = None
            entry["cases"] = None
            entry["known_customers"] = None
            entry["delta_items"] = None
            entry["delta_pct"] = None
            entry["theme_counts"] = {k: None for k in (entry.get("theme_counts") or {})}
            entry["display"] = "[SUPPRESSED]"
        else:
            entry["display"] = str(entry.get("items", 0))

    masked["disclosure"] = disclosure
    masked["trends"] = trends
    return masked


RANDOM_CHECK_ONE_IN = 20


def _is_random_check(record_id):
    """About one confident result in twenty is reviewed anyway, to learn how often the machine is wrong.

    Picked by hash, so the same record is always picked and importing again changes nothing.
    """
    digest = hashlib.sha256(f"random_check:{record_id}".encode("utf-8")).hexdigest()
    return int(digest[:8], 16) % RANDOM_CHECK_ONE_IN == 0


class VocStore:
    def __init__(self, db_path=None, config_dir=None):
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.config_dir = config_dir
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    @contextmanager
    def _connect(self):
        conn = sqlite3.connect(str(self.db_path), timeout=5.0)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA busy_timeout=5000")
            conn.execute("PRAGMA foreign_keys=ON")
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA secure_delete=ON")
            with conn:
                yield conn
        finally:
            conn.close()

    def get_embeddings(self, record_ids, model: str) -> dict:
        """Lấy vector embedding đã lưu cho các record_id theo model: {record_id: (text_hash, list[float])}."""
        ids = [str(r) for r in (record_ids or []) if r]
        if not ids:
            return {}
        placeholders = ",".join("?" for _ in ids)
        out = {}
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT record_id, text_hash, dim, vector FROM feedback_embedding "
                f"WHERE model = ? AND record_id IN ({placeholders})",
                [model, *ids],
            ).fetchall()
        for row in rows:
            arr = array("f")
            arr.frombytes(row["vector"])
            out[row["record_id"]] = (row["text_hash"], list(arr))
        return out

    def upsert_embeddings(self, rows) -> None:
        """Lưu hoặc cập nhật vector embedding dạng float32: rows gồm (record_id, text_hash, model, vec)."""
        items = list(rows or [])
        if not items:
            return
        payload = []
        for record_id, text_hash, model, vec in items:
            arr = array("f", [float(x) for x in vec])
            payload.append((str(record_id), str(text_hash), str(model), len(arr), arr.tobytes()))
        with self._connect() as conn:
            conn.executemany(
                """
                INSERT INTO feedback_embedding (record_id, text_hash, model, dim, vector)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(record_id, model) DO UPDATE SET
                    text_hash = excluded.text_hash,
                    dim = excluded.dim,
                    vector = excluded.vector
                """,
                payload,
            )

    def _init_db(self):
        with self._connect() as conn:
            ensure_auth_tables(conn)
            seed_default_users(conn)
            ensure_production_users(conn)
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS batches (
                    batch_id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    source_name TEXT NOT NULL,
                    schema_name TEXT NOT NULL,
                    received INTEGER NOT NULL,
                    accepted INTEGER NOT NULL,
                    quarantined INTEGER NOT NULL,
                    duplicate_retries INTEGER NOT NULL,
                    unknown_date INTEGER NOT NULL,
                    unanalyzed INTEGER NOT NULL,
                    stale_count INTEGER NOT NULL DEFAULT 0,
                    reasons_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS raw_records (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    batch_id TEXT NOT NULL,
                    record_id TEXT NOT NULL,
                    record_version TEXT NOT NULL,
                    schema_name TEXT NOT NULL,
                    raw_text TEXT NOT NULL,
                    excluded_text TEXT NOT NULL DEFAULT '',
                    quote_strip_version TEXT NOT NULL DEFAULT '',
                    raw_row_json TEXT NOT NULL,
                    content_hash TEXT NOT NULL,
                    received_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS deletion_ledger (
                    record_id TEXT PRIMARY KEY,
                    deleted_at TEXT NOT NULL,
                    deleted_by TEXT NOT NULL,
                    batch_id TEXT NOT NULL DEFAULT '',
                    reason TEXT NOT NULL DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS invalidation_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    record_id TEXT NOT NULL DEFAULT '',
                    batch_id TEXT NOT NULL DEFAULT '',
                    actor TEXT NOT NULL DEFAULT '',
                    affected_reports_json TEXT NOT NULL DEFAULT '[]',
                    detail TEXT NOT NULL DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    batch_id TEXT NOT NULL,
                    record_id TEXT NOT NULL,
                    record_version TEXT NOT NULL,
                    schema_name TEXT NOT NULL,
                    source_system TEXT NOT NULL,
                    event_time TEXT NOT NULL,
                    extraction_time TEXT NOT NULL DEFAULT '',
                    import_time TEXT NOT NULL DEFAULT '',
                    channel TEXT NOT NULL,
                    author_role TEXT NOT NULL,
                    customer_key TEXT NOT NULL,
                    case_key TEXT NOT NULL,
                    text TEXT NOT NULL,
                    rating TEXT NOT NULL,
                    access_label TEXT NOT NULL,
                    product_id TEXT NOT NULL DEFAULT '',
                    site TEXT NOT NULL DEFAULT '',
                    case_status TEXT NOT NULL DEFAULT '',
                    thread_id TEXT NOT NULL DEFAULT '',
                    audience TEXT NOT NULL DEFAULT '',
                    is_forwarded TEXT NOT NULL DEFAULT '',
                    quoted_history_flag TEXT NOT NULL DEFAULT '',
                    question_id TEXT NOT NULL DEFAULT '',
                    rating_scale TEXT NOT NULL DEFAULT '',
                    content_hash TEXT NOT NULL DEFAULT '',
                    excluded_text TEXT NOT NULL DEFAULT '',
                    is_stale INTEGER NOT NULL DEFAULT 0,
                    token_estimate INTEGER NOT NULL DEFAULT 0,
                    ai_held_reason TEXT NOT NULL DEFAULT '',
                    is_latest_version INTEGER NOT NULL DEFAULT 1,
                    is_deleted INTEGER NOT NULL DEFAULT 0,
                    deleted_in_batch TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL,
                    quarantine_reason TEXT NOT NULL,
                    themes_json TEXT NOT NULL,
                    priority_flags_json TEXT NOT NULL,
                    evidence_json TEXT NOT NULL,
                    sentiment_hint TEXT NOT NULL,
                    needs_review INTEGER NOT NULL DEFAULT 0,
                    needs_review_reason TEXT NOT NULL DEFAULT '',
                    review_status TEXT NOT NULL DEFAULT 'pending',
                    review_note TEXT NOT NULL DEFAULT '',
                    reviewed_at TEXT NOT NULL DEFAULT '',
                    override_reason TEXT NOT NULL DEFAULT '',
                    override_by_role TEXT NOT NULL DEFAULT '',
                    override_at TEXT NOT NULL DEFAULT '',
                    aspect_sentiments_json TEXT NOT NULL DEFAULT '{}',
                    predicted_themes_json TEXT NOT NULL DEFAULT '[]',
                    predicted_aspect_sentiments_json TEXT NOT NULL DEFAULT '{}',
                    adjudication_status TEXT NOT NULL DEFAULT 'resolved',
                    FOREIGN KEY (batch_id) REFERENCES batches(batch_id)
                );

                CREATE TABLE IF NOT EXISTS reports (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    created_by TEXT NOT NULL DEFAULT '',
                    created_by_role TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'draft',
                    summary_json TEXT NOT NULL,
                    citations_json TEXT NOT NULL,
                    notes TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL DEFAULT '',
                    approved_by TEXT NOT NULL DEFAULT '',
                    approved_at TEXT NOT NULL DEFAULT '',
                    data_watermark_json TEXT NOT NULL DEFAULT '{}',
                    superseded_at TEXT NOT NULL DEFAULT '',
                    superseded_reason TEXT NOT NULL DEFAULT '',
                    structured_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS feedback_groups (
                    group_id TEXT PRIMARY KEY,
                    group_type TEXT NOT NULL,
                    method TEXT NOT NULL DEFAULT 'staff_reviewed',
                    policy_version TEXT NOT NULL DEFAULT 'grouping-v1.0',
                    reason TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'active',
                    created_by TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    reversed_at TEXT NOT NULL DEFAULT '',
                    reversed_by TEXT NOT NULL DEFAULT '',
                    reverse_reason TEXT NOT NULL DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS feedback_group_members (
                    group_id TEXT NOT NULL,
                    item_id INTEGER NOT NULL,
                    added_at TEXT NOT NULL,
                    PRIMARY KEY (group_id, item_id),
                    FOREIGN KEY (group_id) REFERENCES feedback_groups(group_id)
                );

                CREATE TABLE IF NOT EXISTS action_proposals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    theme_name TEXT NOT NULL,
                    owner TEXT NOT NULL,
                    due_date TEXT NOT NULL DEFAULT '',
                    evidence_ref TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'proposed',
                    created_at TEXT NOT NULL,
                    outcome_note TEXT NOT NULL DEFAULT '',
                    completed_at TEXT NOT NULL DEFAULT '',
                    review_date TEXT NOT NULL DEFAULT '',
                    decision_reason TEXT NOT NULL DEFAULT '',
                    decided_by TEXT NOT NULL DEFAULT '',
                    decided_at TEXT NOT NULL DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS feedback_embedding (
                    record_id TEXT NOT NULL,
                    text_hash TEXT NOT NULL,
                    model TEXT NOT NULL,
                    dim INTEGER NOT NULL,
                    vector BLOB NOT NULL,
                    PRIMARY KEY (record_id, model)
                );
                """
            )
            self._ensure_columns(
                conn,
                "batches",
                [("stale_count", "INTEGER NOT NULL DEFAULT 0")],
            )
            self._ensure_columns(
                conn,
                "items",
                [
                    ("extraction_time", "TEXT NOT NULL DEFAULT ''"),
                    ("import_time", "TEXT NOT NULL DEFAULT ''"),
                    ("product_id", "TEXT NOT NULL DEFAULT ''"),
                    ("site", "TEXT NOT NULL DEFAULT ''"),
                    ("case_status", "TEXT NOT NULL DEFAULT ''"),
                    ("thread_id", "TEXT NOT NULL DEFAULT ''"),
                    ("audience", "TEXT NOT NULL DEFAULT ''"),
                    ("is_forwarded", "TEXT NOT NULL DEFAULT ''"),
                    ("quoted_history_flag", "TEXT NOT NULL DEFAULT ''"),
                    ("question_id", "TEXT NOT NULL DEFAULT ''"),
                    ("rating_scale", "TEXT NOT NULL DEFAULT ''"),
                    ("content_hash", "TEXT NOT NULL DEFAULT ''"),
                    ("excluded_text", "TEXT NOT NULL DEFAULT ''"),
                    ("is_stale", "INTEGER NOT NULL DEFAULT 0"),
                    ("token_estimate", "INTEGER NOT NULL DEFAULT 0"),
                    ("ai_held_reason", "TEXT NOT NULL DEFAULT ''"),
                    ("is_latest_version", "INTEGER NOT NULL DEFAULT 1"),
                    ("is_deleted", "INTEGER NOT NULL DEFAULT 0"),
                    ("deleted_in_batch", "TEXT NOT NULL DEFAULT ''"),
                    ("needs_review", "INTEGER NOT NULL DEFAULT 0"),
                    ("needs_review_reason", "TEXT NOT NULL DEFAULT ''"),
                    ("override_reason", "TEXT NOT NULL DEFAULT ''"),
                    ("override_by_role", "TEXT NOT NULL DEFAULT ''"),
                    ("override_at", "TEXT NOT NULL DEFAULT ''"),
                    ("aspect_sentiments_json", "TEXT NOT NULL DEFAULT '{}'"),
                    ("predicted_themes_json", "TEXT NOT NULL DEFAULT '[]'"),
                    ("predicted_aspect_sentiments_json", "TEXT NOT NULL DEFAULT '{}'"),
                    ("adjudication_status", "TEXT NOT NULL DEFAULT 'resolved'"),
                ],
            )
            self._ensure_columns(
                conn,
                "reports",
                [
                    ("created_by", "TEXT NOT NULL DEFAULT ''"),
                    ("approved_by", "TEXT NOT NULL DEFAULT ''"),
                    ("approved_at", "TEXT NOT NULL DEFAULT ''"),
                    ("data_watermark_json", "TEXT NOT NULL DEFAULT '{}'"),
                    ("superseded_at", "TEXT NOT NULL DEFAULT ''"),
                    ("superseded_reason", "TEXT NOT NULL DEFAULT ''"),
                    ("structured_json", "TEXT NOT NULL DEFAULT '{}'"),
                ],
            )
            self._ensure_columns(
                conn,
                "action_proposals",
                [
                    ("outcome_note", "TEXT NOT NULL DEFAULT ''"),
                    ("completed_at", "TEXT NOT NULL DEFAULT ''"),
                    ("review_date", "TEXT NOT NULL DEFAULT ''"),
                    ("decision_reason", "TEXT NOT NULL DEFAULT ''"),
                    ("decided_by", "TEXT NOT NULL DEFAULT ''"),
                    ("decided_at", "TEXT NOT NULL DEFAULT ''"),
                ],
            )
            conn.executescript(
                """
                CREATE INDEX IF NOT EXISTS idx_items_rec_ver ON items(record_id, record_version);
                CREATE INDEX IF NOT EXISTS idx_items_active ON items(status, is_deleted, is_latest_version);
                CREATE INDEX IF NOT EXISTS idx_items_access ON items(access_label);
                CREATE INDEX IF NOT EXISTS idx_items_event_time ON items(event_time);
                CREATE INDEX IF NOT EXISTS idx_raw_rec ON raw_records(record_id, record_version);
                """
            )
            try:
                conn.execute(
                    """
                    CREATE UNIQUE INDEX IF NOT EXISTS uq_items_active_record
                    ON items(record_id, record_version) WHERE status = 'accepted' AND is_deleted = 0
                    """
                )
            except sqlite3.IntegrityError:
                # An older database already holds doubled records: keep it usable, imports are still serialised.
                logging.warning("Database has duplicated records; unique index uq_items_active_record not created.")

    @staticmethod
    def _ensure_columns(conn, table, columns):
        existing = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        for col_name, col_def in columns:
            if col_name not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")

    # ------------------------------------------------------------------
    # Authentication, Revocation & Audit (SEC 01, SEC 02, SEC 07)
    # ------------------------------------------------------------------
    def login(self, username, password):
        with self._connect() as conn:
            sess = authenticate_user(conn, username, password)
            if sess:
                record_audit(conn, sess["username"], sess["role"], "auth.login", "session", sess["token_hash"][:12], 200)
            else:
                record_audit(conn, (username or "unknown"), "anonymous", "auth.login_failed", "user", username or "", 401)
            return sess

    def demo_login(self, username):
        with self._connect() as conn:
            sess = authenticate_demo_user(conn, username)
            if sess:
                record_audit(conn, sess["username"], sess["role"], "auth.demo_login", "session", sess["token_hash"][:12], 200)
            else:
                record_audit(conn, (username or "unknown"), "anonymous", "auth.demo_login_failed", "user", username or "", 401)
            return sess

    def logout(self, raw_token):
        with self._connect() as conn:
            sess = resolve_session(conn, raw_token)
            count = revoke_session(conn, raw_token, reason="user_logout")
            if sess:
                record_audit(conn, sess["username"], sess["role"], "auth.logout", "session", sess["token_hash"][:12], 200)
            return count

    def resolve_session(self, raw_token):
        try:
            with self._connect() as conn:
                return resolve_session(conn, raw_token)
        except Exception:
            # SEC 02: Fail closed when access policy store is unavailable
            return None

    def revoke_user(self, username, reason="admin_revoked", deactivate_user=False, actor_username="admin", actor_role="admin"):
        with self._connect() as conn:
            revoked_count = revoke_user(conn, username, reason=reason, deactivate_user=deactivate_user)
            record_audit(
                conn,
                actor_username,
                actor_role,
                "auth.revoke_user",
                "user",
                username,
                200,
                {"revoked_sessions": revoked_count, "deactivate_user": bool(deactivate_user), "reason": reason},
            )
            return {"username": username, "revoked_sessions": revoked_count, "deactivated": bool(deactivate_user)}

    def reactivate_user(self, username, actor_username="admin", actor_role="admin"):
        with self._connect() as conn:
            updated = reactivate_user(conn, username)
            record_audit(conn, actor_username, actor_role, "auth.reactivate_user", "user", username, 200)
            return {"username": username, "reactivated": bool(updated)}

    def list_users(self):
        with self._connect() as conn:
            return list_users_with_sessions(conn)

    def create_user(self, username, password, role, display_name="", actor_username="admin", actor_role="admin"):
        with self._connect() as conn:
            user = create_user(conn, username, password, role, display_name=display_name)
            record_audit(conn, actor_username, actor_role, "auth.create_user", "user", user["username"], 201, {"role": user["role"]})
            return user

    def audit(self, actor_username, actor_role, action, target_type="", target_id="", status_code=200, detail=None):
        with self._connect() as conn:
            record_audit(conn, actor_username, actor_role, action, target_type, target_id, status_code, detail)

    def list_audit_logs(self, limit=100):
        with self._connect() as conn:
            return list_audit_logs(conn, limit=limit)

    # ------------------------------------------------------------------
    # Data Lifecycle, Tombstones & Automatic Report Invalidation (DAT 08, INS 05)
    # ------------------------------------------------------------------
    def _invalidate_active_reports(self, conn, event_type, reason, actor="system", record_id="", batch_id=""):
        now = _utc_now()
        active_rows = conn.execute(
            "SELECT id, status FROM reports WHERE status IN ('draft', 'under_review', 'approved')"
        ).fetchall()
        affected_ids = [r["id"] for r in active_rows]
        if affected_ids:
            placeholders = ",".join("?" for _ in affected_ids)
            conn.execute(
                f"""
                UPDATE reports
                SET status = 'superseded', superseded_at = ?, superseded_reason = ?, updated_at = ?
                WHERE id IN ({placeholders})
                """,
                [now, f"[{event_type}] {reason}", now, *affected_ids],
            )
        conn.execute(
            """
            INSERT INTO invalidation_events (created_at, event_type, record_id, batch_id, actor, affected_reports_json, detail)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (now, event_type, record_id or "", batch_id or "", actor or "system", json.dumps(affected_ids), reason or ""),
        )
        return affected_ids

    def _purge_expired_items(self, conn, expired_items):
        """SEC 06 retention: remove only the expired item versions.

        A newer version still inside the retention window must survive, so the record-wide purge
        runs only for records that have no item row left.
        """
        ids = [(r["id"],) for r in expired_items]
        versions = {(r["record_id"], r["record_version"]) for r in expired_items if r["record_id"]}
        conn.executemany("DELETE FROM items WHERE id = ?", ids)

        gone, surviving = set(), set()
        for rid in {rid for rid, _ in versions}:
            row = conn.execute("SELECT 1 FROM items WHERE record_id = ? LIMIT 1", (rid,)).fetchone()
            (surviving if row else gone).add(rid)

        self._purge_record_content(conn, gone)
        conn.executemany(
            """
            DELETE FROM raw_records
            WHERE record_id = ? AND record_version = ?
              AND NOT EXISTS (
                  SELECT 1 FROM items i
                  WHERE i.record_id = raw_records.record_id AND i.record_version = raw_records.record_version
              )
            """,
            [v for v in versions if v[0] in surviving],
        )
        # Embeddings are a rebuildable cache and report quotes carry no version, so both are cleared.
        self._purge_record_content(conn, surviving, derived_only=True)

    def _purge_record_content(self, conn, record_ids, derived_only=False):
        """Purge all content and derived fields for deleted record_ids across items, raw_records, embeddings, and reports.

        ``derived_only`` leaves items and raw_records alone and clears only embeddings and report quotes.
        """
        rid_set = {str(r).strip() for r in (record_ids or []) if str(r).strip()}
        if not rid_set:
            return {"items_purged": 0, "raw_deleted": 0, "embeddings_deleted": 0, "reports_scrubbed": 0}
        rids = sorted(rid_set)
        placeholders = ",".join("?" for _ in rids)

        items_purged = raw_deleted = 0
        if not derived_only:
            items_purged = conn.execute(
                f"""
            UPDATE items
            SET is_deleted = 1,
                customer_key = '',
                case_key = '',
                text = '',
                rating = '',
                product_id = '',
                site = '',
                case_status = '',
                thread_id = '',
                audience = '',
                is_forwarded = '',
                quoted_history_flag = '',
                question_id = '',
                rating_scale = '',
                content_hash = '',
                excluded_text = '',
                token_estimate = 0,
                ai_held_reason = '',
                themes_json = '[]',
                priority_flags_json = '[]',
                evidence_json = '[]',
                sentiment_hint = 'neutral',
                needs_review = 0,
                needs_review_reason = '',
                review_note = '',
                override_reason = '',
                aspect_sentiments_json = '{{}}',
                predicted_themes_json = '[]',
                predicted_aspect_sentiments_json = '{{}}'
            WHERE record_id IN ({placeholders})
            """,
                rids,
            ).rowcount
            raw_deleted = conn.execute(
                f"DELETE FROM raw_records WHERE record_id IN ({placeholders})", rids
            ).rowcount
        cur_emb = conn.execute(f"DELETE FROM feedback_embedding WHERE record_id IN ({placeholders})", rids)

        def _scrub_summary_obj(obj):
            changed = False
            if isinstance(obj, dict):
                rec_val = str(obj.get("record_id") or "").strip()
                if rec_val in rid_set:
                    for key in ("text", "quote", "paraphrase", "excerpt", "statement"):
                        if key in obj and obj[key] != DELETED_CONTENT_PLACEHOLDER:
                            obj[key] = DELETED_CONTENT_PLACEHOLDER
                            changed = True
                    for key in ("customer_key", "case_key"):
                        if key in obj and obj[key]:
                            obj[key] = ""
                            changed = True
                for val in obj.values():
                    if isinstance(val, (dict, list)) and _scrub_summary_obj(val):
                        changed = True
            elif isinstance(obj, list):
                for entry in obj:
                    if isinstance(entry, (dict, list)) and _scrub_summary_obj(entry):
                        changed = True
            return changed

        reports_scrubbed = 0
        for rep in conn.execute("SELECT id, citations_json, structured_json, summary_json FROM reports").fetchall():
            cit_changed = False
            citations = json.loads(rep["citations_json"] or "[]")
            if isinstance(citations, list):
                for c in citations:
                    if isinstance(c, dict) and str(c.get("record_id") or "").strip() in rid_set:
                        c["text"] = DELETED_CONTENT_PLACEHOLDER
                        c["customer_key"] = ""
                        c["case_key"] = ""
                        c["themes"] = []
                        c["priority_flags"] = []
                        c["quote_redacted"] = True
                        cit_changed = True

            str_changed = False
            structured = json.loads(rep["structured_json"] or "{}")
            if isinstance(structured, dict):
                for claim in structured.get("customer_allegations") or []:
                    if not isinstance(claim, dict):
                        continue
                    for sp in (claim.get("evidence_spans") or []) + (claim.get("counter_examples") or []):
                        if isinstance(sp, dict) and str(sp.get("record_id") or "").strip() in rid_set:
                            sp["quote"] = DELETED_CONTENT_PLACEHOLDER
                            sp["paraphrase"] = DELETED_CONTENT_PLACEHOLDER
                            sp["exact_span_verified"] = False
                            sp["quote_redacted"] = True
                            str_changed = True
                for p in structured.get("priority_issue_list") or []:
                    if isinstance(p, dict) and str(p.get("record_id") or "").strip() in rid_set:
                        p["quote"] = DELETED_CONTENT_PLACEHOLDER
                        p["paraphrase"] = DELETED_CONTENT_PLACEHOLDER
                        p["priority_flags"] = []
                        p["quote_redacted"] = True
                        str_changed = True
                for cl in structured.get("claims") or []:
                    if isinstance(cl, dict) and (
                        str(cl.get("record_id") or "").strip() in rid_set
                        or str(cl.get("evidence_ref") or "").strip() in rid_set
                    ):
                        if "text" in cl:
                            cl["text"] = DELETED_CONTENT_PLACEHOLDER
                        if "statement" in cl:
                            cl["statement"] = DELETED_CONTENT_PLACEHOLDER
                        str_changed = True

            summary_obj = json.loads(rep["summary_json"] or "{}")
            sum_changed = _scrub_summary_obj(summary_obj)

            if cit_changed or str_changed or sum_changed:
                conn.execute(
                    "UPDATE reports SET citations_json = ?, structured_json = ?, summary_json = ? WHERE id = ?",
                    (
                        json.dumps(citations, ensure_ascii=False),
                        json.dumps(structured, ensure_ascii=False),
                        json.dumps(summary_obj, ensure_ascii=False),
                        rep["id"],
                    ),
                )
                reports_scrubbed += 1

        return {
            "items_purged": items_purged,
            "raw_deleted": raw_deleted,
            "embeddings_deleted": cur_emb.rowcount,
            "reports_scrubbed": reports_scrubbed,
        }

    def apply_tombstones(self, record_ids, reason="", actor="admin", batch_id=""):
        if not isinstance(record_ids, list) or not record_ids:
            raise ValueError("record_ids phải là danh sách không rỗng.")
        cleaned = [str(rid).strip() for rid in record_ids if str(rid).strip()]
        if not cleaned:
            raise ValueError("Không có record_id hợp lệ.")
        now = _utc_now()
        reason_clean = (reason or "explicit_deletion_tombstone").strip()
        deleted_items_count = 0
        with self._connect() as conn:
            for rid in cleaned:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO deletion_ledger (record_id, deleted_at, deleted_by, batch_id, reason)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (rid, now, actor, batch_id, reason_clean),
                )
                cur = conn.execute(
                    """
                    UPDATE items
                    SET is_deleted = 1, deleted_in_batch = ?
                    WHERE record_id = ? AND is_deleted = 0
                    """,
                    (batch_id or f"TOMB-{now[:10]}", rid),
                )
                deleted_items_count += cur.rowcount

            self._purge_record_content(conn, cleaned)

            affected_reports = self._invalidate_active_reports(
                conn,
                "DELETION_TOMBSTONE",
                f"Xóa {len(cleaned)} bản ghi ({', '.join(cleaned[:5])}): {reason_clean}",
                actor=actor,
                record_id=",".join(cleaned[:10]),
                batch_id=batch_id,
            )
            record_audit(
                conn,
                actor,
                "reviewer/admin",
                "data.tombstone",
                "record",
                ",".join(cleaned[:5]),
                200,
                {"deleted_records": cleaned, "deleted_items": deleted_items_count, "superseded_reports": affected_reports},
            )
        return {
            "tombstoned_record_ids": cleaned,
            "deleted_items": deleted_items_count,
            "superseded_reports": affected_reports,
        }

    def list_invalidations(self, limit=100):
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM invalidation_events ORDER BY id DESC LIMIT ?",
                (max(1, min(500, int(limit))),),
            ).fetchall()
        return [
            {
                "id": r["id"],
                "created_at": r["created_at"],
                "event_type": r["event_type"],
                "record_id": r["record_id"],
                "batch_id": r["batch_id"],
                "actor": r["actor"],
                "affected_reports": json.loads(r["affected_reports_json"] or "[]"),
                "detail": r["detail"],
            }
            for r in rows
        ]

    # Chỉ coi là dữ liệu giả khi cả mã lẫn nguồn đều do bộ tạo dữ liệu giả đặt; phản hồi thật tình cờ
    # có mã bắt đầu bằng SIM_ thì không bị đụng tới.
    _SIMULATED_SQL = (
        f"substr(record_id, 1, {len(SIM_RECORD_PREFIX)}) = '{SIM_RECORD_PREFIX}' "
        f"AND substr(source_system, 1, {len(SIM_SOURCE_TAG)}) = '{SIM_SOURCE_TAG}'"
    )

    def count_simulated_records(self):
        with self._connect() as conn:
            return conn.execute(
                f"SELECT COUNT(DISTINCT record_id) FROM items WHERE is_deleted = 0 AND {self._SIMULATED_SQL}"
            ).fetchone()[0]

    def delete_simulated_data(self, actor="admin", role="admin"):
        """Xóa hẳn mọi phản hồi giả cùng dấu vết của chúng; dữ liệu khác giữ nguyên."""
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT id, record_id, record_version, batch_id FROM items WHERE {self._SIMULATED_SQL}"
            ).fetchall()
            if not rows:
                return {"deleted_records": 0, "superseded_reports": []}
            item_ids = [(r["id"],) for r in rows]
            now = _utc_now()
            touched = {
                g["group_id"]
                for (iid,) in item_ids
                for g in conn.execute("SELECT group_id FROM feedback_group_members WHERE item_id = ?", (iid,))
            }
            conn.executemany("DELETE FROM feedback_group_members WHERE item_id = ?", item_ids)
            conn.executemany(
                """
                UPDATE feedback_groups
                SET status = 'reversed', reversed_at = ?, reversed_by = ?, reverse_reason = 'Đã xóa dữ liệu giả'
                WHERE group_id = ? AND status = 'active'
                  AND (SELECT COUNT(*) FROM feedback_group_members m WHERE m.group_id = feedback_groups.group_id) < 2
                """,
                [(now, actor, gid) for gid in touched],
            )
            self._purge_expired_items(conn, rows)
            # Lô chỉ chứa dữ liệu giả thì bỏ luôn; lô có lẫn phản hồi khác được giữ lại.
            conn.executemany(
                "DELETE FROM batches WHERE batch_id = ? AND NOT EXISTS (SELECT 1 FROM items i WHERE i.batch_id = batches.batch_id)",
                [(b,) for b in {r["batch_id"] for r in rows}],
            )
            conn.execute(
                "DELETE FROM batches WHERE substr(source_name, 1, ?) = ? "
                "AND NOT EXISTS (SELECT 1 FROM items i WHERE i.batch_id = batches.batch_id)",
                (len(SIM_FILE_PREFIX), SIM_FILE_PREFIX),
            )
            deleted = len({r["record_id"] for r in rows})
            affected = self._invalidate_active_reports(
                conn, "SIMULATION_CLEANUP", f"Xóa {deleted} phản hồi giả", actor=actor
            )
            record_audit(
                conn, actor, role, "sim.delete", "simulation", "all", 200,
                {"deleted_records": deleted, "superseded_reports": affected},
            )
        return {"deleted_records": deleted, "superseded_reports": affected}

    def reset(self, actor_username="admin", actor_role="admin"):
        """Delete all working data. The deletion ledger stays: erased feedback must not come back later."""
        with self._connect() as conn:
            conn.execute("DELETE FROM items")
            conn.execute("DELETE FROM batches")
            conn.execute("DELETE FROM reports")
            conn.execute("DELETE FROM action_proposals")
            conn.execute("DELETE FROM raw_records")
            conn.execute("DELETE FROM invalidation_events")
            conn.execute("DELETE FROM feedback_group_members")
            conn.execute("DELETE FROM feedback_groups")
            record_audit(conn, actor_username, actor_role, "workspace.reset", "workspace", "all", 200)

    # ------------------------------------------------------------------
    # Duplicate Forwarding vs Recurrence Grouping (DAT 05)
    # ------------------------------------------------------------------
    def suggest_duplicate_groups(self, role="analyst"):
        """DAT 05: Suggest candidate forwarded/repeated groups without auto-merging."""
        items = self.list_items(status="accepted", role=role)
        buckets = {}
        for item in items:
            raw_txt = (item.get("text") or "").strip().lower()
            norm_txt = raw_txt
            for prefix in ("fwd:", "fw:", "re:"):
                if norm_txt.startswith(prefix):
                    norm_txt = norm_txt[len(prefix):].strip()
            thread_id = (item.get("thread_id") or "").strip()
            if thread_id:
                key = f"thread:{thread_id}"
                reason = f"Cùng thread_id ({thread_id})"
            elif len(norm_txt) >= 12:
                key = f"text:{norm_txt[:120]}"
                reason = "Nội dung lặp lại hoặc chuyển tiếp tương đồng"
            else:
                continue
            buckets.setdefault(key, {"reason": reason, "items": []})["items"].append(item)

        suggestions = []
        for key, entry in buckets.items():
            if len(entry["items"]) >= 2:
                suggestions.append({
                    # The key holds feedback text or a thread id, so only its fingerprint leaves the server.
                    "suggestion_key": f"{key.split(':', 1)[0]}:{hashlib.sha256(key.encode('utf-8')).hexdigest()[:16]}",
                    "suggested_type": "forwarded_duplicate"
                    if any(str(i.get("is_forwarded") or "").lower() == "true" or (i.get("text") or "").lower().startswith(("fwd:", "fw:")) for i in entry["items"])
                    else "repeated_copy",
                    "reason": entry["reason"] if _can_view_restricted(role) or key.startswith("text:") else "Cùng một chuỗi thư",
                    "member_item_ids": [i["id"] for i in entry["items"]],
                    "member_record_ids": [i["record_id"] for i in entry["items"]],
                    "count": len(entry["items"]),
                })
        return suggestions

    def create_group(self, item_ids, group_type="forwarded_duplicate", reason="", actor="reviewer", role="reviewer"):
        valid_types = {"forwarded_duplicate", "repeated_copy", "same_issue_reviewed"}
        gtype = (group_type or "forwarded_duplicate").strip().lower()
        if gtype not in valid_types:
            raise ValueError(f"Loại gom nhóm không hợp lệ: {group_type}")
        if not isinstance(item_ids, list) or len(item_ids) < 2:
            raise ValueError("Cần ít nhất 2 bản ghi để tạo nhóm (DAT 05).")
        unique_ids = sorted({int(x) for x in item_ids})
        if len(unique_ids) < 2:
            raise ValueError("Cần ít nhất 2 item_id phân biệt.")
        reason_clean = (reason or "").strip()
        if not reason_clean:
            raise ValueError("Bắt buộc ghi lý do gom nhóm (DAT 05).")

        now = _utc_now()
        group_id = f"GRP-{uuid.uuid4().hex[:8].upper()}"
        with self._connect() as conn:
            placeholders = ",".join("?" for _ in unique_ids)
            found = conn.execute(
                f"SELECT id, record_id FROM items WHERE id IN ({placeholders}) AND is_deleted = 0",
                unique_ids,
            ).fetchall()
            if len(found) != len(unique_ids):
                raise KeyError("Một hoặc nhiều item_id không tồn tại hoặc đã bị xóa.")
            conn.execute(
                """
                INSERT INTO feedback_groups (
                    group_id, group_type, method, policy_version, reason, status,
                    created_by, created_at, reversed_at, reversed_by, reverse_reason
                ) VALUES (?, ?, 'staff_reviewed', 'grouping-v1.0', ?, 'active', ?, ?, '', '', '')
                """,
                (group_id, gtype, reason_clean, actor, now),
            )
            for iid in unique_ids:
                conn.execute(
                    "INSERT INTO feedback_group_members (group_id, item_id, added_at) VALUES (?, ?, ?)",
                    (group_id, iid, now),
                )
            affected_reports = self._invalidate_active_reports(
                conn,
                "GROUPING_CHANGE",
                f"Tạo nhóm {group_id} ({gtype}, {len(unique_ids)} bản ghi): {reason_clean}",
                actor=actor,
            )
            record_audit(
                conn, actor, role, "group.create", "group", group_id, 201,
                {"group_type": gtype, "member_item_ids": unique_ids, "superseded_reports": affected_reports},
            )
        return self.get_group(group_id)

    def reverse_group(self, group_id, reason="", actor="reviewer", role="reviewer"):
        reason_clean = (reason or "").strip() or "staff_reversed_grouping"
        now = _utc_now()
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM feedback_groups WHERE group_id = ?", (group_id,)).fetchone()
            if not row:
                raise KeyError(f"Không tìm thấy nhóm {group_id}")
            if row["status"] == "reversed":
                raise ValueError(f"Nhóm {group_id} đã được tách/hoàn tác trước đó.")
            conn.execute(
                """
                UPDATE feedback_groups
                SET status = 'reversed', reversed_at = ?, reversed_by = ?, reverse_reason = ?
                WHERE group_id = ?
                """,
                (now, actor, reason_clean, group_id),
            )
            affected_reports = self._invalidate_active_reports(
                conn,
                "GROUPING_REVERSAL",
                f"Hoàn tác nhóm {group_id}: {reason_clean}",
                actor=actor,
            )
            record_audit(
                conn, actor, role, "group.reverse", "group", group_id, 200,
                {"reason": reason_clean, "superseded_reports": affected_reports},
            )
        return self.get_group(group_id)

    def get_group(self, group_id, role="admin"):
        """Roles without case access get no customer or case keys, and no restricted members."""
        privileged = _can_view_restricted(role)
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM feedback_groups WHERE group_id = ?", (group_id,)).fetchone()
            if not row:
                raise KeyError(f"Không tìm thấy nhóm {group_id}")
            members = conn.execute(
                """
                SELECT m.item_id, m.added_at, i.record_id, i.case_key, i.customer_key, i.access_label
                FROM feedback_group_members m
                LEFT JOIN items i ON i.id = m.item_id
                WHERE m.group_id = ?
                ORDER BY m.item_id ASC
                """,
                (group_id,),
            ).fetchall()
        members = [dict(m) for m in members]
        if not privileged:
            members = [m for m in members if (m["access_label"] or "").strip().lower() != "restricted"]
            for m in members:
                for key in ("customer_key", "case_key"):
                    m[key] = "[REDACTED]" if known_key(m[key]) else ""
        for m in members:
            del m["access_label"]
        return {
            **dict(row),
            **({} if privileged else {"reason": mask_pii(row["reason"])}),
            "members": members,
            "member_item_ids": [m["item_id"] for m in members],
        }

    def list_groups(self, include_reversed=False, role="admin"):
        with self._connect() as conn:
            sql = "SELECT group_id FROM feedback_groups"
            if not include_reversed:
                sql += " WHERE status = 'active'"
            sql += " ORDER BY created_at DESC, rowid DESC"
            ids = [r["group_id"] for r in conn.execute(sql).fetchall()]
        return [self.get_group(gid, role=role) for gid in ids]

    # ------------------------------------------------------------------
    # Controlled Intake (DAT 01-08)
    # ------------------------------------------------------------------
    def accounts_with_default_password(self):
        with self._connect() as conn:
            return accounts_with_default_password(conn)

    def _analyze_for_ingest(self, row):
        clean_text = strip_quoted_history(row.get("text") or "")[0]
        analysis = analyze_with_ai_fallback(clean_text, config_dir=self.config_dir)
        if (
            analysis["themes"]
            and not analysis.get("needs_review")
            and not analysis["priority_flags"]
            and _is_random_check((row.get("record_id") or "").strip())
        ):
            analysis["needs_review"], analysis["needs_review_reason"] = True, "random_check"
        return analysis

    def _scan_quarantined_for_ingest(self, row):
        raw_text = normalize_text(row.get("text"))
        return scan_priority_only(raw_text, config_dir=self.config_dir) if raw_text else ([], [])

    def _precompute_ingest(self, manifest):
        """Do the slow text analysis before the write lock is taken, keyed by id(row).

        Rows already stored are left out: they end up as duplicates and need no analysis. If another
        import changes that in the meantime, the write phase computes the few missing results itself.
        """
        with self._connect() as conn:
            new_rows = [
                row for row in manifest.accepted_rows
                if not conn.execute(
                    """
                    SELECT 1 FROM items
                    WHERE record_id = ? AND record_version = ? AND status = 'accepted' AND is_deleted = 0
                    """,
                    ((row.get("record_id") or "").strip(), (row.get("record_version") or "").strip()),
                ).fetchone()
            ]
        return (
            {id(row): self._analyze_for_ingest(row) for row in new_rows},
            {id(row): self._scan_quarantined_for_ingest(row) for row in manifest.quarantined_rows},
        )

    def ingest_rows(self, rows, schema_name, source_name="manual", tombstones=None, actor="system"):
        manifest = validate_rows(rows, schema_name)
        analyses, priority_scans = self._precompute_ingest(manifest)
        batch_id = f"B-{uuid.uuid4().hex[:8]}"
        created_at = _utc_now()

        final_accepted_rows = []
        final_quarantined_rows = list(manifest.quarantined_rows)
        cross_batch_duplicates = 0
        stale_count = 0
        source_corrections = []

        with self._connect() as conn:
            # Take the write lock before looking for duplicates, so two imports of one file cannot both see "new".
            conn.execute("BEGIN IMMEDIATE")
            tombstone_set = {
                r["record_id"]
                for r in conn.execute("SELECT record_id FROM deletion_ledger").fetchall()
            }

            # 1. Process explicit tombstones declared in this batch first
            if tombstones:
                tombstone_cleaned = []
                for rid in tombstones:
                    rid_clean = str(rid or "").strip()
                    if not rid_clean:
                        continue
                    tombstone_cleaned.append(rid_clean)
                    tombstone_set.add(rid_clean)
                    conn.execute(
                        """
                        INSERT OR REPLACE INTO deletion_ledger (record_id, deleted_at, deleted_by, batch_id, reason)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (rid_clean, created_at, actor, batch_id, "batch_tombstone"),
                    )
                    conn.execute(
                        "UPDATE items SET is_deleted = 1, deleted_in_batch = ? WHERE record_id = ? AND is_deleted = 0",
                        (batch_id, rid_clean),
                    )
                self._purge_record_content(conn, tombstone_cleaned)
                self._invalidate_active_reports(
                    conn,
                    "DELETION_TOMBSTONE",
                    f"Batch {batch_id} khai báo xóa {len(tombstones)} bản ghi",
                    actor=actor,
                    batch_id=batch_id,
                )

            # 2. Cross-batch idempotency, late-file version check & tombstone guard on accepted rows
            for row in manifest.accepted_rows:
                rid = (row.get("record_id") or "").strip()
                rver = (row.get("record_version") or "").strip()
                chash = compute_content_hash(row)

                if rid in tombstone_set:
                    manifest.accepted -= 1
                    manifest.quarantined += 1
                    manifest.reasons["tombstoned_record"] = manifest.reasons.get("tombstoned_record", 0) + 1
                    final_quarantined_rows.append({**row, "_reason": "tombstoned_record"})
                    continue

                same_ver = conn.execute(
                    """
                    SELECT id, content_hash FROM items
                    WHERE record_id = ? AND record_version = ? AND status = 'accepted' AND is_deleted = 0
                    LIMIT 1
                    """,
                    (rid, rver),
                ).fetchone()
                if same_ver:
                    if same_ver["content_hash"] == chash or not same_ver["content_hash"]:
                        manifest.accepted -= 1
                        manifest.duplicate_retries += 1
                        cross_batch_duplicates += 1
                    else:
                        manifest.accepted -= 1
                        manifest.quarantined += 1
                        manifest.reasons["conflicting_duplicate_key"] = (
                            manifest.reasons.get("conflicting_duplicate_key", 0) + 1
                        )
                        final_quarantined_rows.append({**row, "_reason": "conflicting_duplicate_key"})
                    continue

                existing_versions = conn.execute(
                    """
                    SELECT id, record_version FROM items
                    WHERE record_id = ? AND +status = 'accepted' AND +is_deleted = 0 AND +is_latest_version = 1
                    """,
                    (rid,),
                ).fetchall()
                if existing_versions:
                    incoming_v = parse_version_tuple(rver)
                    latest_existing = max(existing_versions, key=lambda r: parse_version_tuple(r["record_version"]))
                    latest_v = parse_version_tuple(latest_existing["record_version"])
                    if incoming_v < latest_v:
                        manifest.accepted -= 1
                        manifest.quarantined += 1
                        manifest.reasons["stale_version_late_file"] = (
                            manifest.reasons.get("stale_version_late_file", 0) + 1
                        )
                        final_quarantined_rows.append({**row, "_reason": "stale_version_late_file"})
                        continue
                    elif incoming_v > latest_v:
                        conn.execute(
                            "UPDATE items SET is_latest_version = 0 WHERE record_id = ? AND is_latest_version = 1",
                            (rid,),
                        )
                        source_corrections.append((rid, latest_existing["record_version"], rver))

                final_accepted_rows.append((row, chash))

            # 3. Record batch manifest ledger
            # First compute stale count on accepted rows
            for row, _ in final_accepted_rows:
                imp_time = (row.get("import_time") or "").strip() or created_at
                ext_time = (row.get("extraction_time") or "").strip()
                if is_stale_extraction(ext_time, imp_time):
                    stale_count += 1

            conn.execute(
                """
                INSERT INTO batches (
                    batch_id, created_at, source_name, schema_name,
                    received, accepted, quarantined, duplicate_retries,
                    unknown_date, unanalyzed, stale_count, reasons_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    batch_id,
                    created_at,
                    source_name,
                    schema_name,
                    manifest.received,
                    manifest.accepted,
                    manifest.quarantined,
                    manifest.duplicate_retries,
                    manifest.unknown_date,
                    manifest.unanalyzed,
                    stale_count,
                    json.dumps(manifest.reasons, ensure_ascii=False),
                ),
            )

            # 4. Append-only raw_records + insert accepted items
            for row, chash in final_accepted_rows:
                raw_text = row.get("text") or ""
                clean_text, excluded_text, quote_ver = strip_quoted_history(raw_text)
                imp_time = (row.get("import_time") or "").strip() or created_at
                ext_time = (row.get("extraction_time") or "").strip()
                stale_flag = 1 if is_stale_extraction(ext_time, imp_time) else 0

                conn.execute(
                    """
                    INSERT INTO raw_records (
                        batch_id, record_id, record_version, schema_name,
                        raw_text, excluded_text, quote_strip_version,
                        raw_row_json, content_hash, received_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        batch_id,
                        (row.get("record_id") or "").strip(),
                        (row.get("record_version") or "").strip(),
                        schema_name,
                        raw_text,
                        excluded_text,
                        quote_ver,
                        json.dumps(row, ensure_ascii=False),
                        chash,
                        created_at,
                    ),
                )

                analysis = analyses.get(id(row)) or self._analyze_for_ingest(row)
                conn.execute(
                    """
                    INSERT INTO items (
                        batch_id, record_id, record_version, schema_name,
                        source_system, event_time, extraction_time, import_time,
                        channel, author_role, customer_key, case_key,
                        text, rating, access_label,
                        product_id, site, case_status, thread_id, audience,
                        is_forwarded, quoted_history_flag, question_id, rating_scale,
                        content_hash, excluded_text, is_stale, token_estimate, ai_held_reason,
                        is_latest_version, is_deleted, deleted_in_batch,
                        status, quarantine_reason, themes_json,
                        priority_flags_json, evidence_json, sentiment_hint,
                        needs_review, needs_review_reason,
                        review_status, aspect_sentiments_json,
                        predicted_themes_json, predicted_aspect_sentiments_json
                    ) VALUES (
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                    )
                    """,
                    (
                        batch_id,
                        (row.get("record_id") or "").strip(),
                        (row.get("record_version") or "").strip(),
                        schema_name,
                        (row.get("source_system") or "").strip(),
                        (row.get("event_time") or "").strip(),
                        ext_time,
                        imp_time,
                        (row.get("channel") or "").strip(),
                        (row.get("author_role") or "unknown").strip() or "unknown",
                        (row.get("customer_key") or "").strip(),
                        (row.get("case_key") or "").strip(),
                        clean_text,
                        (row.get("rating") or "").strip(),
                        (row.get("access_label") or "").strip(),
                        (row.get("product_id") or "").strip(),
                        (row.get("site") or "").strip(),
                        (row.get("case_status") or "").strip(),
                        (row.get("thread_id") or "").strip(),
                        (row.get("audience") or "").strip(),
                        str(row.get("is_forwarded") or "").strip(),
                        str(row.get("quoted_history_flag") or ("true" if excluded_text else "")).strip(),
                        (row.get("question_id") or "").strip(),
                        (row.get("rating_scale") or "").strip(),
                        chash,
                        excluded_text,
                        stale_flag,
                        int(analysis.get("token_estimate") or estimate_tokens(clean_text)),
                        analysis.get("ai_held_reason") or "",
                        1,
                        0,
                        "",
                        "accepted",
                        "",
                        json.dumps(analysis["themes"], ensure_ascii=False),
                        json.dumps(analysis["priority_flags"], ensure_ascii=False),
                        json.dumps(analysis["evidence"], ensure_ascii=False),
                        analysis["sentiment_hint"],
                        1 if analysis.get("needs_review") else 0,
                        analysis.get("needs_review_reason") or "",
                        "pending",
                        json.dumps(analysis.get("aspect_sentiments") or {}, ensure_ascii=False),
                        json.dumps(analysis["themes"], ensure_ascii=False),
                        json.dumps(analysis.get("aspect_sentiments") or {}, ensure_ascii=False),
                    ),
                )

            # 5. Insert quarantined rows (DAT 03: STILL run deterministic priority scan on parseable text!)
            for row in final_quarantined_rows:
                rid_q = (row.get("record_id") or "").strip()
                rver_q = (row.get("record_version") or "").strip()
                reason_q = row.get("_reason") or "unknown"
                if reason_q == "tombstoned_record" or (rid_q and rid_q in tombstone_set):
                    # DAT 08 / SEC 06: Re-ingesting a tombstoned record_id is quarantined WITHOUT storing any content.
                    conn.execute(
                        """
                        INSERT INTO items (
                            batch_id, record_id, record_version, schema_name,
                            source_system, event_time, extraction_time, import_time,
                            channel, author_role, customer_key, case_key,
                            text, rating, access_label,
                            content_hash, excluded_text, is_stale, token_estimate, ai_held_reason,
                            is_latest_version, is_deleted, deleted_in_batch,
                            status, quarantine_reason, themes_json,
                            priority_flags_json, evidence_json, sentiment_hint,
                            needs_review, needs_review_reason, review_status
                        ) VALUES (
                            ?, ?, ?, ?, '', '', '', ?, '', '', '', '',
                            '', '', '', '', '', 0, 0, '',
                            0, 1, ?, 'quarantined', ?, '[]', '[]', '[]', 'neutral', 0, ?, 'pending'
                        )
                        """,
                        (
                            batch_id,
                            rid_q,
                            rver_q,
                            schema_name,
                            created_at,
                            batch_id,
                            reason_q,
                            reason_q,
                        ),
                    )
                    continue
                raw_text = row.get("text") or ""
                p_flags, p_evidence = priority_scans.get(id(row)) or self._scan_quarantined_for_ingest(row)
                chash = compute_content_hash(row)
                conn.execute(
                    """
                    INSERT INTO raw_records (
                        batch_id, record_id, record_version, schema_name,
                        raw_text, excluded_text, quote_strip_version,
                        raw_row_json, content_hash, received_at
                    ) VALUES (?, ?, ?, ?, ?, '', '', ?, ?, ?)
                    """,
                    (
                        batch_id,
                        (row.get("record_id") or "").strip(),
                        (row.get("record_version") or "").strip(),
                        schema_name,
                        raw_text,
                        json.dumps({k: v for k, v in row.items() if k != "_reason"}, ensure_ascii=False),
                        chash,
                        created_at,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO items (
                        batch_id, record_id, record_version, schema_name,
                        source_system, event_time, extraction_time, import_time,
                        channel, author_role, customer_key, case_key,
                        text, rating, access_label,
                        product_id, site, case_status, thread_id, audience,
                        is_forwarded, quoted_history_flag, question_id, rating_scale,
                        content_hash, excluded_text, is_stale, token_estimate, ai_held_reason,
                        is_latest_version, is_deleted, deleted_in_batch,
                        status, quarantine_reason, themes_json,
                        priority_flags_json, evidence_json, sentiment_hint,
                        needs_review, needs_review_reason, review_status
                    ) VALUES (
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?, '', 1, 0, '',
                        'quarantined', ?, '[]', ?, ?, 'neutral', 1, ?, 'pending'
                    )
                    """,
                    (
                        batch_id,
                        (row.get("record_id") or "").strip(),
                        (row.get("record_version") or "").strip(),
                        schema_name,
                        (row.get("source_system") or "").strip(),
                        (row.get("event_time") or "").strip(),
                        (row.get("extraction_time") or "").strip(),
                        (row.get("import_time") or "").strip() or created_at,
                        (row.get("channel") or "").strip(),
                        (row.get("author_role") or "").strip(),
                        (row.get("customer_key") or "").strip(),
                        (row.get("case_key") or "").strip(),
                        normalize_text(raw_text),  # same form as the scan above, so its evidence offsets fit
                        (row.get("rating") or "").strip(),
                        (row.get("access_label") or "").strip(),
                        (row.get("product_id") or "").strip(),
                        (row.get("site") or "").strip(),
                        (row.get("case_status") or "").strip(),
                        (row.get("thread_id") or "").strip(),
                        (row.get("audience") or "").strip(),
                        str(row.get("is_forwarded") or "").strip(),
                        str(row.get("quoted_history_flag") or "").strip(),
                        (row.get("question_id") or "").strip(),
                        (row.get("rating_scale") or "").strip(),
                        chash,
                        estimate_tokens(raw_text),
                        row.get("_reason") or "unknown",
                        json.dumps(p_flags, ensure_ascii=False),
                        json.dumps(p_evidence, ensure_ascii=False),
                        row.get("_reason") or "quarantined",
                    ),
                )

            if source_corrections:
                self._invalidate_active_reports(
                    conn,
                    "SOURCE_CORRECTION",
                    f"Cập nhật phiên bản mới cho {len(source_corrections)} bản ghi (batch {batch_id})",
                    actor=actor,
                    record_id=",".join(c[0] for c in source_corrections[:10]),
                    batch_id=batch_id,
                )

        manifest.accepted_rows = [r for r, _ in final_accepted_rows]
        manifest.quarantined_rows = final_quarantined_rows

        with self._connect() as conn:
            created_rows = [
                self._serialize_item(r, role="admin")
                for r in conn.execute(
                    "SELECT * FROM items WHERE batch_id = ? ORDER BY id ASC",
                    (batch_id,),
                ).fetchall()
            ]

        summary_dict = manifest.summary()
        summary_dict["cross_batch_duplicates"] = cross_batch_duplicates
        summary_dict["stale_count"] = stale_count
        summary_dict["source_corrections"] = len(source_corrections)

        return {
            "batch_id": batch_id,
            "manifest": summary_dict,
            "reconciled": manifest.reconcile(),
            "units": count_units(manifest.accepted_rows),
            "created_items": created_rows,
        }

    def ingest_csv_text(self, csv_text, schema_name, source_name="upload.csv", tombstones=None, actor="system"):
        if schema_name not in SCHEMAS:
            raise ValueError(f"Schema không hợp lệ: {schema_name}")
        return self.ingest_rows(read_csv_rows(csv_text, schema_name), schema_name, source_name=source_name, tombstones=tombstones, actor=actor)

    def record_exists(self, record_id):
        """Any stored version counts, deleted ones too."""
        with self._connect() as conn:
            return conn.execute(
                "SELECT 1 FROM items WHERE record_id = ? UNION SELECT 1 FROM deletion_ledger WHERE record_id = ? LIMIT 1",
                (record_id, record_id),
            ).fetchone() is not None

    def ingest_single_feedback(self, payload, source_name="web_form", actor="system"):
        schema_name = (payload.get("schema") or "service_case_feedback").strip()
        if schema_name not in SCHEMAS:
            raise ValueError(f"Schema không hợp lệ: {schema_name}")

        now = _utc_now()
        record_id = (payload.get("record_id") or f"WEB-{uuid.uuid4().hex[:6].upper()}").strip()
        row = {col: "" for col in SCHEMAS[schema_name]}
        row.update({
            "record_id": record_id,
            "record_version": str(payload.get("record_version") or "1").strip(),
            "source_system": (payload.get("source_system") or source_name).strip(),
            "event_time": (payload.get("event_time") or "").strip(),
            "extraction_time": (payload.get("extraction_time") or now).strip(),
            "import_time": now,
            "channel": (payload.get("channel") or "web").strip(),
            "author_role": (payload.get("author_role") or "customer").strip(),
            "customer_key": (payload.get("customer_key") or "").strip(),
            "case_key": (payload.get("case_key") or "").strip(),
            "text": payload.get("text") or "",
            "access_label": (payload.get("access_label") or "internal").strip(),
        })
        if schema_name == "survey_response":
            row["question_id"] = (payload.get("question_id") or "Q1").strip()
            row["rating"] = str(payload.get("rating") if payload.get("rating") is not None else "").strip()
            row["rating_scale"] = (payload.get("rating_scale") or "0-10").strip()
        elif schema_name == "service_case_feedback":
            row["product_id"] = (payload.get("product_id") or "").strip()
            row["site"] = (payload.get("site") or "").strip()
            row["case_status"] = (payload.get("case_status") or "open").strip()
        elif schema_name == "curated_correspondence":
            row["thread_id"] = (payload.get("thread_id") or "").strip()
            row["audience"] = (payload.get("audience") or "").strip()
            row["is_forwarded"] = str(payload.get("is_forwarded") or "").strip()
            row["quoted_history_flag"] = str(payload.get("quoted_history_flag") or "").strip()

        return self.ingest_rows([row], schema_name, source_name=source_name, actor=actor)

    def load_sample_data(self, sample_dir=None, actor="system"):
        base = Path(sample_dir) if sample_dir else DEFAULT_SAMPLE_DIR
        results = []
        mapping = [
            ("service_case_feedback.csv", "service_case_feedback"),
            ("survey_response.csv", "survey_response"),
            ("curated_correspondence.csv", "curated_correspondence"),
        ]
        for filename, schema_name in mapping:
            path = base / filename
            if path.exists():
                csv_text = path.read_text(encoding="utf-8-sig")
                results.append(self.ingest_csv_text(csv_text, schema_name, source_name=filename, actor=actor))
        return results

    def _serialize_item(self, row, role="admin"):
        allow_case_preview = _can_view_restricted(role)
        raw_text = row["text"]
        evidence = json.loads(row["evidence_json"])
        if not allow_case_preview:
            display_text = mask_pii(raw_text)
            customer_key = "[REDACTED]" if known_key(row["customer_key"]) else ""
            case_key = "[REDACTED]" if known_key(row["case_key"]) else ""
            evidence = [{**e, "quote": mask_pii(e.get("quote") or "")} for e in evidence]
        else:
            display_text = raw_text
            customer_key = row["customer_key"]
            case_key = row["case_key"]

        return {
            "id": row["id"],
            "batch_id": row["batch_id"],
            "record_id": row["record_id"],
            "record_version": row["record_version"],
            "schema_name": row["schema_name"],
            "source_system": row["source_system"],
            "event_time": row["event_time"],
            "extraction_time": row["extraction_time"],
            "import_time": row["import_time"],
            "channel": row["channel"],
            "author_role": row["author_role"],
            "customer_key": customer_key,
            "case_key": case_key,
            "text": display_text,
            "rating": row["rating"],
            "access_label": row["access_label"],
            "product_id": row["product_id"],
            "site": row["site"],
            "case_status": row["case_status"],
            "thread_id": row["thread_id"],
            "audience": row["audience"],
            "is_forwarded": row["is_forwarded"],
            "quoted_history_flag": row["quoted_history_flag"],
            "question_id": row["question_id"],
            "rating_scale": row["rating_scale"],
            "is_stale": bool(row["is_stale"]),
            "token_estimate": row["token_estimate"],
            "ai_held_reason": row["ai_held_reason"],
            "status": row["status"],
            "quarantine_reason": row["quarantine_reason"],
            "themes": json.loads(row["themes_json"]),
            "priority_flags": json.loads(row["priority_flags_json"]),
            "evidence": evidence,
            "sentiment_hint": row["sentiment_hint"],
            "needs_review": bool(row["needs_review"]),
            "needs_review_reason": row["needs_review_reason"],
            "review_status": row["review_status"],
            "review_note": row["review_note"],
            "reviewed_at": row["reviewed_at"],
            "override_reason": row["override_reason"],
            "override_by_role": row["override_by_role"],
            "override_at": row["override_at"],
            "aspect_sentiments": json.loads(row["aspect_sentiments_json"] or "{}"),
            "predicted_themes": json.loads(row["predicted_themes_json"] or "[]"),
            "predicted_aspect_sentiments": json.loads(row["predicted_aspect_sentiments_json"] or "{}"),
            "adjudication_status": row["adjudication_status"] or "resolved",
            "case_preview_redacted": not allow_case_preview,
            "label_version": _label_version(row),
        }

    def list_items(
        self,
        status=None,
        theme=None,
        priority_only=False,
        review_status=None,
        search=None,
        schema_name=None,
        role="analyst",
        abstention_only=False,
        adjudication_status=None,
        limit=None,
        offset=0,
    ):
        query = "SELECT * FROM items WHERE is_deleted = 0 AND is_latest_version = 1"
        params = []
        if not _can_view_restricted(role):
            query += " AND LOWER(access_label) != 'restricted'"
        if status in {"accepted", "quarantined"}:
            query += " AND status = ?"
            params.append(status)
        if review_status in {"pending", "approved", "rejected"}:
            query += " AND review_status = ?"
            params.append(review_status)
        if adjudication_status in {"resolved", "unresolved"}:
            query += " AND adjudication_status = ?"
            params.append(adjudication_status)
        if schema_name and schema_name in SCHEMAS:
            query += " AND schema_name = ?"
            params.append(schema_name)
        query += " ORDER BY id DESC"

        with self._connect() as conn:
            rows = [self._serialize_item(r, role=role) for r in conn.execute(query, params).fetchall()]

        if priority_only:
            rows = [r for r in rows if r["priority_flags"]]
        if abstention_only:
            rows = [r for r in rows if not r["themes"]]
        if theme:
            rows = [r for r in rows if theme in r["themes"]]
        if search:
            q = search.strip().lower()
            if _can_view_restricted(role):
                rows = [
                    r for r in rows
                    if q in r["text"].lower()
                    or q in r["record_id"].lower()
                    or q in r["customer_key"].lower()
                    or q in r["case_key"].lower()
                ]
            else:
                rows = [r for r in rows if q in r["record_id"].lower()]
        if offset and offset > 0:
            rows = rows[int(offset) :]
        if limit is not None and int(limit) > 0:
            rows = rows[: int(limit)]
        return rows

    _LIGHT_COLUMNS = (
        "id, record_id, schema_name, event_time, channel, customer_key, case_key, rating, rating_scale, product_id, "
        "site, is_stale, status, quarantine_reason, themes_json, priority_flags_json, sentiment_hint, needs_review, "
        "needs_review_reason, review_status, override_at, aspect_sentiments_json"
    )

    def list_items_light(self, role="analyst", redact=True, with_text=False):
        """Every current item without its text and evidence: enough to count, filter and sort, and much cheaper.

        Equal labels share one parsed object, so callers must not change what they get. `redact=False`
        keeps customer and case keys for counting; such rows must never leave the server.
        """
        columns = self._LIGHT_COLUMNS + (", text" if with_text else "")
        query = f"SELECT {columns} FROM items WHERE is_deleted = 0 AND is_latest_version = 1"
        if not _can_view_restricted(role):
            query += " AND LOWER(access_label) != 'restricted'"
        hide = redact and not _can_view_restricted(role)
        parsed = {}

        def load(raw):
            if raw not in parsed:
                parsed[raw] = json.loads(raw)
            return parsed[raw]

        out = []
        with self._connect() as conn:
            for row in conn.execute(query + " ORDER BY id DESC"):
                item = dict(row)
                item["themes"] = load(item.pop("themes_json"))
                item["priority_flags"] = load(item.pop("priority_flags_json"))
                item["aspect_sentiments"] = load(item.pop("aspect_sentiments_json") or "{}")
                item["needs_review"] = bool(item["needs_review"])
                item["is_stale"] = bool(item["is_stale"])
                if hide:
                    for key in ("customer_key", "case_key"):
                        item[key] = "[REDACTED]" if known_key(item[key]) else ""
                    if with_text:
                        item["text"] = mask_pii(item["text"])
                out.append(item)
        return out

    def get_items(self, ids, role="analyst"):
        """Full items for the given ids, in the same order. Ids outside the role's scope are left out."""
        ids = list(ids)
        query = f"SELECT * FROM items WHERE is_deleted = 0 AND id IN ({','.join('?' * len(ids))})"
        if not _can_view_restricted(role):
            query += " AND LOWER(access_label) != 'restricted'"
        with self._connect() as conn:
            found = {r["id"]: self._serialize_item(r, role=role) for r in conn.execute(query, ids)}
        return [found[i] for i in ids if i in found]

    def find_accepted_item(self, key, role="analyst"):
        """The newest accepted item with this record id or numeric id, or None."""
        key = str(key)
        number = int(key) if key.isascii() and key.isdigit() and len(key) < 19 and str(int(key)) == key else -1
        query = (
            "SELECT * FROM items WHERE (record_id = ? OR id = ?) "
            "AND +status = 'accepted' AND +is_deleted = 0 AND +is_latest_version = 1"
        )
        if not _can_view_restricted(role):
            query += " AND LOWER(access_label) != 'restricted'"
        with self._connect() as conn:
            row = conn.execute(query + " ORDER BY id DESC LIMIT 1", (key, number)).fetchone()
        return self._serialize_item(row, role=role) if row else None

    def update_themes(
        self,
        item_id,
        themes,
        sentiment_hint=None,
        reason="",
        role="analyst",
        aspect_sentiments=None,
        adjudication_status=None,
        actor_username="",
        mark_reviewed=False,
        expected_version="",
    ):
        if not isinstance(themes, list):
            raise ValueError("themes phải là danh sách.")
        cleaned = [str(t).strip() for t in themes if str(t).strip()]
        valid_themes = {t["theme_name"] for t in load_taxonomy(self.config_dir) if t.get("theme_name")}
        invalid_themes = [t for t in cleaned if t not in valid_themes]
        if invalid_themes:
            raise ValueError(f"Chủ đề không hợp lệ: {', '.join(invalid_themes)}")
        valid_sentiments = {"negative", "positive", "mixed", "neutral"}
        if sentiment_hint is not None and str(sentiment_hint).strip() != "":
            if not isinstance(sentiment_hint, str) or sentiment_hint.strip() not in valid_sentiments:
                raise ValueError(f"Cảm xúc không hợp lệ: {sentiment_hint}")
        if aspect_sentiments is not None:
            if not isinstance(aspect_sentiments, dict):
                raise ValueError("aspect_sentiments phải là object.")
            for k, v in aspect_sentiments.items():
                if str(k).strip() not in valid_themes:
                    raise ValueError(f"Chủ đề trong aspect_sentiments không hợp lệ: {k}")
                if v is not None and str(v).strip() != "" and str(v).strip().lower() not in valid_sentiments:
                    raise ValueError(f"Cảm xúc trong aspect_sentiments không hợp lệ: {v}")
        override_reason = (reason or "").strip()
        override_role = (role or "analyst").strip().lower()
        now = _utc_now()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")  # nobody may change the item between the check and the update
            row = conn.execute(
                "SELECT * FROM items WHERE id = ? AND is_deleted = 0",
                (int(item_id),),
            ).fetchone()
            if not row:
                raise KeyError(f"Không tìm thấy item id={item_id}")
            _check_label_version(row, expected_version)
            if not _can_view_restricted(override_role) and (row["access_label"] or "").strip().lower() == "restricted":
                raise PermissionError("Vai trò hiện tại không có quyền chỉnh sửa bản ghi restricted.")
            next_sentiment = (
                sentiment_hint.strip()
                if isinstance(sentiment_hint, str) and sentiment_hint.strip() in valid_sentiments
                else row["sentiment_hint"]
            )
            existing_aspects = json.loads(row["aspect_sentiments_json"] or "{}")
            next_aspects = {}
            if isinstance(aspect_sentiments, dict):
                for t in cleaned:
                    val = str(aspect_sentiments.get(t) or existing_aspects.get(t) or next_sentiment).strip().lower()
                    next_aspects[t] = val if val in valid_sentiments else next_sentiment
            else:
                for t in cleaned:
                    next_aspects[t] = existing_aspects.get(t) or next_sentiment

            next_adj = row["adjudication_status"] or "resolved"
            if adjudication_status is not None:
                adj_clean = str(adjudication_status).strip().lower()
                if adj_clean not in {"resolved", "unresolved"}:
                    raise ValueError(f"Trạng thái trọng tài không hợp lệ: {adjudication_status}")
                next_adj = adj_clean

            needs_rev = 1 if (len(cleaned) == 0 or len(cleaned) > 5) else 0
            needs_rev_reason = "no_supported_theme" if len(cleaned) == 0 else ("exceeds_five_themes" if len(cleaned) > 5 else "")
            if not needs_rev_reason and row["needs_review_reason"] == "random_check":
                needs_rev_reason = "random_check"  # kept, so corrections among random checks can be counted

            conn.execute(
                """
                UPDATE items
                SET themes_json = ?, sentiment_hint = ?, aspect_sentiments_json = ?,
                    adjudication_status = ?, needs_review = ?, needs_review_reason = ?,
                    override_reason = ?, override_by_role = ?, override_at = ?
                WHERE id = ?
                """,
                (
                    json.dumps(cleaned, ensure_ascii=False),
                    next_sentiment,
                    json.dumps(next_aspects, ensure_ascii=False),
                    next_adj,
                    needs_rev,
                    needs_rev_reason,
                    override_reason,
                    override_role,
                    now,
                    int(item_id),
                ),
            )
            # A reviewer's correction is a completed review, so it must leave the pending
            # queue. An explicitly unresolved case still waits for adjudication.
            if mark_reviewed and next_adj == "resolved":
                conn.execute(
                    "UPDATE items SET review_status = 'approved', review_note = ?, reviewed_at = ? WHERE id = ?",
                    (override_reason, now, int(item_id)),
                )
            # DAT 08 / INS 05: Label corrections invalidate active reports
            self._invalidate_active_reports(
                conn,
                "LABEL_OVERRIDE",
                f"Sửa nhãn bản ghi {row['record_id']}: {override_reason or 'manual_override'}",
                actor=actor_username or override_role,
                record_id=row["record_id"],
            )
            updated = conn.execute("SELECT * FROM items WHERE id = ?", (int(item_id),)).fetchone()
        return self._serialize_item(updated, role=override_role)

    def get_theme_evaluation(self, role="analyst"):
        """Compare predicted themes against ONLY human-reviewed/edited live items (never untouched rows).

        Note: This is live override agreement monitoring, NOT the independent frozen holdout AT 01/02 test.
        """
        all_accepted = [i for i in self.list_items(status="accepted", role=role) if not is_spam_item(i)]
        reviewed_items = [
            i for i in all_accepted
            if (i.get("override_at") or "").strip() or i.get("review_status") == "approved"
        ]
        taxonomy = load_taxonomy(self.config_dir)
        theme_names = [
            t["theme_name"] for t in taxonomy if t.get("theme_name") != SPAM_THEME
        ] or [
            "response_time",
            "quotation_clarity",
            "delivery_communication",
            "product_documentation",
            "service_coordination",
            "reported_product_concern",
        ]

        per_theme = []
        f1_values = []
        for t in theme_names:
            tp = fp = fn = pos_cnt = neg_cnt = 0
            for item in reviewed_items:
                gold = set(item["themes"])
                pred = set(item["predicted_themes"] or [])
                if t in gold and t in pred:
                    tp += 1
                elif t in pred and t not in gold:
                    fp += 1
                elif t in gold and t not in pred:
                    fn += 1
                if t in gold:
                    s = (item["aspect_sentiments"] or {}).get(t) or item["sentiment_hint"]
                    if s == "positive":
                        pos_cnt += 1
                    elif s == "negative":
                        neg_cnt += 1
            support = tp + fn
            prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
            rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
            f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
            if support > 0:
                f1_values.append(f1)
            per_theme.append({
                "theme_name": t,
                "tp": tp,
                "fp": fp,
                "fn": fn,
                "support": support,
                "precision": round(prec, 3),
                "recall": round(rec, 3),
                "f1": round(f1, 3),
                "positive_count": pos_cnt,
                "negative_count": neg_cnt,
            })

        macro_f1 = round(sum(f1_values) / len(f1_values), 3) if f1_values else 0.0
        abstention_count = sum(1 for i in all_accepted if not i["themes"])
        unresolved_count = sum(1 for i in all_accepted if i["adjudication_status"] == "unresolved")
        overridden_count = sum(1 for i in all_accepted if i["override_at"])
        return {
            "evaluation_scope": "live_human_reviewed_subset_not_holdout",
            "total_accepted_items": len(all_accepted),
            "evaluated_items": len(reviewed_items),
            "macro_f1": macro_f1,
            "abstention_count": abstention_count,
            "unresolved_count": unresolved_count,
            "overridden_count": overridden_count,
            "themes": per_theme,
        }

    def rescan_review_queue(self):
        """Apply today's queue rules to items imported earlier. Labels and past decisions stay as they are."""
        added = {}
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, record_id, text FROM items
                WHERE status = 'accepted' AND is_deleted = 0 AND is_latest_version = 1
                  AND review_status = 'pending' AND needs_review = 0 AND themes_json != '[]'
                  AND priority_flags_json = '[]' AND COALESCE(override_at, '') = ''
                """
            ).fetchall()
            for row in rows:
                reason = analyze_with_ai_fallback(row["text"], config_dir=self.config_dir).get("needs_review_reason") or ""
                if reason not in {"many_themes", "model_disagrees", "weak_sentiment", "model_low_confidence"}:
                    reason = "random_check" if _is_random_check(row["record_id"]) else ""
                if reason:
                    conn.execute(
                        "UPDATE items SET needs_review = 1, needs_review_reason = ? WHERE id = ?", (reason, row["id"])
                    )
                    added[reason] = added.get(reason, 0) + 1
        return {"checked": len(rows), "added": sum(added.values()), "by_reason": added}

    def update_review(self, item_id, review_status, review_note="", role="reviewer", expected_version=""):
        if review_status not in {"pending", "approved", "rejected"}:
            raise ValueError(f"Trạng thái duyệt không hợp lệ: {review_status}")
        reviewed_at = "" if review_status == "pending" else _utc_now()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT * FROM items WHERE id = ? AND is_deleted = 0", (int(item_id),)).fetchone()
            if row:
                _check_label_version(row, expected_version)
            cur = conn.execute(
                """
                UPDATE items
                SET review_status = ?, review_note = ?, reviewed_at = ?
                WHERE id = ? AND is_deleted = 0
                """,
                (review_status, (review_note or "").strip(), reviewed_at, int(item_id)),
            )
            if cur.rowcount == 0:
                raise KeyError(f"Không tìm thấy item id={item_id}")
            row = conn.execute("SELECT * FROM items WHERE id = ?", (int(item_id),)).fetchone()
        return self._serialize_item(row, role=role)

    def get_summary(self, role="analyst", view_mode="shared", filter_fn=None, items=None):
        """`items`: rows of list_items_light(redact=False) that the caller already read for this role."""
        allow_restricted = _can_view_restricted(role)
        # SEC 04: Analysts ALWAYS get shared disclosure-controlled mode server-side
        enforce_shared = True if not allow_restricted else (str(view_mode or "shared").strip().lower() != "internal")

        with self._connect() as conn:
            batches = [dict(r) for r in conn.execute("SELECT * FROM batches ORDER BY created_at DESC, rowid DESC").fetchall()]
        # Oldest first, as before: ties between equally common values keep their order.
        all_items = (self.list_items_light(role=role, redact=False, with_text=filter_fn is not None) if items is None else items)[::-1]

        accepted = [i for i in all_items if i["status"] == "accepted"]
        quarantined = [i for i in all_items if i["status"] == "quarantined"]
        if filter_fn is not None:
            accepted = filter_fn(accepted)
            quarantined = filter_fn(quarantined)

        spam_items = [i for i in accepted if is_spam_item(i)]
        accepted = [i for i in accepted if not is_spam_item(i)]

        units = count_units(accepted)
        units["spam_items"] = len(spam_items)
        labels_per_item = [i["themes"] for i in accepted]
        taxonomy = load_taxonomy(self.config_dir)
        theme_names = [
            t["theme_name"] for t in taxonomy if t.get("theme_name") != SPAM_THEME
        ] or [
            "response_time",
            "quotation_clarity",
            "delivery_communication",
            "product_documentation",
            "service_coordination",
            "reported_product_concern",
        ]

        theme_stats = []
        for tname in theme_names:
            matching_items = [i for i in accepted if tname in i["themes"]]
            distinct_customers = {
                known_key(i["customer_key"])
                for i in matching_items
                if known_key(i.get("customer_key"))
            }
            distinct_cases = {
                known_key(i["case_key"])
                for i in matching_items
                if known_key(i.get("case_key"))
            }
            sent_counts = {"positive": 0, "neutral": 0, "mixed": 0, "negative": 0}
            for item in matching_items:
                s_val = ((item.get("aspect_sentiments") or {}).get(tname) or item.get("sentiment_hint") or "neutral").strip().lower()
                if s_val not in sent_counts:
                    s_val = "neutral"
                sent_counts[s_val] += 1
            hits = len(matching_items)
            theme_stats.append({
                "theme_name": tname,
                "count": hits,
                "share_pct": theme_share(labels_per_item, tname, len(accepted)),
                "distinct_customers": len(distinct_customers),
                "distinct_cases": len(distinct_cases),
                "sentiment_breakdown": sent_counts,
                "suppressed": False,
                "suppression_reason": "",
            })

        # SEC 04.1: Minimum k=5 known distinct customers per non-empty segment
        primary_suppressed = []
        for seg in theme_stats:
            if seg["count"] > 0 and seg["distinct_customers"] < 5:
                seg["suppressed"] = True
                seg["suppression_reason"] = "below_k5"
                primary_suppressed.append(seg)

        # SEC 04.2: Complementary cell suppression when exactly 1 non-empty cell is suppressed
        complementary_applied = False
        if len(primary_suppressed) == 1:
            unsuppressed_non_empty = [
                s for s in theme_stats if s["count"] > 0 and not s["suppressed"]
            ]
            if unsuppressed_non_empty:
                smallest = min(
                    unsuppressed_non_empty,
                    key=lambda s: (s["distinct_customers"], s["count"]),
                )
                smallest["suppressed"] = True
                smallest["suppression_reason"] = "complementary_cell"
                complementary_applied = True

        # SEC 04.4: Period differencing check (YYYY-MM buckets)
        period_customers = {}
        unknown_date_items = 0
        for item in accepted:
            period = parse_event_period(item.get("event_time"))
            if period is None:
                unknown_date_items += 1
                continue
            ck = known_key(item.get("customer_key"))
            if ck:
                period_customers.setdefault(period, set()).add(ck)
        period_stats = []
        sorted_periods = sorted(period_customers.keys())
        period_diff_safe = len(sorted_periods) >= 2
        for idx, p in enumerate(sorted_periods):
            cset = period_customers[p]
            p_ok = len(cset) >= 5
            if not p_ok:
                period_diff_safe = False
            diff_ok = True
            if idx > 0:
                prev_set = period_customers[sorted_periods[idx - 1]]
                sym_diff = len(cset.symmetric_difference(prev_set))
                if sym_diff < 5:
                    diff_ok = False
                    period_diff_safe = False
            period_stats.append({
                "period": p,
                "distinct_customers": len(cset),
                "suppressed": not p_ok,
                "diff_safe": diff_ok,
            })

        suppressed_theme_names = [s["theme_name"] for s in theme_stats if s["suppressed"]]
        disclosure = {
            "min_customers_k": 5,
            "overall_known_customers": units["known_customers"],
            "overall_threshold_met": units["known_customers"] >= 5,
            "primary_suppressed_count": len(primary_suppressed),
            "complementary_suppression_applied": complementary_applied,
            "suppressed_segments": suppressed_theme_names,
            "ranking_safe": len(suppressed_theme_names) == 0 and units["known_customers"] >= 5,
            "period_differencing_safe": period_diff_safe,
            "periods": period_stats,
            "unknown_date_items": unknown_date_items,
            "quote_preview_allowed": allow_restricted,
            "shared_mode_enforced": enforce_shared,
            "quote_policy_note": "5 khách hàng không làm trích dẫn nguyên văn trở nên an toàn; cần quyền case riêng (Reviewer/Admin) để xem trích dẫn gốc.",
        }

        ratings = [i["rating"] for i in accepted if i["rating"]]
        nps_ratings = [
            i["rating"]
            for i in accepted
            if i["rating"] and (not (i.get("rating_scale") or "").strip() or i.get("rating_scale").strip() == "0-10")
        ]
        csat_entries = [
            {"rating": i["rating"], "rating_scale": i.get("rating_scale") or ""}
            for i in accepted
            if i["schema_name"] == "survey_response" and (i.get("rating_scale") or "").strip() == "1-5"
        ]
        nps_info = nps_details(nps_ratings)
        nps_breakdown = {
            "promoters": nps_info["promoters"],
            "passives": nps_info["passives"],
            "detractors": nps_info["detractors"],
            "invalid_ratings": nps_info["invalid_ratings"],
        }
        csat_result = csat(csat_entries, scale="1-5") if csat_entries else None
        trends_data = compute_period_trends(accepted, theme_names=theme_names)
        active_groups_count = len(self.list_groups(include_reversed=False))
        priority_items = [i for i in accepted if i["priority_flags"]]

        # Channel Mix with SEC 04 k >= 5 & complementary cell suppression
        ch_buckets = {}
        for item in accepted:
            ch = (item.get("channel") or "unknown").strip() or "unknown"
            ch_buckets.setdefault(ch, []).append(item)
        channel_mix = []
        for ch_name in sorted(ch_buckets.keys(), key=lambda c: (-len(ch_buckets[c]), c)):
            ch_items = ch_buckets[ch_name]
            ch_cust = {known_key(i.get("customer_key")) for i in ch_items} - {""}
            channel_mix.append({
                "channel": ch_name,
                "count": len(ch_items),
                "share_pct": theme_share([[ch_name]] * len(ch_items), ch_name, len(accepted)),
                "distinct_customers": len(ch_cust),
                "suppressed": False,
                "suppression_reason": "",
            })
        ch_primary_sup = []
        for ch_seg in channel_mix:
            if ch_seg["count"] > 0 and ch_seg["distinct_customers"] < 5:
                ch_seg["suppressed"] = True
                ch_seg["suppression_reason"] = "below_k5"
                ch_primary_sup.append(ch_seg)
        if len(ch_primary_sup) == 1:
            ch_unsup = [c for c in channel_mix if c["count"] > 0 and not c["suppressed"]]
            if ch_unsup:
                smallest_ch = min(ch_unsup, key=lambda c: (c["distinct_customers"], c["count"]))
                smallest_ch["suppressed"] = True
                smallest_ch["suppression_reason"] = "complementary_cell"

        quarantine_reasons = {}
        for q in quarantined:
            reason = q["quarantine_reason"] or "unknown"
            quarantine_reasons[reason] = quarantine_reasons.get(reason, 0) + 1

        review_counts = {
            "pending": sum(1 for i in accepted if i["review_status"] == "pending"),
            "needs_review": sum(
                1
                for i in accepted
                if i["review_status"] == "pending" and (i.get("needs_review") or i.get("priority_flags"))
            ),
            "approved": sum(1 for i in accepted if i["review_status"] == "approved"),
            "rejected": sum(1 for i in accepted if i["review_status"] == "rejected"),
        }

        units["unknown_event_dates"] = unknown_date_items
        manifest_totals = {
            "batches": len(batches),
            "received": sum(b["received"] for b in batches),
            "accepted": len(accepted),
            "quarantined": len(quarantined),
            "duplicate_retries": sum(b["duplicate_retries"] for b in batches),
            "unknown_date": unknown_date_items,
            "unanalyzed": sum(b["unanalyzed"] for b in batches),
            "stale_items": sum(1 for i in accepted if i["is_stale"]),
            "denominator_accepted": len(accepted),
            "denominator_total_active_with_quarantine": len(accepted) + len(quarantined),
        }

        summary = {
            "role": role,
            "view_mode": "shared" if enforce_shared else "internal",
            "can_view_restricted": allow_restricted,
            "disclosure_ok": disclosure["overall_threshold_met"],
            "disclosure": disclosure,
            "manifest": manifest_totals,
            "units": units,
            "spam_items": len(spam_items),
            "nps": nps_info["score"],
            "rating_count": nps_info["valid_responses"],
            "invalid_rating_count": nps_info["invalid_ratings"],
            "nps_breakdown": nps_breakdown,
            "csat": csat_result,
            "trends": trends_data,
            "active_groups_count": active_groups_count,
            "priority_count": len(priority_items),
            "review_counts": review_counts,
            "themes": theme_stats,
            "channel_mix": channel_mix,
            "quarantine_reasons": quarantine_reasons,
            "recent_batches": batches[:10],
        }
        return _apply_sec04_summary_masking(summary, enforce_shared=enforce_shared)

    def create_report(self, title, notes="", role="analyst", max_context_items=25, actor=""):
        summary = self.get_summary(role=role, view_mode="shared")
        allow_quotes = _can_view_restricted(role)
        permitted_items = [i for i in self.list_items(status="accepted", role=role) if not is_spam_item(i)]
        now = _utc_now()
        report_title = (title or "").strip() or f"Báo cáo VoC ({_vn_date(now)})"
        actor_clean = (actor or "").strip()
        structured = build_structured_report(
            summary=summary,
            permitted_items=permitted_items,
            title=report_title,
            notes=notes,
            role=role,
            max_context_items=max_context_items,
        )
        citations = [
            {
                "id": i["id"],
                "record_id": i["record_id"],
                "schema_name": i["schema_name"],
                "customer_key": i["customer_key"] or "unknown",
                "case_key": i["case_key"] or "unknown",
                "themes": i["themes"],
                "priority_flags": i["priority_flags"],
                "text": mask_pii(i["text"]) if allow_quotes else "[SEC 04: Trích dẫn nguyên văn bị ẩn - cần quyền case riêng (Reviewer/Admin)]",
                "quote_redacted": not allow_quotes,
                "review_status": i["review_status"],
            }
            for i in permitted_items[:max_context_items]
        ]
        watermark = {
            "created_at": now,
            "batches": summary["manifest"]["batches"],
            "accepted": summary["manifest"]["accepted"],
            "role_scope": role,
        }
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO reports (
                    title, created_at, created_by, created_by_role, status,
                    summary_json, citations_json, notes, updated_at,
                    approved_by, approved_at,
                    data_watermark_json, superseded_at, superseded_reason, structured_json
                ) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, '', '', ?, '', '', ?)
                """,
                (
                    report_title,
                    now,
                    actor_clean,
                    role,
                    json.dumps(summary, ensure_ascii=False),
                    json.dumps(citations, ensure_ascii=False),
                    (notes or "").strip(),
                    now,
                    json.dumps(watermark, ensure_ascii=False),
                    json.dumps(structured, ensure_ascii=False),
                ),
            )
            row = conn.execute("SELECT * FROM reports WHERE id = ?", (cur.lastrowid,)).fetchone()
        return self._serialize_report(row, role=role)

    def _get_restricted_record_ids(self, conn):
        rows = conn.execute(
            "SELECT DISTINCT record_id FROM items WHERE LOWER(access_label) = 'restricted' AND record_id != ''"
        ).fetchall()
        return {r["record_id"] for r in rows}

    def _serialize_report(self, row, role="analyst", restricted_ids=None):
        allow_quotes = _can_view_restricted(role)
        raw_citations = json.loads(row["citations_json"])
        raw_summary = json.loads(row["summary_json"])
        safe_summary = _apply_sec04_summary_masking(raw_summary, enforce_shared=True)
        raw_structured = json.loads(row["structured_json"] or "{}")
        if not allow_quotes and restricted_ids is None:
            with self._connect() as conn:
                restricted_ids = self._get_restricted_record_ids(conn)
        restricted_set = restricted_ids or set()
        safe_structured = redact_structured_report_for_role(
            raw_structured,
            role=role,
            restricted_ids=restricted_set if not allow_quotes else None,
        )
        if allow_quotes:
            citations = raw_citations
        else:
            citations = [
                {
                    **c,
                    "customer_key": "[REDACTED]",
                    "case_key": "[REDACTED]",
                    "text": "[SEC 04: Trích dẫn nguyên văn bị ẩn - cần quyền case riêng (Reviewer/Admin)]",
                    "quote_redacted": True,
                }
                for c in raw_citations
                if str(c.get("record_id") or "").strip() not in restricted_set
            ]
        row_keys = set(row.keys())
        created_by = (row["created_by"] if "created_by" in row_keys else "") or ""
        approved_by = (row["approved_by"] if "approved_by" in row_keys else "") or ""
        approved_at = (row["approved_at"] if "approved_at" in row_keys else "") or ""
        self_approved = bool(
            row["status"] == "approved"
            and created_by.strip()
            and approved_by.strip()
            and created_by.strip().lower() == approved_by.strip().lower()
        )
        return {
            "id": row["id"],
            "title": row["title"],
            "created_at": row["created_at"],
            "created_by": created_by,
            "created_by_role": row["created_by_role"],
            "status": row["status"],
            "approved_by": approved_by,
            "approved_at": approved_at,
            "self_approved": self_approved,
            "summary": safe_summary,
            "citations": citations,
            "structured": safe_structured,
            "notes": row["notes"],
            "updated_at": row["updated_at"],
            "data_watermark": json.loads(row["data_watermark_json"] or "{}"),
            "superseded_at": row["superseded_at"] or "",
            "superseded_reason": row["superseded_reason"] or "",
        }

    def list_reports(self, role="analyst"):
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM reports ORDER BY id DESC").fetchall()
            restricted_ids = None if _can_view_restricted(role) else self._get_restricted_record_ids(conn)
        return [self._serialize_report(r, role=role, restricted_ids=restricted_ids) for r in rows]

    def update_report_status(self, report_id, status, notes=None, role="reviewer", actor=""):
        if status not in ALLOWED_REPORT_TRANSITIONS:
            raise ValueError(f"Trạng thái báo cáo không hợp lệ: {status}")
        now = _utc_now()
        actor_clean = (actor or "").strip()
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM reports WHERE id = ?", (int(report_id),)).fetchone()
            if not row:
                raise KeyError(f"Không tìm thấy báo cáo id={report_id}")
            current = row["status"]
            if current == "approved" and status == "approved":
                raise ValueError("Báo cáo đã phê duyệt không được chỉnh sửa ghi chú hoặc duyệt lại (INS 05).")
            if status != current and status not in ALLOWED_REPORT_TRANSITIONS.get(current, set()):
                if current == "superseded":
                    raise ValueError(
                        "Báo cáo này đã được thay thế vì dữ liệu hoặc nhãn vừa thay đổi. Hãy tạo báo cáo mới."
                    )
                names = {"draft": "Bản nháp", "under_review": "Đang kiểm duyệt", "approved": "Đã duyệt",
                         "rejected": "Đã từ chối", "superseded": "Đã thay thế"}
                raise ValueError(
                    f"Báo cáo đang ở trạng thái “{names[current]}”, không chuyển sang “{names[status]}” được."
                )
            next_notes = row["notes"] if notes is None else (notes or "").strip()
            row_keys = set(row.keys())
            created_by = (row["created_by"] if "created_by" in row_keys else "") or ""
            approved_by = (row["approved_by"] if "approved_by" in row_keys else "") or ""
            approved_at = (row["approved_at"] if "approved_at" in row_keys else "") or ""
            if status == "approved":
                if actor_clean and created_by.strip() and actor_clean.lower() == created_by.strip().lower():
                    if len(next_notes) < 5:
                        raise ValueError("Người tạo tự phê duyệt báo cáo bắt buộc phải ghi chú tối thiểu 5 ký tự (INS 05).")
                approved_by = actor_clean
                approved_at = now
            superseded_at = now if status == "superseded" else (row["superseded_at"] or "")
            superseded_reason = (next_notes or "manual_superseded") if status == "superseded" else (row["superseded_reason"] or "")
            conn.execute(
                """
                UPDATE reports
                SET status = ?, notes = ?, updated_at = ?, approved_by = ?, approved_at = ?, superseded_at = ?, superseded_reason = ?
                WHERE id = ?
                """,
                (status, next_notes, now, approved_by, approved_at, superseded_at, superseded_reason, int(report_id)),
            )
            updated = conn.execute("SELECT * FROM reports WHERE id = ?", (int(report_id),)).fetchone()
        return self._serialize_report(updated, role=role)

    def list_actions(self):
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM action_proposals ORDER BY id DESC").fetchall()
        return [dict(r) for r in rows]

    def action_review_summary(self, today=None, due_soon_days=7):
        """Count open actions whose review date has passed or is coming up (INS 06 follow-up)."""
        today = today or date.today()
        open_actions = [a for a in self.list_actions() if a["status"] not in ACTION_CLOSED_STATUSES]
        overdue, due_soon = [], []
        for a in open_actions:
            try:
                review_day = date.fromisoformat(a.get("review_date") or "")
            except ValueError:
                continue
            days_left = (review_day - today).days
            if days_left < 0:
                overdue.append(a["id"])
            elif days_left <= due_soon_days:
                due_soon.append(a["id"])
        return {
            "open_actions": len(open_actions),
            "deferred_actions": sum(1 for a in open_actions if a["status"] == "deferred"),
            "overdue_review": len(overdue),
            "due_soon_review": len(due_soon),
            "overdue_ids": overdue,
            "due_soon_days": due_soon_days,
            "as_of": today.isoformat(),
        }

    def create_action(self, title, theme_name, owner, due_date="", evidence_ref="", review_date="", role="admin"):
        title = (title or "").strip()
        if not title:
            raise ValueError("Tiêu đề đề xuất hành động không được trống.")
        review_date = _normalize_date(review_date)
        due_date = _normalize_date(due_date, "Hạn xử lý")
        ev_clean = (evidence_ref or "").strip()
        now = _utc_now()
        with self._connect() as conn:
            if ev_clean and not _NON_RECORD_ID_PREFIX_RE.match(ev_clean) and _RECORD_ID_SHAPE_RE.match(ev_clean):
                ev_rows = conn.execute(
                    "SELECT access_label FROM items WHERE record_id = ? AND is_deleted = 0",
                    (ev_clean,),
                ).fetchall()
                can_view = bool(ev_rows) and (
                    _can_view_restricted(role)
                    or any((r["access_label"] or "").strip().lower() != "restricted" for r in ev_rows)
                )
                if not can_view:
                    raise ValueError("Mã bản ghi bằng chứng không hợp lệ hoặc không thuộc phạm vi truy cập.")
            cur = conn.execute(
                """
                INSERT INTO action_proposals (
                    title, theme_name, owner, due_date, evidence_ref, status, created_at, review_date
                ) VALUES (?, ?, ?, ?, ?, 'proposed', ?, ?)
                """,
                (
                    title,
                    (theme_name or "").strip() or "general",
                    (owner or "").strip() or "Unassigned",
                    due_date,
                    ev_clean,
                    now,
                    review_date,
                ),
            )
            row = conn.execute("SELECT * FROM action_proposals WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)

    def update_action_status(self, action_id, status, outcome_note=None, reason=None, review_date=None, actor=""):
        """Move an action through its lifecycle.

        INS 06: accepting, deferring or rejecting requires a written reason, and a
        deferred action must carry the date it will be reviewed again.
        INS 07: implemented/completed and outcome_reviewed require outcome evidence.
        """
        if status not in ACTION_STATUSES:
            raise ValueError(f"Trạng thái hành động không hợp lệ: {status}")
        reason = (reason or "").strip()
        new_review_date = _normalize_date(review_date) if review_date is not None else None
        with self._connect() as conn:
            existing = conn.execute("SELECT * FROM action_proposals WHERE id = ?", (int(action_id),)).fetchone()
            if not existing:
                raise KeyError(f"Không tìm thấy hành động id={action_id}")
            current = existing["status"]
            if status not in ALLOWED_ACTION_TRANSITIONS.get(current, set()):
                raise ValueError(
                    f"Không được phép chuyển trạng thái hành động từ '{current}' sang '{status}' (INS 06)."
                )
            next_outcome = existing["outcome_note"] if outcome_note is None else (outcome_note or "").strip()
            if status in {"implemented", "completed"} and not next_outcome:
                raise ValueError("Trạng thái đã triển khai bắt buộc phải có bằng chứng hoặc ghi chú triển khai (INS 07).")
            if status == "outcome_reviewed" and not next_outcome:
                raise ValueError("Trạng thái outcome_reviewed bắt buộc phải có bằng chứng kết quả (INS 07).")
            next_review_date = existing["review_date"] if new_review_date is None else new_review_date
            next_reason = existing["decision_reason"]
            decided_by = existing["decided_by"]
            decided_at = existing["decided_at"]
            if status in ACTION_DECISION_STATUSES:
                if len(reason) < MIN_DECISION_REASON_CHARS:
                    raise ValueError(
                        f"Cần ghi lý do (tối thiểu {MIN_DECISION_REASON_CHARS} ký tự) khi chấp nhận, hoãn hoặc từ chối hành động (INS 06)."
                    )
                if status == "deferred" and not next_review_date:
                    raise ValueError("Hành động bị hoãn phải có ngày review lại (INS 06).")
                next_reason = reason
                decided_by = (actor or "").strip()
                decided_at = _utc_now()
            completed_at = _utc_now() if status in {"completed", "implemented", "outcome_reviewed"} else ""
            conn.execute(
                """
                UPDATE action_proposals
                SET status = ?, outcome_note = ?, completed_at = ?, review_date = ?,
                    decision_reason = ?, decided_by = ?, decided_at = ?
                WHERE id = ?
                """,
                (status, next_outcome, completed_at, next_review_date, next_reason, decided_by, decided_at, int(action_id)),
            )
            row = conn.execute("SELECT * FROM action_proposals WHERE id = ?", (int(action_id),)).fetchone()
        return dict(row)
