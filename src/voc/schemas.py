"""Định nghĩa 3 schema CSV đầu vào (DAT 01-04, RFP mục 2).

Ghi chú: với survey_response, nội dung bình luận nằm ở cột `text` chung.
"""

COMMON_COLUMNS = [
    "record_id", "record_version", "source_system",
    "event_time", "extraction_time", "import_time",
    "channel", "author_role", "customer_key", "case_key",
    "text", "access_label",
]

SCHEMAS = {
    "service_case_feedback": COMMON_COLUMNS + ["product_id", "site", "case_status"],
    "curated_correspondence": COMMON_COLUMNS + [
        "thread_id", "audience", "is_forwarded", "quoted_history_flag"],
    "survey_response": COMMON_COLUMNS + ["question_id", "rating", "rating_scale"],
}

# Cột bắt buộc phải có giá trị (còn lại có thể trống = unknown)
REQUIRED_VALUES = ["record_id", "record_version"]

# Mô tả cột cho người nhập liệu: (ý nghĩa, ví dụ)
COLUMN_HELP = {
    "record_id": ("Mã phản hồi, không trùng nhau", "PH-0001"),
    "record_version": ("Phiên bản của phản hồi, lần đầu ghi 1", "1"),
    "source_system": ("Nơi xuất dữ liệu", "helpdesk"),
    "event_time": ("Thời điểm khách phản hồi", "2026-12-20T09:15:00"),
    "extraction_time": ("Thời điểm xuất dữ liệu", "2026-12-21T08:00:00"),
    "import_time": ("Thời điểm nhập dữ liệu", "2026-12-21T09:00:00"),
    "channel": ("Kênh tiếp nhận", "email"),
    "author_role": ("Người viết: customer, staff hoặc unknown", "customer"),
    "customer_key": ("Mã khách hàng, không ghi tên thật", "KH-001"),
    "case_key": ("Mã vụ việc", "VV-001"),
    "text": ("Nội dung phản hồi, tối đa 8.000 ký tự", "Giao hàng đúng hẹn"),
    "access_label": ("Phạm vi xem: internal hoặc restricted", "internal"),
    "product_id": ("Mã sản phẩm", "ABB-M3BP"),
    "site": ("Chi nhánh hoặc nhà máy", "Bình Dương"),
    "case_status": ("Tình trạng vụ việc", "open"),
    "thread_id": ("Mã chuỗi trao đổi", "T01"),
    "audience": ("Bộ phận nhận", "sales"),
    "is_forwarded": ("Có phải thư chuyển tiếp: true hoặc false", "false"),
    "quoted_history_flag": ("Có trích lại thư cũ: true hoặc false", "false"),
    "question_id": ("Mã câu hỏi khảo sát", "NPS_Q1"),
    "rating": ("Điểm khách chấm", "9"),
    "rating_scale": ("Thang điểm: 0-10 hoặc 1-5", "0-10"),
}


def csv_guides():
    """Hướng dẫn cột cho từng nguồn, lấy thẳng từ SCHEMAS để màn hình không lệch với bộ kiểm tra."""
    return {
        name: [
            {
                "name": col,
                "required": col in REQUIRED_VALUES,
                "description": COLUMN_HELP[col][0],
                "example": COLUMN_HELP[col][1],
            }
            for col in columns
        ]
        for name, columns in SCHEMAS.items()
    }


def missing_columns_message(missing):
    return f"Thiếu cột: {', '.join(missing)}. Hãy dùng tệp mẫu để có đủ cột."


AUTHOR_ROLES = {"customer", "staff", "unknown"}
MAX_TEXT_CHARS = 8000  # RFP mục 2
