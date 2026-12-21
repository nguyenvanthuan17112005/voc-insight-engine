# Báo cáo Bước 2 — Siết bảo mật Backend (`voc-backend`)

- **Kho mã nguồn:** `C:\Users\maido\Downloads\voc-backend`
- **Nhánh:** `backend/local`
- **Ngày hoàn thành:** 2026-12-21
- **Phạm vi:** Chỉ sửa backend (`src/voc/**`) và bộ kiểm thử (`tests/**`); không đụng `voc-insight-engine-merged`, không đổi DB thật, không push, chỉ dùng thư viện chuẩn Python.

---

## 1. Thay đổi so với prompt

1. **Giữ `POST /api/ai/analyze` mở cho cả 3 vai trò đã đăng nhập** (theo quyết định của chủ dự án sau khi rà `frontend/src/views/ThemesView.tsx` đang gọi `/api/ai/analyze` cho khung *Thử phân tích một câu phản hồi* mà Phân tích viên có quyền xem):
   - Chưa đăng nhập vẫn trả `401`.
   - Không ghi dữ liệu vào DB (đã có test xác nhận số bản ghi không đổi trước/sau khi gọi).
   - Bổ sung giới hạn độ dài `text <= 8.000` ký tự (vượt quá trả `400` tiếng Việt) và chịu đồng bộ công tắc `VOC_ALLOW_EXTERNAL_CALLS` (A4) lẫn giới hạn body `VOC_MAX_BODY_MB` (A6).
   - Chỉ khóa **4 API còn lại** trong nhóm A2 về `Reviewer` / `Admin`: `POST /api/intake/csv`, `POST /api/intake/ingest`, `POST /api/intake/validate`, `POST /api/lexicon/test`.
2. **Cập nhật 3 tệp test cũ** để khớp chính sách bảo mật mới (trước đây test cũ gọi bằng quyền `analyst` hoặc chưa bật `VOC_ALLOW_EXTERNAL_CALLS=true`):
   - `tests/test_phase1a_rbac.py`: `POST /api/intake/validate` kiểm tra `analyst` nhận `403`, `reviewer` nhận `200`.
   - `tests/test_web.py`: `POST /api/lexicon/test` dùng `role="reviewer"`; đoạn kiểm thử mock Colab (`/api/ai/health`, `/api/lexicon/test` với `use_ai=True`) bật tạm `VOC_ALLOW_EXTERNAL_CALLS="true"` trong `patch.dict(os.environ, ...)`.
   - `tests/test_intake_bundle_gsheet.py`: `test_google_sheet_sync_when_enabled` bật cả `VOC_GOOGLE_SHEET_SYNC_ENABLED="true"` và `VOC_ALLOW_EXTERNAL_CALLS="true"`.

---

## 2. Bảng phân quyền `route → role` (trước và sau Bước 2)

> Ghi chú: Mọi route nghiệp vụ đều đi qua `_require_session()` (chưa đăng nhập → `401`), trừ các route công khai (`/api/auth/login`, `/api/auth/demo-login`, `/api/auth/logout`, `/api/webhook`, `/api/intake/single` khi bật `VOC_PUBLIC_INTAKE_ENABLED`).

| Route | Trước Bước 2 | Sau Bước 2 | Ghi chú |
|---|---|---|---|
| `POST /api/intake/csv` | Mọi vai trò đã đăng nhập | **Reviewer, Admin** | Khóa Analyst (A2 → `403`) |
| `POST /api/intake/ingest` | Mọi vai trò đã đăng nhập | **Reviewer, Admin** | Khóa Analyst (A2 → `403`) |
| `POST /api/intake/validate` | Mọi vai trò đã đăng nhập | **Reviewer, Admin** | Khóa Analyst (A2 → `403`) |
| `POST /api/lexicon/test` | Mọi vai trò đã đăng nhập | **Reviewer, Admin** | Khóa Analyst (A2 → `403`) |
| `POST /api/ai/analyze` | Mọi vai trò đã đăng nhập | **Analyst, Reviewer, Admin** | Chỉ đọc, thêm giới hạn `8.000` ký tự, chịu A4/A6 |
| `POST /api/intake/csv-bundle` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/intake/google-sheet` | Reviewer, Admin + `VOC_GOOGLE_SHEET_SYNC_ENABLED` | **Reviewer, Admin + cả 2 công tắc** | Yêu cầu thêm `VOC_ALLOW_EXTERNAL_CALLS` (A4) |
| `POST /api/tombstones` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/items/<id>/review`, `/themes` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/review/decision` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/reports`, `/api/reports/generate` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/groups`, `/api/groups/<id>/reverse` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/actions` | Analyst, Reviewer, Admin | Analyst, Reviewer, Admin | Giữ nguyên theo ma trận Phase 1 |
| `POST /api/actions/<id>`, `/status` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/copilot/ask` | Analyst, Reviewer, Admin | Analyst, Reviewer, Admin | Giữ nguyên theo ma trận Phase 1 |
| `POST /api/lexicon` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/auth/revoke`, `/reactivate` | Admin | Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/sample/load`, `POST /api/reset` | Admin | Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/ops/retention`, `/backup`, `/export-exit` | Admin | Admin | Chuẩn hóa qua `_require_role` (A1) |
| `POST /api/ai/config`, `/local-model`, `/retrain` | Admin | Admin | Chuẩn hóa qua `_require_role` (A1) |
| `GET /api/auth/users` | Admin | Admin | Chuẩn hóa qua `_require_role` (A1) |
| `GET /api/audit`, `GET /api/invalidations` | Reviewer, Admin | Reviewer, Admin | Chuẩn hóa qua `_require_role` (A1) |

---

## 3. Danh sách tệp đã sửa và danh sách commit cục bộ

### Tệp nguồn & kiểm thử đã thay đổi
- `src/voc/web/app.py` (A1, A2, A3, A4, A5, A6)
- `src/voc/auth.py` (A3, A4, A5)
- `src/voc/ai_client.py` (A4)
- `src/voc/google_forms.py` (A4)
- `src/voc/ai/ai_providers.py` (A4)
- `src/voc/ai/guarded_adapter.py` (A4)
- `tests/test_buoc2_bao_mat.py` (mới)
- `tests/test_phase1a_rbac.py`, `tests/test_web.py`, `tests/test_intake_bundle_gsheet.py` (cập nhật khớp A2/A4)
- `docs/evidence/BUOC_2_BAO_MAT/REPORT.md` (mới)

### Danh sách commit trên nhánh `backend/local`
| Mã commit | Nhóm | Nội dung |
|---|---|---|
| `addcc6c` | A1 | `refactor(auth): gom kiểm tra phân quyền vào helper _require_role` |
| `599d361` | A2 | `fix(rbac): khóa 4 API nạp dữ liệu và kiểm thử từ khóa với Phân tích viên` |
| `abedb02` | A3 | `fix(auth): bắt buộc mật khẩu môi trường và gắn cờ Secure cho cookie khi production` |
| `caab728` | A4 | `feat(security): thêm công tắc tổng VOC_ALLOW_EXTERNAL_CALLS chặn mọi gọi mạng ngoài` |
| `11a290b` | A5 | `feat(auth): thêm giới hạn đăng nhập sai 5 lần trong 10 phút trả 429` |
| `d9ff143` | A6 | `fix(http): giới hạn dung lượng body theo VOC_MAX_BODY_MB trả 413 và chuẩn hóa lỗi JSON 400` |
| *(commit sau báo cáo)* | Test & Report | `test(security): bổ sung kiểm thử và báo cáo Bước 2 siết bảo mật backend` |

---

## 4. Kết quả kiểm thử thực tế

- **Kiểm thử mới (`tests/test_buoc2_bao_mat.py`):**
  - Lệnh: `$env:PYTHONPATH="src"; python -m unittest tests/test_buoc2_bao_mat.py`
  - Kết quả: **6/6 PASS** trong `7.026s` (bao gồm ma trận 4 vai trò cho 4 API khóa + `/api/ai/analyze`, khởi động production, cookie `Secure`, công tắc `VOC_ALLOW_EXTERNAL_CALLS` với mock `urllib.request.urlopen` = 0 call, rate limit `429` với đồng hồ giả không dùng `sleep`, và body `413` / JSON `400`).
- **Toàn bộ bộ kiểm thử Python:**
  - Lệnh: `$env:PYTHONPATH="src"; python -m unittest discover -s tests`
  - Kết quả: **243/243 PASS** trong `116.289s` (0 failures, 0 errors).
- **Kiểm tra kiểu TypeScript frontend:**
  - Lệnh: `cd frontend; npx tsc --noEmit`
  - Kết quả: **PASS** (exit code `0`).

---

## 5. Thay đổi hành vi đáng chú ý & biến môi trường mới

- **`VOC_ALLOW_EXTERNAL_CALLS`** *(mới, mặc định tắt)*: Chỉ bật khi giá trị thuộc `{"1", "true", "yes", "on"}`. Khi tắt, mọi kết nối ra ngoài (`VOC_AI_API_URL`, `VOC_COLAB_URL`, Google Sheet sync) đều bị chặn tại chỗ và không gọi mạng; Ollama cục bộ tại `127.0.0.1` vẫn giữ nguyên; `GET /api/ai/providers` hiển thị trạng thái `"bị tắt bởi chính sách cục bộ"`.
- **`VOC_MAX_BODY_MB`** *(mới, mặc định `10`)*: Giới hạn `Content-Length` trong `_read_json`; vượt ngưỡng trả HTTP `413` trước khi đọc body; `Content-Length` âm/không hợp lệ hoặc JSON lỗi trả HTTP `400` tiếng Việt (không trả `500`).
- **Chế độ `VOC_ENV=production`**:
  - Bắt buộc có đủ `VOC_ADMIN_PASSWORD`, `VOC_REVIEWER_PASSWORD`, `VOC_ANALYST_PASSWORD` (không rỗng và không dùng mật khẩu mặc định yếu), thiếu sẽ từ chối khởi động.
  - Cookie phiên (`Set-Cookie` ở `/api/auth/login`, `/api/auth/demo-login`, `/api/auth/logout`) tự gắn thêm `; Secure`. Ở `development` vẫn không gắn `Secure` để `http://127.0.0.1` hoạt động bình thường.
- **Giới hạn đăng nhập sai (A5)**: `LoginRateLimiter` đếm theo `(username, client_ip)` trong RAM (không lưu mật khẩu); sai 5 lần trong 10 phút → khóa 5 phút và trả HTTP `429` kèm header `Retry-After`; đăng nhập thành công sẽ xóa bộ đếm.

---

## 6. Mục chưa kiểm thử hoặc cần làm tiếp

1. **Ba route `POST` phát hiện khi rà `do_POST` (chưa khóa trong Bước 2 theo phạm vi đã chốt):**
   - `POST /api/intake/single` khi đã đăng nhập: hiện cho phép mọi vai trò đã đăng nhập (kể cả `analyst`) ghi phản hồi mới vào DB.
   - `POST /api/ai/health`: hiện cho phép mọi vai trò đã đăng nhập (kể cả `analyst`) kích hoạt kiểm tra kết nối Colab.
   - `POST /api/reports/<id>/status` (và `/transition`): hiện chỉ kiểm tra `Reviewer/Admin` khi `next_status` thuộc `{"approved", "rejected", "superseded"}`, chưa chặn `analyst` nếu gọi với trạng thái khác.
2. **Phạm vi rate limiter:** `LoginRateLimiter` lưu trong RAM của tiến trình server hiện tại; nếu sau này chạy nhiều worker/process song song cần chuyển bộ đếm sang kho dùng chung (SQLite/Redis).
