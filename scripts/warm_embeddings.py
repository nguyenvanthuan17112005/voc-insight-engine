"""Tính sẵn vector embedding (bge-m3 qua Ollama cục bộ) cho toàn bộ phản hồi trong database.

Ví dụ:
    $env:PYTHONPATH="src"; python scripts/warm_embeddings.py
    $env:PYTHONPATH="src"; python scripts/warm_embeddings.py --db data/demo/voc_demo_rfp.db
"""
from __future__ import annotations

import argparse
import hashlib
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from voc.ai import guarded_adapter, local_llm  # noqa: E402
from voc.store import DEFAULT_DB_PATH, VocStore  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Tính sẵn vector embedding cho phản hồi khách hàng.")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB_PATH, help="Đường dẫn tới file SQLite database.")
    args = parser.parse_args(argv)

    if not args.db.exists():
        print(f"Không tìm thấy database: {args.db}", file=sys.stderr)
        return 1

    if not local_llm.embed_available(force=True):
        print(
            f"Ollama chưa chạy hoặc thiếu mô hình embedding '{local_llm.embed_model_name()}'. "
            f"Hãy chạy: ollama pull {local_llm.embed_model_name()}",
            file=sys.stderr,
        )
        return 1

    t0 = time.perf_counter()
    store = VocStore(db_path=args.db)
    items = store.list_items(status="accepted", role="admin")
    model = local_llm.embed_model_name()

    prepared = []
    for it in items:
        rid = str(it.get("record_id") or "")
        masked = guarded_adapter._embed_text_for_item(it)
        if not rid or not masked:
            continue
        thash = hashlib.sha256(masked.encode("utf-8")).hexdigest()
        prepared.append((rid, thash, masked))

    cached = store.get_embeddings([r for r, _, _ in prepared], model) if prepared else {}
    missing = [(rid, thash, masked) for rid, thash, masked in prepared if cached.get(rid, (None,))[0] != thash]

    total_missing = len(missing)
    batch_size = max(1, int(local_llm.EMBED_BATCH_SIZE))
    print(f"Tổng phản hồi: {len(prepared)} | Đã có cache: {len(prepared) - total_missing} | Cần tính mới: {total_missing}")

    done = 0
    for start in range(0, total_missing, batch_size):
        batch = missing[start : start + batch_size]
        embs = local_llm.embed([m[2] for m in batch])
        if not embs or len(embs) != len(batch):
            print(f"Lỗi khi gọi Ollama /api/embed tại lô {start // batch_size + 1}.", file=sys.stderr)
            return 1
        store.upsert_embeddings([(rid, thash, model, vec) for (rid, thash, _), vec in zip(batch, embs)])
        done += len(batch)
        print(f"  Đã lưu {done}/{total_missing} vector...")

    elapsed = time.perf_counter() - t0
    print(f"Hoàn tất trong {elapsed:.2f}s (model={model}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
