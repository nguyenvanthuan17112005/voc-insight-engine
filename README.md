# SongNhat VoC Insight Engine (Unified Merged Edition)

Hệ thống phân tích Tiếng nói Khách hàng (**Voice of Customer Insight Engine**) hợp nhất cho **Công ty TNHH Song Nhật**, xây dựng từ lõi nghiệp vụ & bảo mật **Dự án B (`voc-insight-engine-trungnef1`)** kết hợp giao diện React 19 + mô-đun AI có rào chắn của **Dự án A (`voc-insight-engine-ttnam`)**, tuân thủ **RFP AI-12 Song Nhật**.

---

## 1. Kiến trúc hợp nhất

- **Backend & Cơ sở dữ liệu (Core B)**: Python 3.11+ standard library + SQLite (`0` external pip dependencies) tại `src/voc/`.
- **Frontend Workspace (UI A)**: React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Apache ECharts tại `frontend/`, phục vụ trực tiếp dưới dạng SPA từ `frontend/dist/`.
- **Lớp AI có rào chắn (`src/voc/ai/guarded_adapter.py`)**: Bọc các mô-đun AI của A phía sau:
  - Che PII (`pii.mask_pii` — `SEC 03`)
  - Phát hiện & đóng khung prompt injection (`pii.detect_prompt_injection`, `pii.frame_untrusted_text_for_ai` — `SEC 07`)
  - Giới hạn token/pass (`<= 2` pass, `4.000` input / `600` output tokens — `DAT 03`, `NFR 05`)
  - Quét cờ ưu tiên xác định độc lập trên toàn văn bản (`rules.scan_priority_only` — `ANL 05`)
  - Chặn ranh giới loại trừ RFP (Customer 360, chấm điểm nhân viên, nguyên nhân gốc, gửi tin nhắn/CRM write-back — `DAT 04`, `ANL 04/08`, `SEC 08`).

## 2. Phân quyền RBAC 3 vai trò (`SEC 01–02`)

Hệ thống chuẩn hóa đúng **3 vai trò** theo RFP và bỏ hoàn toàn việc tin header `X-Voc-Role` từ trình duyệt:

| Vai trò | Tài khoản Demo | Quyền chính |
|---|---|---|
| `administrator` | `administrator` / `admin123` | Quản trị hệ thống, cấu hình từ khóa/taxonomy, kiểm toán, đầy đủ quyền báo cáo & hành động |
| `reviewer` | `reviewer` / `reviewer123` | Kiểm duyệt nhãn, phê duyệt/từ chối báo cáo (`INS 05`), cập nhật trạng thái hành động (`INS 06-07`) |
| `analyst` | `analyst` / `analyst123` | Nạp & kiểm tra CSV, phân tích, tạo bản nháp báo cáo, xuất PDF/CSV bị che thông tin liên hệ |

## 3. Hướng dẫn chạy nhanh

### Chạy Backend + Frontend (Production Build)

```powershell
# 1. Build Frontend React 19
cd frontend
npm install
npm run build
cd ..

# 2. Chạy Server hợp nhất (mặc định http://127.0.0.1:8000)
$env:PYTHONPATH = "src"
python -m voc.web.app --host 127.0.0.1 --port 8000
```

### Các biến môi trường quan trọng

- `VOC_CORE_STRICT=true`: Khóa các route ngoài phạm vi Core (`OPT`) gồm `/customer` và `/api/webhook` (trả `403`).
- `VOC_ENV=production` + `VOC_SECRET_KEY=<>=16_chars>`: Bắt buộc có secret mạnh khi chạy production (fail-closed theo `SEC 07`).
- `VOC_AI_API_URL`: Tùy chọn cấu hình endpoint LLM ngoài (mặc định tắt/offline; luôn chỉ gửi văn bản đã ẩn PII).

## 4. Kiểm thử & Đánh giá trung thực

```powershell
$env:PYTHONPATH = "src"
python -m unittest discover -s tests -v
python -m voc.cli eval-at03
python scripts/benchmark_nfr.py --quick
```

- **Unit & RFP Compliance Tests**: **53/53 tests pass** (`tests/test_merged_rfp_compliance.py` + toàn bộ suite Core B).
- **AT 03 Safety Fixtures**: **60/60** ca an toàn đạt (`recall = 1.0`, `0` false positives trên 12 bẫy phủ định).
- **NFR Quick Benchmark**: `NFR01` ~636.1 items/s, `NFR02` 0.167s, `NFR03` p95 0.0064s (`all_passed = true`).
- **Lưu ý trung thực (`AT 01–02`)**: Dữ liệu mẫu kèm theo là **dữ liệu tổng hợp (Synthetic)** và **KHÔNG** đủ điều kiện nghiệm thu độc lập. Các chỉ số phân loại tự động trên dữ liệu mẫu nhỏ của A (~0.61 Theme / ~0.35 Sentiment) **CHƯA ĐẠT** ngưỡng RFP (`0.85` / `0.80`) và cần bộ `>= 600` mẫu thật do Song Nhật sở hữu để nghiệm thu chính thức.

## 5. Tài liệu tham chiếu

- [docs/merge-decisions.md](docs/merge-decisions.md) — Quyết định kiến trúc & xử lý mâu thuẫn
- [docs/rfp-traceability.csv](docs/rfp-traceability.csv) — Ma trận truy vết 56 mã RFP
- [docs/api-mapping.md](docs/api-mapping.md) — Ánh xạ API giữa Frontend A & Core B
- [docs/data-routes-and-subprocessors.md](docs/data-routes-and-subprocessors.md) — Luồng dữ liệu & danh sách Subprocessor (`SEC 05/08`)
