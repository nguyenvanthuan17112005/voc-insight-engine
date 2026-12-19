"""Khởi động web cho môi trường deploy (Render/Docker).

Nếu cơ sở dữ liệu runtime chưa có, chép dữ liệu mẫu từ data/seed/voc_demo.db
rồi chạy server như `python -m voc.web.app`. Ổ đĩa trên gói miễn phí không lưu
lâu dài, nên mỗi lần khởi động lại dữ liệu demo sẽ quay về trạng thái ban đầu.
"""
import os
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from voc.store import DEFAULT_DB_PATH  # noqa: E402
from voc.web.app import main  # noqa: E402

SEED_DB = Path(os.environ.get("VOC_SEED_DB", ROOT / "data" / "seed" / "voc_demo.db"))


def ensure_seed():
    if DEFAULT_DB_PATH.exists() or not SEED_DB.exists():
        return
    DEFAULT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(SEED_DB, DEFAULT_DB_PATH)
    print(f"Seeded demo data from {SEED_DB.name}", flush=True)


if __name__ == "__main__":
    ensure_seed()
    main(sys.argv[1:])
