# Báo cáo Bước 3 — Sắp xếp lại code backend (không đổi hành vi)

- **Kho mã nguồn:** `C:\Users\maido\Downloads\voc-backend`
- **Nhánh:** `backend/local`
- **Ngày hoàn thành:** 2026-12-21

---

## 1. Commit và tệp đã sửa

| Mã commit | Việc | Nội dung |
|---|---|---|
| `d07d9c9` | C1 | `refactor(web): tách app.py thành gói routes theo bảng định tuyến tập trung` |
| `6946e36` | C2 | `fix(db): bật SQLite WAL, busy_timeout, foreign_keys và đảm bảo transaction rollback` |
| `bbaf6a4` | C3 | `refactor(auth): thống nhất tên vai trò nội bộ về admin qua normalize_role` |
| *(commit báo cáo)* | Bàn giao | `docs(evidence): thêm báo cáo Bước 3 sắp xếp lại code backend` |

### Số dòng `src/voc/web/app.py` trước và sau
- **Trước C1:** `1.414` dòng
- **Sau C1:** `530` dòng (giảm 62,5%; phần định tuyến và xử lý từng nhóm API đã tách sang `src/voc/web/routes/`)

### Tệp đã tạo / chỉnh sửa
- **C1:** `src/voc/web/app.py`, `src/voc/web/routes/__init__.py`, `auth.py`, `overview.py`, `review.py`, `intake.py`, `reports.py`, `ai.py`, `admin.py`, `tests/test_buoc3_refactor.py`
- **C2:** `src/voc/store.py` (`VocStore._connect()`), `tests/test_buoc3_refactor.py`
- **C3:** `src/voc/web/adapters.py` (`canonical_role`, `_is_privileged`), `src/voc/store.py` (`_can_view_restricted`), `tests/test_buoc3_refactor.py`
- **Bàn giao:** `docs/evidence/BUOC_3/REPORT.md`

---

## 2. Kết quả kiểm thử thực tế sau mỗi việc

- **Sau C1:** `$env:PYTHONPATH="src"; python -m unittest discover -s tests` → **245/245 PASS** (`118.806s`).
- **Sau C2:**
  - `tests/test_buoc3_refactor.py`: **4/4 PASS** (`1.118s`) — kiểm tra PRAGMA (`journal_mode=wal`, `busy_timeout=5000`, `foreign_keys=1`), 2 luồng ghi đồng thời không lỗi `"database is locked"`, và rollback toàn bộ lô khi lỗi giữa chừng.
  - Toàn bộ bộ test: **248/248 PASS** (`121.071s`).
- **Sau C3:**
  - `tests/test_buoc3_refactor.py`: **5/5 PASS** (`1.967s`) — kiểm tra `normalize_role`/`canonical_role` thống nhất về `admin`, tài khoản lưu `role='administrator'` trong DB cũ vẫn đăng nhập và gọi được `/api/auth/users`, `/api/ai/config`, `/api/overview` (trả `role: "admin"`).
  - Toàn bộ bộ test: **249/249 PASS** (`125.221s`).
- **Frontend:** Không chỉnh sửa mã frontend trong Bước 3 (các nhánh mapping `admin`/`administrator` hiện tại của `portalRouting.ts` vẫn tương thích).

---

## 3. Test cũ phải đổi và lý do

- **Không có.** Tất cả 244 test cũ giữ nguyên hoàn toàn và đều đạt.

---

## 4. Phần chưa kiểm chứng

- Chưa chạy kiểm thử tải thực tế ở quy mô đa tiến trình (`multi-process` WSGI/ASGI), vì server hiện tại dùng `_ExclusiveThreadingHTTPServer` đa luồng trong một tiến trình.
