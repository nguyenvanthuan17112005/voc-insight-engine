# Luồng Dữ liệu & Danh sách Subprocessor (SEC 05 / SEC 08)

Tài liệu này mô tả đầy đủ luồng dữ liệu, ranh giới truyền tải, nhà cung cấp xử lý phụ (subprocessor) và kiểm soát bảo mật của hệ thống **SongNhat VoC Insight Engine (Merged)**.

## 1. Luồng dữ liệu chính (Local-First)

1. **Nhập liệu CSV UTF-8 (`DAT 01–02`)**:
   - Chỉ nhận 3 schema: `service_case_feedback`, `curated_correspondence`, `survey_response`.
   - Kiểm tra định dạng, ghi nhận batch manifest, tombstone và đối soát `expected / received / accepted / quarantined`.
   - Lưu trữ cục bộ trong SQLite (`src/voc/store.py`).
2. **Quét ưu tiên & Luật xác định (`ANL 05`, `DAT 03`)**:
   - Chạy hoàn toàn nội bộ bằng Python stdlib (`src/voc/rules.py`).
   - `scan_priority_only` chạy trên toàn bộ văn bản được phép, độc lập với AI và không bị tắt bởi độ tin cậy thấp hay prompt injection.
3. **Lớp AI có rào chắn (`src/voc/ai/guarded_adapter.py`)**:
   - Trước khi gọi bất kỳ mô hình AI nào (nội bộ hoặc bên ngoài), văn bản bắt buộc đi qua:
     - `pii.mask_pii()` (ẩn email, SĐT, CCCD/ID, tên chữ ký — `SEC 03`).
     - `pii.detect_prompt_injection()` + `pii.frame_untrusted_text_for_ai()` (`SEC 07`).
     - Giới hạn `<= 2` pass, `<= 4.000` input tokens, `<= 600` output tokens (`DAT 03`).
   - Nếu vượt ngưỡng hoặc provider ngoại tuyến/chưa cấu hình: tự động fallback về bộ luật xác định, không dựng giả kết quả AI.
4. **Phân quyền & Che giấu dữ liệu (`SEC 01`, `SEC 04`)**:
   - Xác thực Bearer token phía server; bỏ qua mọi header vai trò tự khai báo từ client (`X-Voc-Role`).
   - 3 vai trò duy nhất: `administrator`, `reviewer`, `analyst`.
   - Ngưỡng tối thiểu `k >= 5` khách hàng phân biệt cho số liệu chia sẻ và kiểm soát sai phân giữa các kỳ.

## 2. Subprocessor & Ranh giới mạng (`SEC 05 / SEC 08`)

| Thành phần | Chế độ mặc định | Dữ liệu rời máy chủ? | Ghi chú tuân thủ |
|---|---|---|---|
| Core Backend + SQLite (`src/voc/`) | Bật (Local) | Không | Chạy hoàn toàn nội bộ, zero external pip dependencies |
| Frontend React 19 (`frontend/dist/`) | Bật (Local SPA) | Không | Giao tiếp qua `/api/*` nội bộ; font Google chỉ tải trình duyệt nếu có internet |
| Hybrid Classifier (`src/voc/ai/hybrid_classifier.py`) | Tùy chọn (Local) | Không | Cần `numpy` & split nội bộ; tự fallback nếu thiếu |
| External LLM Provider (`VOC_AI_API_URL`) | **Tắt (Offline)** | Chỉ khi admin cấu hình | Chỉ nhận văn bản đã ẩn PII và đóng khung `<FEEDBACK_DATA>`; không dùng dữ liệu khách hàng để huấn luyện (`SEC 03`) |
| Customer Portal / Webhook (`/customer`, `/api/webhook`) | Tắt khi `VOC_CORE_STRICT=true` | Không | Ngoài phạm vi core (`OPT`); trả `403` khi bật chế độ nghiêm ngặt |
