# Kiến trúc hệ thống thực tế — Song Nhật VoC Insight Engine

Tài liệu này mô tả kiến trúc **đang chạy thực tế** trong mã nguồn (cập nhật ngày 01/01/2027).

## 1. Các thành phần chính

- **Trình duyệt (Frontend React SPA)**: `frontend/` (React 19, TypeScript, Vite, Tailwind CSS, Apache ECharts, hash routing `#about`, `#login`, `#workspace/<view>`). Menu `Sidebar` lọc theo vai trò qua `isViewAllowedForRole` (`frontend/src/lib/portalRouting.ts`). Giao diện HTML/JS cũ còn ở `/employee`, `/customer`.
- **HTTP Server (`src/voc/web/app.py`)**: Python stdlib `ThreadingHTTPServer` + `VocRequestHandler` (`do_GET`, `do_POST`), phục vụ API `/api/*` và tài nguyên tĩnh có nén gzip. Lỗi ngoài `ValueError` trong `do_GET` được ghi log server và trả `500 JSON` chung.
- **Xác thực & Phân quyền (`src/voc/auth.py`)**: PBKDF2-SHA256 + bảng `sessions` (TTL 8 giờ, hỗ trợ thu hồi tức thì). `VOC_ENV=production` khóa tài khoản demo. `POST /api/intake/single` yêu cầu phiên đăng nhập (nếu bật `VOC_PUBLIC_INTAKE_ENABLED=true`, server tự sinh `PUB-...` và `record_version=1`, không nhận `record_id`/`record_version`/`customer_key`/`extraction_time` từ client).
- **Adapter (`src/voc/web/adapters.py`)**: Chuyển đổi dữ liệu `VocStore` sang hợp đồng JSON cho React (`build_overview_payload` hỗ trợ lọc `period`/`site`/`channel`/`product_id`, tách `needs_review_items` vs `unreviewed_items`, tính `aspect_sentiment_overview`, `render_report_csv`/`render_report_markdown` đọc từ `units` & `manifest`, không gán `confidence = 0.85` giả).
- **Lưu trữ & Nghiệp vụ (`src/voc/store.py`)**: SQLite (`data/runtime/voc_workspace.db`), lưu `raw_records` bất biến, `items` theo phiên bản (`is_latest_version`), kiểm soát công bố `k >= 5` khách hàng, `get_summary` hỗ trợ `filter_fn` và tính `distinct_cases`/`distinct_customers` theo chủ đề.
- **AI Core (`src/voc/rules.py`, `src/voc/ai_client.py`, `src/voc/ai/local_model.py`, `src/voc/ai/guarded_adapter.py`, `src/voc/ai/local_llm.py`)**:
  - Phân tích đầu vào: luật từ khóa/phủ định/ưu tiên + mô hình logistic regression cục bộ (`numpy`, `models/local_voc_model/`).
  - Trợ lý AI (`answer_copilot_safe`): truy vấn xác định trên SQLite, tùy chọn LLM/embedding cục bộ qua Ollama (`127.0.0.1`), kiểm tra số liệu & từ chối ngoài phạm vi RFP.

- **Thử trực tiếp (`/api/ai/live`, `src/voc/ai/live_breakdown.py`)**: phân tích một câu bất kỳ và trả từng bước cho màn `#workspace/live`. Câu thử không được lưu.
- **Dữ liệu mô phỏng (`/api/sim/*`, `src/voc/simulator.py`)**: tạo, xem trước, nhập và xóa phản hồi giả. Chỉ Kiểm duyệt viên và Quản trị viên được dùng.
- **Vận hành (`src/voc/operations.py`, `src/voc/cli.py`)**: sao lưu, khôi phục kèm sổ xóa, dọn dữ liệu quá hạn, xuất toàn bộ. Cách dùng: [van-hanh.md](van-hanh.md).
- **Đóng gói (`Dockerfile`)**: build giao diện, huấn luyện mô hình rồi chạy `scripts/start_web.py`. Chưa chạy thử trên máy chủ thật.

## 2. Luồng dữ liệu tóm tắt

1. **Tiếp nhận**: CSV 3 schema / form nội bộ / webhook → kiểm tra cột, version, trùng lặp → `raw_records` (hợp lệ vào `items` `accepted`, lỗi vào `quarantined`; vẫn quét cờ ưu tiên an toàn).
2. **Phân tích & Che PII**: `rules.analyze_text` + `local_model` (nếu bật) → gắn chủ đề, cảm xúc khía cạnh, cờ `needs_review`. Khi đọc cho `analyst`, che PII và ẩn trích dẫn nguyên văn (`SEC 04`).
3. **Kiểm duyệt & Báo cáo**: `reviewer`/`administrator` kiểm duyệt hàng đợi (ưu tiên → câu máy dễ sai → kiểm tra ngẫu nhiên, xem [quy-trinh-kiem-duyet.md](quy-trinh-kiem-duyet.md)) và tạo/duyệt báo cáo snapshot kèm trích dẫn.
