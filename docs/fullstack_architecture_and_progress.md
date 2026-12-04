# SongNhat VoC Insight Engine — Kiến trúc Full-stack & Nhật ký Tiến độ (AI-12)

> **Cập nhật:** 2026-12-01  
> **Trạng thái:** Đã tích hợp Full-stack (Flask + 5-Layer Core + ByteVox-Echo-inspired UI) và kiểm thử tự động.

---

## 1. Đánh giá hiện trạng & Quyết định kiến trúc

### 1.1 Đánh giá thành phần cũ
- **`src/voc/` & `tests/`**: Lõi Python thuần (schema validator, deterministic unit counting, NPS calculator, CLI) hoạt động ổn định (12/12 unit tests OK).
- **`5_layer_core/`**: Đầy đủ 5 lớp pipeline (`controlled_intake`, `nlp_classification`, `measurement_service` với SQLite `measurement_store.db`, `insight_workspace`, `human_review_governance`), 14/14 unit tests OK.
- **`rust_dashboard/`**: Mới dừng ở HTTP static server đọc 7 file JSON/CSV tĩnh (`213` dòng `main.rs`), chưa có API ghi/duyệt (`POST`/`PATCH`), chưa truy vấn SQLite động, và `cargo` không có sẵn trên máy triển khai.

### 1.2 Quyết định kiến trúc (Native First, Tái sử dụng 100% lõi hiện có)
- **Backend (`src/voc_app/`)**: Chọn **Python 3.12 + Flask** (có sẵn trên hệ thống) thay cho Rust static server để:
  - Import và tái sử dụng trực tiếp `5_layer_core` (`GovernanceEngine`, `measurement_service_engine`, `insight_workspace_engine`, `controlled_intake_engine`) và `src/voc/` (`validator`, `counting`).
  - Cung cấp REST API đầy đủ (`GET/POST/PATCH`) cho Overview, Explorer, Item Evidence Drilldown, Staff Review (HITL), Intake CSV Validator, Report Lifecycle (`draft` → `under_review` → `approved` / `superseded`), Internal Action Register và Governance Audit Trail.
  - Áp dụng RBAC 3 vai trò (`admin`, `reviewer`, `viewer`) theo RFP.
- **Frontend (`src/voc_app/static/`)**: Tái hiện bố cục, sidebar, header, filter bar, 5 KPI cards, grid 3x2 biểu đồ SVG và bảng màu **ByteVox Echo** dưới thương hiệu **SongNhat VoC**, kết hợp phong cách component sạch sẽ của **Shadcn UI** (HTML5/CSS3/Vanilla JS, không cần build step).
- **Tham chiếu Rereflect (`haqaliz/rereflect`)**: Chỉ tham khảo mô hình phân tách API/Analytics/Workspace (giấy phép **MIT**), **không clone mã nguồn** và khóa cứng 6 ranh giới loại trừ (`EX-01` → `EX-06`) của RFP SongNhat.

---

## 2. Tuân thủ Ranh giới RFP SongNhat AI-12
- **EX-01**: Chỉ tiếp nhận batch CSV tĩnh (`controlled_intake`), không xử lý ghi âm cuộc gọi trực tiếp.
- **EX-02**: Không tự động nhắn tin/phản hồi khách hàng.
- **EX-03**: Không ghi ngược CRM; chỉ dùng `action_register.json` nội bộ.
- **EX-04**: Không kết luận nguyên nhân gốc rễ; chỉ phân loại chủ đề & trích dẫn cáo buộc.
- **EX-05**: Không tư vấn kỹ thuật thiết bị công nghiệp.
- **EX-06**: Không chấm điểm KPI nhân viên.
- **ANL-07**: Survey NPS tính 100% từ trường `rating` hợp lệ trong khảo sát, không suy diễn từ sentiment.

---

## 3. Kết quả kiểm thử
- **Unit tests lõi (`tests/test_counting.py`, `tests/test_validator.py`)**: 12/12 OK.
- **5-Layer Core tests (`5_layer_core/*/test_*.py`)**: 14/14 OK.
- **Full-stack API & Isolated Mutation tests (`tests/test_voc_app.py`)**: 6/6 OK (tổng cộng 18/18 tests trong `tests/`).

---

## 4. Hướng chạy ứng dụng & Công việc tiếp theo
### Chạy ứng dụng
```powershell
$env:PYTHONPATH="src"
$env:PORT="5050"
python -m voc_app.app
```
Mở trình duyệt tại `http://127.0.0.1:5050`.

### Công việc tiếp theo (Giai đoạn sau)
1. Thay thế dữ liệu giả lập B2B Pilot bằng batch CSV thực tế từ SongNhat sau khi chốt G0/G1.
2. Bổ sung bộ phân loại PhoBERT/LLM cục bộ (đã có interface `PhoBERTClassifier` & `call_ollama_summary` trong Layer 2/4) và benchmark đối chiếu với baseline từ điển.
3. Kết nối PostgreSQL (`docker-compose.yml`) nếu quy mô dữ liệu vượt ngưỡng SQLite pilot.
