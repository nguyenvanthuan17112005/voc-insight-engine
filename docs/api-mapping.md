# Ánh xạ API Frontend A → Lõi B (`docs/api-mapping.md`)

Tài liệu này mô tả ánh xạ từ các endpoint của Frontend React (Dự án A) sang lõi Python stdlib + SQLite (Dự án B) tại `src/voc/web/app.py` và `src/voc/web/adapters.py`.

## Nguyên tắc bảo mật & RBAC (`SEC 01–04`, `SEC 07`)
- **3 vai trò duy nhất**: `analyst`, `reviewer`, `administrator` (tương thích ngược với tài khoản `admin` trong test lõi B; loại bỏ hoàn toàn `viewer`).
- **Xác thực**: Chỉ dùng `Authorization: Bearer <token>` hoặc HttpOnly Cookie `voc_session` được xác thực PBKDF2 + DB session phía server. **Bỏ qua hoàn toàn header `X-Voc-Role` từ client**.
- **Vá lỗ hổng A**: `POST /api/reports/generate` kiểm quyền phía server (`analyst`, `reviewer`, `administrator` được tạo `draft`; chỉ `reviewer`/`administrator` được chuyển `approved`/`rejected`/`superseded`).

## Bảng ánh xạ Endpoint

| Frontend A Endpoint | Method | Backend Core B / Adapter | Vai trò được phép | Ghi chú tuân thủ RFP |
|---|---|---|---|---|
| `/api/auth/login` | `POST` | `VocStore.login` | Công khai | Chấp nhận `administrator`/`admin`, `reviewer`, `analyst`; trả `{token, role, username}` |
| `/api/auth/logout` | `POST` | `VocStore.logout` | Mọi phiên hợp lệ | Thu hồi phiên tức thời (`SEC 02`) |
| `/api/auth/me` | `GET` | `VocStore.resolve_session` | Mọi phiên hợp lệ | Kiểm tra `revoked_at` & `expires_at` mỗi lần gọi |
| `/api/overview` | `GET` | `adapters.build_overview_payload` | `analyst`, `reviewer`, `administrator` | Tách `item/case/customer`, `SEC 04` `<5` suppression, `unanalyzed`, `missing_sources`, `synthetic_notice` |
| `/api/explorer` | `GET` | `adapters.build_explorer_payload` | `analyst`, `reviewer`, `administrator` | Lọc theo `period`, `site`, `channel`, `product_id`, `theme_id`, `sentiment`, `priority_only`, `q`, `page` |
| `/api/item/<record_id>` | `GET` | `adapters.build_item_payload` | `analyst`, `reviewer`, `administrator` | Kiểm quyền nguồn/case; trả nguyên văn đã che PII + `aspects` + `evidence_span` |
| `/api/review/queue` | `GET` | `adapters.build_review_queue_payload` | `analyst`, `reviewer`, `administrator` | Trả hàng đợi `needs_review` + `unanalyzed` |
| `/api/review/decision` | `POST` | `store.review_item` / `store.update_themes` | `reviewer`, `administrator` | Bắt buộc có `reason` khi chỉnh sửa (`INS 08`); làm mới tổng hợp & đánh dấu `superseded` nếu cần |
| `/api/intake` | `GET` | `adapters.build_intake_payload` | `analyst`, `reviewer`, `administrator` | Lịch sử batch, `expected/received/accepted/quarantined`, `missing_sources` |
| `/api/intake/validate` | `POST` | `validator.validate_rows` | `analyst`, `reviewer`, `administrator` | Kiểm tra 3 schema CSV UTF-8; không cắt cụt ngầm (`DAT 03`) |
| `/api/intake/ingest` | `POST` | `store.ingest_csv` | `analyst`, `reviewer`, `administrator` | Idempotent retry, che PII, quét cờ ưu tiên độc lập (`ANL 05`) |
| `/api/reports` | `GET` | `adapters.build_reports_payload` | `analyst`, `reviewer`, `administrator` | Danh sách báo cáo 5 trạng thái (`draft`, `under_review`, `approved`, `rejected`, `superseded`) |
| `/api/reports/generate` | `POST` | `store.create_report` | `analyst`, `reviewer`, `administrator` | **Kiểm quyền server-side**; gắn phiên bản snapshot/evidence/policy |
| `/api/reports/<id>/transition` | `POST` | `store.update_report_status` | `analyst` (submit), `reviewer`/`administrator` (approve/reject/supersede) | Đúng 5 trạng thái `INS 05` |
| `/api/reports/export` | `GET` | `pdf_export.render_report_pdf` / CSV / JSON / MD | `analyst`, `reviewer`, `administrator` | Hỗ trợ `format=pdf|csv|json|markdown` (`DEL 03`); che thông tin liên hệ |
| `/api/actions` & `/api/actions/<id>` | `GET`/`POST` | `store.list_actions` / `create_action` / `update_action_status` | `analyst` (xem/đề xuất), `reviewer`/`administrator` (duyệt/cập nhật) | Đủ 4 mức tách biệt: `proposed`, `accepted`, `implemented`, `outcome_reviewed` (`INS 06–07`) |
| `/api/governance` | `GET` | `adapters.build_governance_payload` | `reviewer`, `administrator` (audit), mọi vai trò (policy) | Compliance, audit logs, invalidations, tombstones, retention/backup info |
| `/api/ai/providers`, `/api/ai/evaluation`, `/api/ai/analyze`, `/api/intelligence/summary`, `/api/copilot/ask` | `GET`/`POST` | `voc.ai.guarded_adapter` | `analyst`, `reviewer`, `administrator` | Qua `mask_pii` + `detect_prompt_injection` + deterministic SQL counts; AI lỗi vẫn chạy tìm kiếm & số liệu (`NFR 04`) |
