"""Build a fresh demo database for RFP section 13 "Required demonstration" and check every scenario.

    python scripts/demo_rfp_required.py            # build data/demo/voc_demo_rfp.db and print 13 checks
    python scripts/demo_rfp_required.py --serve    # then open the app on it at http://127.0.0.1:8770

The demo database is separate from data/runtime/voc_workspace.db, so a demo never touches work data.
Walkthrough: docs/demo-kich-ban-rfp.md.
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from voc.demo_rfp import DEMO_DIR, format_checks, run_required_demo  # noqa: E402
from voc.store import VocStore  # noqa: E402

DEMO_DB = DEMO_DIR / "voc_demo_rfp.db"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--serve", action="store_true", help="start the app on the demo database afterwards")
    ap.add_argument("--port", type=int, default=8770)
    args = ap.parse_args()

    for suffix in ("", "-wal", "-shm"):
        p = Path(str(DEMO_DB) + suffix)
        if p.exists():
            p.unlink()
    store = VocStore(db_path=DEMO_DB, config_dir=ROOT / "configs")
    checks = run_required_demo(store)
    print(format_checks(checks))
    print(f"\nCơ sở dữ liệu demo: {DEMO_DB}")

    if args.serve:
        from voc.web.app import create_server

        server = create_server(host="127.0.0.1", port=args.port, store=store)
        print(f"Mở http://127.0.0.1:{args.port} (Ctrl+C để dừng)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()
    return 0 if all(c.passed for c in checks) else 1


if __name__ == "__main__":
    raise SystemExit(main())
