# Báo cáo Bước 1B — Loại tin rác khỏi số liệu + Giao diện Nhập liệu mới

- **Kho mã nguồn:** `C:\Users\maido\Downloads\voc-backend`
- **Nhánh:** `backend/local`
- **Ngày hoàn thành:** 2026-12-21

---

## 1. Danh sách commit và tệp đã sửa

### Commit cục bộ
| Mã commit | Nhóm | Nội dung |
|---|---|---|
| `b85e5ca` | B1 | `feat(spam): loại tin rác T07 khỏi số liệu, báo cáo, Copilot và thêm bộ lọc Ẩn tin rác` |
| `d969622` | B2 | `feat(intake): thêm giao diện nhập nhiều tệp CSV và đồng bộ Google Sheet` |
| *(commit bàn giao)* | Báo cáo & ảnh | `docs(evidence): thêm báo cáo và ảnh chụp kiểm thử Bước 1B` |

### Tệp đã sửa / thêm mới
- **B1 (loại tin rác):**
  - `src/voc/counting.py` (thêm `SPAM_THEME`, `is_spam_item(item)`)
  - `src/voc/store.py` (`get_summary`, `get_theme_evaluation`, `create_report`)
  - `src/voc/web/adapters.py` (`build_overview_payload`, `build_explorer_payload`, `build_review_queue_payload`, `build_intake_payload`, `render_report_csv`, `render_report_markdown`)
  - `src/voc/pdf_export.py` (`render_report_pdf`)
  - `src/voc/ai/guarded_adapter.py`, `src/voc/ai/copilot.py`
  - `frontend/src/types/voc.ts`, `frontend/src/components/layout/FilterBar.tsx`, `frontend/src/views/OverviewView.tsx`, `frontend/src/views/ExplorerView.tsx`, `frontend/src/views/ReviewView.tsx`, `frontend/src/App.tsx`
  - `tests/test_buoc1b_spam.py`
- **B2 (giao diện Nhập liệu mới):**
  - `frontend/src/views/IntakeView.tsx` (khu nhập nhiều tệp CSV tối đa 20 tệp / 10 MB + khu đồng bộ Google Sheet chỉ hiện cho `reviewer` và `administrator`)
- **Minh chứng:**
  - `docs/evidence/BUOC_1B/REPORT.md`
  - `docs/evidence/BUOC_1B/SCREENSHOTS/intake_bundle_1440x900.png`
  - `docs/evidence/BUOC_1B/SCREENSHOTS/intake_bundle_390x844.png`

---

## 2. Kết quả kiểm thử, TypeScript & Build tạm

- **`tests/test_buoc1b_spam.py` + `tests/test_intake_bundle_gsheet.py`:** `12/12 PASS` (`12.570s`).
- **Toàn bộ bộ kiểm thử Python (`$env:PYTHONPATH="src"; python -m unittest discover -s tests`):** `244/244 PASS` (`122.130s`).
- **Kiểm tra kiểu TypeScript (`cd frontend; npx tsc --noEmit`):** `PASS` (exit code `0`).
- **Build tạm (`npx vite build --outDir "$env:TEMP\voc-buoc1b-dist"`):** `PASS` (`5.19s`, không ghi đè `frontend/dist`).

---

## 3. Số liệu Tổng quan trước/sau khi gán `spam` (trên bản sao DB mẫu `voc_demo.db`)

| Thời điểm | `units.item_count` | `units.spam_items` | Ghi chú |
|---|---:|---:|---|
| Trước khi gán `spam` | `897` | `0` | Tổng quan hiển thị đủ 897 phản hồi, ẩn dòng "Đã loại … tin rác" |
| Sau khi gán `spam` cho 1 phản hồi | `896` | `1` | Tổng quan giảm đúng 1, hiển thị `"Đã loại 1 tin rác"`, bản ghi gốc vẫn giữ trong DB |

---

## 4. Kiểm thử giao diện thực tế & ảnh chụp

- Chạy backend cục bộ trên **bản sao** `data/seed/voc_demo.db` và bản build tạm `$env:TEMP\voc-buoc1b-dist`, đăng nhập tài khoản `reviewer`:
  - Xác nhận nút **Đồng bộ** Google Sheet ở trạng thái tắt và hiển thị `"Tính năng đồng bộ Google Sheet đang tắt trên máy chủ này"`.
  - Chọn 2 tệp CSV mẫu (`data/sample/service_case_feedback.csv` và `data/sample/survey_response.csv`) và bấm **Nhập các file đã chọn** → hiển thị kết quả nhập thành công cả 2 tệp.
  - Ảnh chụp:
    - `docs/evidence/BUOC_1B/SCREENSHOTS/intake_bundle_1440x900.png`
    - `docs/evidence/BUOC_1B/SCREENSHOTS/intake_bundle_390x844.png`

---

## 5. Phần chưa kiểm chứng được

- Luồng đồng bộ thành công trực tiếp từ URL Google Sheet thật trên UI chưa kiểm chứng vì `VOC_ALLOW_EXTERNAL_CALLS` và `VOC_GOOGLE_SHEET_SYNC_ENABLED` đều tắt theo chính sách cục bộ (đã kiểm thử qua mock ở `tests/test_intake_bundle_gsheet.py`).
