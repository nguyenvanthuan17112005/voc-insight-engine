"""Đọc tham số do người dùng gửi lên. Sai kiểu thì báo lỗi rõ ràng, không để thành lỗi máy chủ."""

MAX_DB_INT = 2**63 - 1


def read_id(value, field="item_id"):
    if isinstance(value, bool) or not isinstance(value, (int, str)):
        raise ValueError(f"{field} phải là số nguyên dương.")
    try:
        number = int(value)
    except ValueError:
        number = 0
    if not 1 <= number <= MAX_DB_INT:
        raise ValueError(f"{field} phải là số nguyên dương.")
    return number


def read_limit(query, default=100):
    return read_id((query.get("limit") or [str(default)])[0], "limit")


def read_rows(value):
    """Rows sent as JSON: a list of objects holding text or numbers (numbers become text, as in a CSV)."""
    if not isinstance(value, list):
        raise ValueError("rows phải là danh sách.")
    rows = []
    for index, row in enumerate(value, start=1):
        if not isinstance(row, dict) or any(isinstance(v, (list, dict)) for v in row.values()):
            raise ValueError(f"rows: dòng {index} phải là object chỉ chứa chữ hoặc số.")
        rows.append({k: v if v is None or isinstance(v, str) else str(v) for k, v in row.items()})
    return rows
