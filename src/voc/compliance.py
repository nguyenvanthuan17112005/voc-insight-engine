# Nâng cấp bởi: Minh_Trung
"""SQLite-backed RFP compliance mapping seeded from configs/compliance_seed.json & docs/compliance-matrix.csv."""
from contextlib import contextmanager
import csv
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT_DIR / "data" / "runtime" / "voc_workspace.db"
DEFAULT_MATRIX_PATH = ROOT_DIR / "docs" / "compliance-matrix.csv"
DEFAULT_SEED_PATH = ROOT_DIR / "configs" / "compliance_seed.json"
DEFAULT_LEGACY_SIGNOFF_PATH = ROOT_DIR / "data" / "compliance_signoffs.json"
DEFAULT_RFP_HTML_PATH = (
    ROOT_DIR
    / "Voice of Customer Insight Engine"
    / "SongNhat_Vietnam_Voice_of_Customer_Insight_Engine_RFP.bilingual.html"
)
DEFAULT_RFP_MD_PATH = (
    ROOT_DIR
    / "Voice of Customer Insight Engine"
    / "SongNhat_Vietnam_Voice_of_Customer_Insight_Engine_RFP.md"
)

VALID_COMPLIANCE_STATUSES = {"done", "checked", "partial", "pending", "out_of_scope"}


def _utc_now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@contextmanager
def _connect(db_path=None):
    target = Path(db_path) if db_path else DEFAULT_DB_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target))
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _load_seed_config(seed_path=None):
    path = Path(seed_path) if seed_path else DEFAULT_SEED_PATH
    if not path.exists():
        return {"workspace_positions": {}, "items": {}}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return {
                "workspace_positions": data.get("workspace_positions") or {},
                "items": data.get("items") or {},
            }
    except Exception:
        pass
    return {"workspace_positions": {}, "items": {}}


def _load_legacy_signoffs():
    if not DEFAULT_LEGACY_SIGNOFF_PATH.exists():
        return {}
    try:
        data = json.loads(DEFAULT_LEGACY_SIGNOFF_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def get_workspace_position(route, seed_path=None):
    positions = _load_seed_config(seed_path)["workspace_positions"]
    meta = positions.get(route)
    if isinstance(meta, dict):
        return {
            "route": route,
            "code": meta.get("code") or route or "OTHER",
            "order": int(meta.get("order", 90)),
            "title": meta.get("title") or route or "Khác",
        }
    return {"route": route, "code": route or "OTHER", "order": 90, "title": route or "Khác"}


def _ensure_schema(conn):
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS compliance_items (
            req_id TEXT PRIMARY KEY,
            group_code TEXT NOT NULL,
            summary TEXT NOT NULL DEFAULT '',
            component TEXT NOT NULL DEFAULT '',
            owner_role TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending',
            evidence_files_json TEXT NOT NULL DEFAULT '[]',
            workspace_route TEXT NOT NULL DEFAULT '/employee/intake',
            workspace_section TEXT NOT NULL DEFAULT '',
            note TEXT NOT NULL DEFAULT '',
            sort_order INTEGER NOT NULL DEFAULT 0,
            updated_by TEXT NOT NULL DEFAULT '',
            updated_role TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL DEFAULT ''
        )
        """
    )


def ensure_compliance_seeded(db_path=None, matrix_path=None, seed_path=None):
    """Ensure compliance_items table exists in SQLite and seed missing rows from CSV + seed JSON."""
    m_path = Path(matrix_path) if matrix_path else DEFAULT_MATRIX_PATH
    seed = _load_seed_config(seed_path)
    seed_items = seed["items"]
    legacy_signoffs = _load_legacy_signoffs()

    with _connect(db_path) as conn:
        _ensure_schema(conn)
        existing = {
            r["req_id"] for r in conn.execute("SELECT req_id FROM compliance_items").fetchall()
        }

        if m_path.exists():
            with open(m_path, newline="", encoding="utf-8-sig") as f:
                for idx, row in enumerate(csv.DictReader(f), start=1):
                    req_id = (row.get("req_id") or "").strip()
                    if not req_id or req_id in existing:
                        continue
                    s_item = seed_items.get(req_id) or {}
                    status = s_item.get("status") or "pending"
                    updated_by = ""
                    updated_role = ""
                    updated_at = ""
                    legacy = legacy_signoffs.get(req_id)
                    if isinstance(legacy, dict) and legacy.get("status") in VALID_COMPLIANCE_STATUSES:
                        status = legacy["status"]
                        updated_by = legacy.get("updated_by") or ""
                        updated_role = legacy.get("updated_role") or ""
                        updated_at = legacy.get("updated_at") or ""

                    conn.execute(
                        """
                        INSERT INTO compliance_items (
                            req_id, group_code, summary, component, owner_role, status,
                            evidence_files_json, workspace_route, workspace_section, note,
                            sort_order, updated_by, updated_role, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            req_id,
                            req_id.split(" ")[0],
                            (row.get("summary") or "").strip(),
                            (row.get("component") or "").strip(),
                            (row.get("owner_role") or "").strip(),
                            status,
                            json.dumps(s_item.get("evidence_files") or [], ensure_ascii=False),
                            s_item.get("workspace_route") or "/employee/intake",
                            s_item.get("workspace_section") or "",
                            s_item.get("note") or "Chưa ánh xạ.",
                            idx,
                            updated_by,
                            updated_role,
                            updated_at,
                        ),
                    )
                    existing.add(req_id)
        conn.commit()


def update_compliance_item(req_id, updates, actor="", role="", db_path=None):
    """Update any editable fields of a compliance requirement directly in SQLite."""
    req = (req_id or "").strip()
    if not req:
        raise ValueError("Thiếu mã yêu cầu (req_id).")
    if not isinstance(updates, dict):
        raise ValueError("Dữ liệu cập nhật không hợp lệ.")

    ensure_compliance_seeded(db_path=db_path)

    with _connect(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM compliance_items WHERE req_id = ?", (req,)
        ).fetchone()
        if not row:
            raise ValueError(f"Không tìm thấy mã yêu cầu: {req}.")

        status = row["status"]
        if "status" in updates and updates["status"] is not None:
            next_status = str(updates["status"]).strip().lower()
            if next_status not in VALID_COMPLIANCE_STATUSES:
                raise ValueError(
                    "Trạng thái không hợp lệ (chỉ nhận: done, checked, partial, pending, out_of_scope)."
                )
            status = next_status

        summary = str(updates.get("summary", row["summary"])).strip()
        owner_role = str(updates.get("owner_role", row["owner_role"])).strip()
        workspace_route = str(updates.get("workspace_route", row["workspace_route"])).strip() or "/employee/intake"
        workspace_section = str(updates.get("workspace_section", row["workspace_section"])).strip()
        note = str(updates.get("note", row["note"])).strip()

        if "evidence_files" in updates and updates["evidence_files"] is not None:
            raw_files = updates["evidence_files"]
            if isinstance(raw_files, str):
                files = [line.strip() for line in raw_files.splitlines() if line.strip()]
            elif isinstance(raw_files, list):
                files = [str(f).strip() for f in raw_files if str(f).strip()]
            else:
                raise ValueError("evidence_files phải là danh sách hoặc chuỗi.")
            evidence_json = json.dumps(files, ensure_ascii=False)
        else:
            evidence_json = row["evidence_files_json"]

        now = _utc_now()
        conn.execute(
            """
            UPDATE compliance_items
            SET status = ?, summary = ?, owner_role = ?, workspace_route = ?,
                workspace_section = ?, note = ?, evidence_files_json = ?,
                updated_by = ?, updated_role = ?, updated_at = ?
            WHERE req_id = ?
            """,
            (
                status,
                summary,
                owner_role,
                workspace_route,
                workspace_section,
                note,
                evidence_json,
                actor or "",
                role or "",
                now,
                req,
            ),
        )
        conn.commit()
        return {
            "req_id": req,
            "status": status,
            "updated_by": actor or "",
            "updated_role": role or "",
            "updated_at": now,
        }


def set_compliance_signoff(req_id, status, actor="", role="", db_path=None):
    """Backwards-compatible helper to update only the status of a compliance item in SQLite."""
    return update_compliance_item(req_id, {"status": status}, actor=actor, role=role, db_path=db_path)


def get_compliance_report(matrix_path=None, db_path=None, seed_path=None):
    ensure_compliance_seeded(db_path=db_path, matrix_path=matrix_path, seed_path=seed_path)
    seed = _load_seed_config(seed_path)
    positions = seed["workspace_positions"]

    items = []
    with _connect(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM compliance_items ORDER BY sort_order ASC, req_id ASC"
        ).fetchall()
        for r in rows:
            route = r["workspace_route"] or "/employee/intake"
            pos = get_workspace_position(route, seed_path=seed_path)
            try:
                files = json.loads(r["evidence_files_json"] or "[]")
            except Exception:
                files = []
            signoff_meta = (
                {
                    "status": r["status"],
                    "updated_by": r["updated_by"],
                    "updated_role": r["updated_role"],
                    "updated_at": r["updated_at"],
                }
                if r["updated_by"]
                else None
            )
            items.append({
                "req_id": r["req_id"],
                "group": r["group_code"],
                "summary": r["summary"],
                "component": r["component"],
                "owner_role": r["owner_role"],
                "status": r["status"],
                "review_signoff": True,
                "signoff_meta": signoff_meta,
                "evidence_files": files,
                "workspace_route": route,
                "workspace_code": pos["code"],
                "workspace_order": pos["order"],
                "workspace_title": pos["title"],
                "workspace_section": r["workspace_section"],
                "note": r["note"],
                "rfp_anchor": f"/rfp#:~:text={r['req_id'].replace(' ', '%20')}",
            })

    route_buckets = {}
    for route, meta in positions.items():
        route_buckets[route] = {
            "route": route,
            "code": meta.get("code") or route,
            "order": int(meta.get("order", 90)),
            "title": meta.get("title") or route,
            "total": 0,
            "done": 0,
            "checked": 0,
            "partial": 0,
            "pending": 0,
            "out_of_scope": 0,
        }
    for item in items:
        r = item["workspace_route"]
        if r not in route_buckets:
            pos = get_workspace_position(r, seed_path=seed_path)
            route_buckets[r] = {
                "route": r,
                "code": pos["code"],
                "order": pos["order"],
                "title": pos["title"],
                "total": 0,
                "done": 0,
                "checked": 0,
                "partial": 0,
                "pending": 0,
                "out_of_scope": 0,
            }
        bucket = route_buckets[r]
        bucket["total"] += 1
        if item["status"] in VALID_COMPLIANCE_STATUSES:
            bucket[item["status"]] += 1

    by_route = sorted(
        (b for b in route_buckets.values() if b["total"] > 0),
        key=lambda b: (b["order"], b["code"]),
    )

    summary = {
        "total": len(items),
        "done": sum(1 for i in items if i["status"] == "done"),
        "checked": sum(1 for i in items if i["status"] == "checked"),
        "partial": sum(1 for i in items if i["status"] == "partial"),
        "pending": sum(1 for i in items if i["status"] == "pending"),
        "out_of_scope": sum(1 for i in items if i["status"] == "out_of_scope"),
        "rfp_available": DEFAULT_RFP_HTML_PATH.exists() or DEFAULT_RFP_MD_PATH.exists(),
        "storage": "sqlite:compliance_items",
    }
    return {"summary": summary, "by_route": by_route, "items": items}
