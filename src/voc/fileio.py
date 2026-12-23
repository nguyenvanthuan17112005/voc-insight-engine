"""Ghi tệp an toàn: ghi ra tệp tạm rồi đổi tên, nên người đọc không bao giờ thấy tệp ghi dở."""
import logging
import os
from pathlib import Path
import tempfile
import time

_WARNED = set()


def replace_file(source, target):
    """os.replace that waits a moment when Windows still has the target open for a reader."""
    for attempt in range(20):
        try:
            os.replace(source, target)
            return
        except PermissionError:
            if attempt == 19:
                raise
            time.sleep(0.05)


def write_text_atomic(path, text):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        replace_file(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def warn_broken_config(path, exc):
    """Log a damaged configuration file once per version of the file, not once per analysed text."""
    try:
        key = (str(path), os.stat(path).st_mtime_ns)
    except OSError:
        key = (str(path), 0)
    if key not in _WARNED:
        _WARNED.add(key)
        logging.warning("Tệp cấu hình %s bị hỏng, tạm dùng giá trị mặc định: %s", path, exc)
