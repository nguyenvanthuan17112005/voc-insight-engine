# Tài Liệu Bảo Vệ Đồ Án AI-12 — SongNhat VoC Insight Engine

## 1. Kiến trúc Hệ thống (Production-Ready Stack)
- **Frontend**: React 19 + TypeScript + Tailwind CSS + Shadcn UI (giao diện chuẩn ByteVox Echo, hỗ trợ Light/Dark Mode & Responsive).
- **Backend API & Gateway**: Rust (Axum + Tokio + SQLx) phục vụ REST API, RBAC, đếm xác định từ PostgreSQL và phục vụ static SPA.
- **Database**: PostgreSQL 16 (lưu trữ `batches`, `items`, `labels`, `snapshots`, `reviewer_corrections`, `report_registry`, `action_register`, `quarantine_items`).
- **AI & Core Engine**: Python 5-Layer Core (`src/voc/` + `5_layer_core/` + `voc_ai_bridge`) chạy như một microservice nội bộ, hỗ trợ **Local-First AI** (Lexicon Baseline, Ollama Local LLM, Colab Pro PhoBERT checkpoint).
- **Deployment**: Đóng gói đồng bộ bằng **Docker Compose** (`db`, `ai-engine`, `backend`).

## 2. Luồng Xử Lý 5 Layer Chuẩn RFP
1. **Layer 1 (`Controlled Intake`)**: Kiểm định 3 schema CSV tĩnh, loại trùng SHA-256, che PII, không cắt cụt văn bản >8,000 ký tự (đưa vào `Quarantine Queue`), quét từ khóa an toàn `ANL-05`.
2. **Layer 2 (`NLP Classification`)**: Chuẩn hóa Unicode NFC, tách chủ đề đa nhãn + cảm xúc khía cạnh (ABSA) có xử lý phủ định tiếng Việt (`VN-01`), trích xuất `evidence_span` + `[span_start:span_end]`.
3. **Layer 3 (`Deterministic Measurement`)**: Tách biệt hoàn toàn luồng đếm SQL khỏi AI — tách riêng `Item`, `Case`, `Known Customer` (`DAT-06`), tính Survey NPS chỉ từ trường `rating` (`ANL-07`).
4. **Layer 4 (`Insight Workspace`)**: Tìm kiếm phân quyền, drilldown từ số liệu thống kê về đúng câu trích dẫn gốc (`INS-02`), tổng hợp báo cáo có trích dẫn.
5. **Layer 5 (`Human Review & Governance`)**: Hàng đợi Staff Review (`Approve` / `Edit` / `Reject` bắt buộc lý do), ghi Audit Trail bất biến, tự động `supersede` báo cáo cũ khi nhãn đổi, và quản lý `Internal Action Register` (không ghi ngược CRM).

## 3. Điểm Nổi Bật Về AI & Kiểm Soát Rủi Ro
- **Deterministic vs AI Separation**: AI không bao giờ tự cộng số liệu hay suy diễn NPS/CSAT.
- **Safety Priority Rule (`ANL-05`)**: Cờ cảnh báo an toàn (`cháy`, `nổ`, `chập điện`, `quá nhiệt`, `mùi khét`, `dừng dây chuyền`) chạy bằng luật xác định, không bao giờ bị tắt bởi độ tự tin thấp của mô hình.
- **Zero Vendor Lock-in & Local-First**: Chạy hoàn toàn offline không tốn phí API, dễ dàng cắm thêm checkpoint PhoBERT huấn luyện từ Colab Pro (`models/phobert_voc/`).
- **Khóa cứng 6 vùng loại trừ (`EX-01` → `EX-06`)**: Không xử lý ghi âm trực tiếp, không tự nhắn tin khách, không ghi ngược CRM, không tự kết luận nguyên nhân gốc rễ, không tư vấn kỹ thuật, không chấm KPI nhân viên.

## 4. Hạn Chế Hiện Tại & Hướng Phát Triển
- Dữ liệu hiện tại là **Synthetic B2B Pilot (891 items)**; cần nạp dữ liệu thật sau mốc G0/G1.
- Baseline từ điển đạt **97.96% Safety Recall (`AT-03`)** nhưng `Sentiment Macro F1` (`AT-02: 0.3492`) còn thấp ở nhãn `mixed` — cần fine-tune PhoBERT trên tập dữ liệu gán nhãn thật.
- RBAC hiện dùng header `X-Voc-Role` cho demo; cần tích hợp JWT/SSO nội bộ trước khi golive.
