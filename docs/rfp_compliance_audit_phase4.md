# Bảng Đối Chiếu Tuân Thủ RFP SongNhat (Phase 4 Audit)

> **Hệ thống:** SongNhat Voice of Customer Insight Engine (Đề tài AI-12)  
> **Stack thực tế:** React + TypeScript + Shadcn UI → Rust (Axum + Tokio + SQLx) → PostgreSQL 16 + Python 5-Layer Core  
> **Lưu ý dữ liệu:** Các số liệu hiện tại chạy trên tập **Synthetic B2B Pilot (891 bản ghi hợp lệ)**, được gắn nhãn rõ trên giao diện và báo cáo.

---

## 1. Bảng Trạng Thái Theo Nhóm Yêu Cầu RFP

| Nhóm | Yêu cầu trọng tâm | Trạng thái | Ghi chú triển khai & Minh chứng |
|---|---|---|---|
| **DAT** (DAT-01..08) | Lineage, 3 CSV schemas, không cắt cụt text >8,000 ký tự, tách Item/Case/Customer, loại trùng SHA-256, tách ngày unknown, invalidation/tombstones | **Đã hoàn thành** | `src/voc/validator.py`, `5_layer_core/1_controlled_intake`, PostgreSQL `items`/`batches`/`quarantine_items`, UI `Intake & Quarantine`. |
| **ANL** (ANL-01..08) | Pluggable classifier, multi-label theme + exact span, ABSA 4 nhãn + phủ định, tách attribution, cờ an toàn `ANL-05` độc lập, Survey NPS chỉ từ `rating` (`ANL-07`) | **Đã hoàn thành** | `5_layer_core/2_nlp_classification`, `src/voc_app/ai_providers.py`, `routes.rs` (SQLx deterministic NPS), UI `Themes & Sentiment` + `Priority & Allegations`. |
| **INS** (INS-01..08) | Báo cáo có trích dẫn nguồn, drilldown về câu gốc, workflow `draft → under_review → approved / superseded`, Action Register nội bộ (`INS-06/07`), Staff Review + Audit Trail (`INS-08`) | **Đã hoàn thành** | `5_layer_core/4_insight_workspace` & `5_human_review_governance`, PostgreSQL `report_registry` / `action_register` / `reviewer_corrections`, UI `EvidenceDrawer`, `ReviewView`, `ReportsView`. |
| **SEC** (RBAC & PII) | Che PII (email, SĐT, chữ ký), phân quyền RBAC tối đa 3 vai trò (`admin`, `reviewer`, `viewer`), không rò rỉ dữ liệu ngoài kênh được phép | **Đã hoàn thành** | `redact_pii()` ở Layer 1, kiểm tra `X-Voc-Role` ở `routes.rs` (`allowed_channels`, `can_review`, `can_approve_reports`, `can_run_intake`). *Cần tích hợp SSO/JWT doanh nghiệp khi lên Production.* |
| **VN** (VN-01) | Tiếng Việt Unicode NFC, không dấu/viết tắt, từ phủ định (`không chậm`, `chưa ổn`), thuật ngữ thiết bị công nghiệp (`ABB-ACS580`, `DODGE-SLEEVOIL`) | **Đã hoàn thành** | `normalize_nfc()`, `NEGATION_WORDS`, `score_local_sentiment()` ở Layer 2. |
| **AT** (AT-01..03) | Đánh giá Theme Macro F1 (`AT-01`), Sentiment Macro F1 (`AT-02`), Safety Recall (`AT-03`), và đánh giá độc lập | **Hoàn thành một phần (Cần dữ liệu thật & Đánh giá độc lập)** | Đã có màn hình `AI Acceptance Benchmark` hiển thị số đo thực trên tập tổng hợp (`AT-01: 0.6052`, `AT-02: 0.3492`, `AT-03: 97.96%`). Cần dữ liệu thật SongNhat sau G0/G1 và reviewer độc lập để nghiệm thu. |
| **DEL** (DEL & Exclusions) | Khóa cứng 6 vùng loại trừ (`EX-01` → `EX-06`), đóng gói Docker Compose, tài liệu bàn giao | **Đã hoàn thành** | `docker-compose.yml` (3 containers), `EX-01..06` hiển thị ở `Audit & Governance`, `docs/defense_brief_ai12.md`, `docs/demo_script_ai12.md`. |
| **NFR** (Hiệu năng & Vận hành) | Batch <= 1,000 items/ngày, 15 người dùng / 5 concurrent sessions, lưu trữ bền vững, backup/recovery | **Hoàn thành một phần (Cần Load/Recovery Test thực tế)** | Rust Axum + PostgreSQL đáp ứng tốt ngưỡng tải pilot; cần chạy load test & diễn tập recovery theo lộ trình tuần 9–12. |

---

## 2. Những Hạng Mục Cần Dữ Liệu Thật & Đánh Giá Độc Lập
1. **Chốt Taxonomy & Từ điển ngành tại G0/G1**: Xác nhận 3 schema xuất thực tế từ hệ thống của SongNhat.
2. **Fine-tune PhoBERT trên Colab Pro**: Hiện `AT-02 Sentiment Macro F1` ở mức baseline từ điển (`0.3492`, đặc biệt nhãn `mixed: 0.0076`) — cần tập gán nhãn thật của SongNhat để fine-tune PhoBERT và nạp vào `models/phobert_voc/`.
3. **Đánh giá độc lập (G3)**: 20 ngày làm việc quan sát thực tế và chấm chéo bởi QA/Reviewers độc lập của SongNhat.
