# Báo cáo Bước 4D — Xóa dữ liệu, phân quyền, quy trình duyệt

- **Nhánh:** `backend/local`
- **Mốc xuất phát:** `43c2113` (269/269 test đạt)
- **Kết quả kiểm thử cuối:** **276/276 test đạt** trong `135.419s` (`PYTHONPATH=src python -m unittest discover -s tests`) + `frontend` `npx tsc --noEmit` và `npx vite build --outDir $env:TEMP\voc-buoc4d-dist` đạt (`dist` gốc không bị ghi đè).

## 1. Danh sách commit cục bộ (theo từng việc H1–H8)

| Việc | Commit | Nội dung chính | File đã sửa |
|---|---|---|---|
| H1 | `29ff851` | Xóa triệt để nội dung qua `_purge_record_content` ở `apply_tombstones`, `ingest_rows` (tombstone lô), `restore_backup`; chặn lưu nội dung khi nhập lại bản ghi đã xóa; `apply_retention` dọn cả dòng `is_deleted = 1` quá hạn, xóa vector & trích dẫn; `export_portable_exit` đếm rò rỉ thật trên cả báo cáo; bật `PRAGMA secure_delete=ON`; cảnh báo khi `restore_backup` không kèm sổ xóa. | `src/voc/store.py`, `src/voc/operations.py` |
| H2 | `b0ed5fb` | Che `text` và `evidence[].quote` trên `GET /api/items` cho `analyst` đồng nhất với `/api/explorer` và `/api/item/<id>`; giới hạn tham số `search` / `q` của `analyst` chỉ tìm theo `record_id`. | `src/voc/store.py`, `src/voc/web/routes/overview.py`, `src/voc/web/adapters.py`, `tests/test_auth_sec.py` |
| H3 | `6661c71` | Đặt ngưỡng `MIN_RAW_RETENTION_DAYS = 30`, `MIN_CORPUS_RETENTION_DAYS = 90` trong `apply_retention`; kiểm tra `dry_run` là boolean JSON thật và bắt buộc `confirm: "XOA"` khi `dry_run=false` trên `POST /api/ops/retention`. | `src/voc/operations.py`, `src/voc/web/routes/admin.py` |
| H4 | `139fa58` | `revoke_user` kiểm tra `normalize_role` trong cùng transaction, chặn khóa quản trị viên hoạt động cuối cùng (HTTP 400), vẫn cho phép thu hồi phiên (`deactivate_user=false`), trả HTTP 404 khi username không tồn tại. | `src/voc/auth.py` |
| H5 | `13da57c` | Chặn `analyst` xuất báo cáo chưa `approved` (403); khi bỏ trống `report_id` chọn bản `approved` mới nhất hoặc 404; bỏ hẳn phần tử trích dẫn `restricted` khỏi `GET /api/reports` & bản xuất cho `analyst`; ghi rõ trạng thái chưa duyệt trên CSV/Markdown/PDF/JSON; ẩn nút xuất trên `ReportsView.tsx` khi `analyst` xem báo cáo chưa duyệt. | `src/voc/reporting.py`, `src/voc/store.py`, `src/voc/web/routes/reports.py`, `src/voc/web/adapters.py`, `src/voc/pdf_export.py`, `frontend/src/views/ReportsView.tsx`, `tests/test_merged_rfp_compliance.py` |
| H6 | `353de69` | Áp dụng `ALLOWED_ACTION_TRANSITIONS`; bắt buộc `outcome_note` / `implementation_evidence` khi chuyển sang `implemented` / `completed`; kiểm tra `evidence_ref` dạng mã bản ghi (tồn tại, chưa xóa, có quyền xem) với 1 thông báo 400 đồng nhất; bổ sung bước nhập ghi chú triển khai trên `ActionDecisionDialog.tsx` & `ReportsView.tsx`. | `src/voc/store.py`, `src/voc/web/routes/reports.py`, `frontend/src/components/ActionDecisionDialog.tsx`, `frontend/src/views/ReportsView.tsx`, `tests/test_web.py`, `tests/test_merged_rfp_compliance.py` |
| H7 | `f7fdd09` | Thêm `created_by`, `approved_by`, `approved_at` qua `_ensure_columns`; ghi nhận người duyệt, yêu cầu ghi chú >= 5 ký tự và trả `self_approved: true` khi tự duyệt; hiển thị người duyệt và dấu tự duyệt trong CSV/Markdown/PDF/JSON; chặn sửa `notes` báo cáo đã `approved` bằng cách gửi lại `approved`. | `src/voc/store.py`, `src/voc/web/routes/reports.py`, `src/voc/web/adapters.py`, `src/voc/pdf_export.py`, `tests/test_merged_rfp_compliance.py` |
| H8 | `4cf5434` | (1) Bỏ `"trợ lý AI"`, `"hệ thống AI"`, `"mô hình AI"` và `"AI"` viết hoa khỏi `_is_staff_ranking_question`; (2) Thu hẹp `P15` (`dừng hoàn toàn`) bỏ qua `"tạm dừng hoàn toàn"` / ngữ cảnh lịch bảo trì; (3) Yêu cầu ngữ cảnh giao hàng trong cùng vế câu cho từ `"trễ"` thuộc `delivery_communication`. | `src/voc/ai/guarded_adapter.py`, `src/voc/rules.py` |
| Test & Báo cáo | *(commit cuối)* | Bổ sung `tests/test_buoc4d_lifecycle_access.py`, cập nhật `docs/rfp-traceability.csv`, cập nhật 2 test cũ cho H5/H6, và ghi báo cáo này. | `tests/test_buoc4d_lifecycle_access.py`, `tests/test_action_register_ins06.py`, `tests/test_phase1a_rbac.py`, `docs/rfp-traceability.csv`, `docs/evidence/BUOC_4D/REPORT.md` |

## 2. Bảng trước / sau cho H1–H8

| Hạng mục | Trước Bước 4D | Sau Bước 4D |
|---|---|---|
| **H1 (SEC 06, DAT 08)** | `apply_tombstones` chỉ đặt `is_deleted=1`; nội dung còn trong `items.text`, `raw_records`, `feedback_embedding`, `reports.*`; `export_portable_exit` ghi cứng `tombstoned_leak_count: 0`; `apply_retention` bỏ qua `is_deleted=1`. | `_purge_record_content` xóa sạch mọi cột nội dung/suy dẫn ở `items`, xóa `raw_records` & `feedback_embedding`, thay trích dẫn ở `reports` bằng `"[Đã xóa theo yêu cầu]"`; nhập lại bản ghi đã xóa không lưu nội dung; `apply_retention` dọn cả `is_deleted=1` quá hạn; `restore_backup` gọi purge và cảnh báo khi thiếu ledger; `export_portable_exit` quét cả báo cáo; bật `PRAGMA secure_delete=ON`. Lưu ý: bản sao lưu cũ tạo trước thời điểm xóa vẫn chứa nội dung cho tới khi khôi phục kèm `deletion_ledger`. |
| **H2 (SEC 01, SEC 04)** | `GET /api/items` trả nguyên văn đã che SĐT/email (`mask_pii`) cho `analyst`; `search`/`q` tìm được theo nội dung gốc. | `GET /api/items` che nguyên văn & `evidence[].quote` cho `analyst` giống `/api/explorer`; `search`/`q` của `analyst` chỉ tìm theo `record_id`; Copilot cho `analyst` không trả trích dẫn nguyên văn. |
| **H3 (SEC 06)** | `apply_retention` và `POST /api/ops/retention` nhận số ngày âm (`-1`) và xóa sạch dữ liệu không cần xác nhận. | Bắt buộc số nguyên `raw_days >= 30`, `corpus_days >= 90`; `dry_run` phải là boolean JSON thật; khi `dry_run=false` bắt buộc `confirm: "XOA"`. |
| **H4 (SEC 02)** | Khóa lần lượt `admin` và `administrator` đều trả 200; username không tồn tại trả 200. | Chặn khóa quản trị viên hoạt động cuối cùng (HTTP 400); chỉ thu hồi phiên vẫn cho phép; username không tồn tại trả HTTP 404. |
| **H5 (SEC 01, SEC 04, INS 05)** | `analyst` xuất được báo cáo `draft` và thấy `record_id` của bản ghi `restricted` trong trích dẫn báo cáo. | `analyst` bị chặn 403 khi xuất báo cáo chưa `approved` (bỏ `report_id` lấy bản `approved` mới nhất hoặc 404); bỏ hẳn trích dẫn `restricted` cho `analyst`; bản xuất chưa duyệt ghi rõ cảnh báo trạng thái trên CSV/Markdown/PDF/JSON; `ReportsView.tsx` ẩn nút xuất khi `analyst` xem báo cáo chưa duyệt. |
| **H6 (INS 06, INS 07)** | Cho phép nhảy trạng thái tùy ý (`proposed -> outcome_reviewed`, `rejected -> implemented`); chấp nhận `evidence_ref` không tồn tại. | Chặn chuyển trạng thái ngoài `ALLOWED_ACTION_TRANSITIONS`; bắt buộc `outcome_note` khi sang `implemented`/`completed`; `evidence_ref` dạng mã bản ghi phải tồn tại, chưa xóa và người tạo có quyền xem (cùng 1 thông báo 400). Các dạng không phải mã bản ghi vẫn được chấp nhận: rỗng `""`, tên chủ đề (`delivery_communication`…), mã báo cáo (`BC-...`, `RPT-...`), nhóm (`GRP-...`), hoặc nhãn tự do. |
| **H7 (INS 05)** | Báo cáo chỉ lưu `created_by_role`; người tạo tự duyệt không có dấu vết và có thể gửi lại `approved` để đổi `notes`. | Lưu `created_by`, `approved_by`, `approved_at` (di trú `_ensure_columns` tương thích DB cũ); tự duyệt bắt buộc `notes >= 5` ký tự và gắn `self_approved: true`; hiển thị trong bản xuất; khóa sửa `notes` sau khi đã `approved`. |
| **H8 (3 lỗi 4C)** | (1) `"Trợ lý AI đánh giá chủ đề nào tốt nhất?"` bị chặn nhầm; (2) `"Lịch bảo trì tạm dừng hoàn toàn..."` bị gắn cờ `P15`; (3) `"Tổ bảo trì đến trễ 2 ngày."` bị gắn `delivery_communication`. | (1) Không chặn `"Trợ lý AI..."`, vẫn chặn `"Ai xử lý tệ nhất..."` và `"ai lam te nhat"`; (2) `P15` bỏ qua `"tạm dừng hoàn toàn"` / ngữ cảnh lịch bảo trì, vẫn gắn `"Dây chuyền phải dừng hoàn toàn 2 ngày"` & `"Máy dừng hoàn toàn"`; (3) `"trễ"` chỉ gắn `delivery_communication` khi cùng vế có ngữ cảnh giao hàng. |

## 3. Đo đạc H8.3 trên bản sao tạm `data/seed/voc_demo.db`

- Tổng số bản ghi `accepted` (`is_deleted = 0 AND is_latest_version = 1`): **897**
- Số bản ghi gắn `delivery_communication` **trước** H8.3: **236**
- Số bản ghi gắn `delivery_communication` **sau** H8.3: **236**
- Mức giảm: **0.00%** (nhỏ hơn ngưỡng 15% nên đã giữ và commit H8.3).

## 4. Các test cũ đã sửa và lý do

1. `tests/test_auth_sec.py::test_sec04_server_side_strips_suppressed_numbers_and_redacts_analyst_items`: Trước đây khẳng định `analyst` đọc `/api/items` thấy `[PHONE]`/`[EMAIL]` trong `text`; đã sửa thành kiểm tra placeholder che nguyên văn `[SEC 04: Nội dung chi tiết cần quyền Reviewer hoặc Administrator]` và `evidence[].quote == ""` theo yêu cầu H2.
2. `tests/test_merged_rfp_compliance.py::test_del03_pdf_and_csv_export`: Trước đây cho `analyst` xuất CSV trên báo cáo `draft`; đã sửa thành kiểm tra `analyst` bị chặn `403` trên `draft`, sau đó Reviewer duyệt rồi `analyst` xuất `200` theo H5.
3. `tests/test_merged_rfp_compliance.py::test_ins05_to_07_five_report_states_and_four_action_stages`: Bổ sung `notes` >= 5 ký tự khi `reviewer` tự duyệt báo cáo theo H7 và bổ sung `outcome_note` khi chuyển hành động sang `implemented` theo H6.
4. `tests/test_web.py::test_rbac_sec01_and_sec04_disclosure_controls`: Sửa luồng hành động từ nhảy thẳng `proposed -> completed` thành `proposed -> accepted -> completed` theo bảng chuyển trạng thái H6.
5. `tests/test_phase1a_rbac.py::test_sec003_and_sec008_reports_rbac_and_export_404`: Sửa kiểm tra `analyst` bị `403` khi xuất báo cáo `draft`, và `200` sau khi báo cáo được `approved` theo H5.
6. `tests/test_action_register_ins06.py` (`ActionRegisterStoreTests.setUp` và `test_later_stages_keep_the_decision_reason`): Nạp bản ghi `REC_SC_00003` trong `setUp` để khớp kiểm tra `evidence_ref` H6, và truyền `outcome_note` khi chuyển sang `implemented` theo H6.

## 5. Phần bỏ lại / chưa kiểm chứng

- **Bỏ lại:** Không có hạng mục nào bị bỏ lại.
- **Chưa kiểm chứng trực tiếp:** Chưa mở trình duyệt E2E trên UI `ReportsView.tsx` và `ActionDecisionDialog.tsx` (đã kiểm chứng biên dịch TypeScript `npx tsc --noEmit` và đóng gói `npx vite build` thành công vào thư mục tạm).
