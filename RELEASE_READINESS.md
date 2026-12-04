# SONGNHAT VOC — RELEASE READINESS REPORT (UI-10)

**Nhánh kiểm thử:** `feature/ui-remaster`  
**Môi trường kiểm thử:** Docker Compose thật (`db-1`, `ai-engine-1`, `backend-1` tại `http://127.0.0.1:8080/`)  
**Kết luận tổng thể:** **PASS cho toàn bộ Frontend (Landing V5.1 & UI-01–UI-10) — BLOCKED FOR PRODUCTION RELEASE do 1 lỗi RBAC ở tầng Backend (`POST /api/reports/generate`).**

---

## 1. Bảng đánh giá nghiệm thu (PASS / FAIL / BLOCKED)

| Nhóm kiểm tra | Trạng thái | Chi tiết xác minh thực tế |
|---|---|---|
| **Visual Quality (Desktop, Tablet, Mobile, Light/Dark, Reduced Motion)** | **PASS** | Đồng nhất emerald SaaS, typography tiếng Việt chuẩn doanh nghiệp, không tràn ngang (`desktopOverflow: false`, `tabletOverflow: false`, `mobileOverflow: false`), nhãn Before/After trên mobile không chồng lấn, `prefers-reduced-motion: reduce` hoạt động đúng. |
| **Landing V5.1 (Hero ASCII, 3D Showcase, Sticky 5-Layer, Bento)** | **PASS** | Đo `rAF` toàn trang (`526` khung hình): `avgFrameMs: 17.59`, `p95FrameMs: 33.3`, ~`57 fps`, `domContentLoadedMs: 213`. Nội dung 5 lớp khớp `5_layer_core/`. |
| **Functional Quality (UI-01–UI-08B)** | **PASS** | Overview (4 ECharts), Explorer + `EvidenceDrawer`, Intake CSV + Quarantine, Human Review, Reports & Export (Markdown/CSV/JSON), AI Copilot + Citations hoạt động với dữ liệu PostgreSQL & AI Core thật (`pageErrors: []`, `consoleErrors: []`, `api5xx: []`). |
| **AI Core (`POST /api/ai/analyze`)** | **PASS** | Khi gửi đúng payload `{ text, provider_id: "hybrid_vietnamese" }`, API trả `200 OK` với `theme_id: "safety_incident"`, `sentiment: "mixed"`, `confidence: 0.92`, `priority_flag: true`, `priority_keywords: ["overheat"]`. |
| **Frontend Security (Chống tự nâng quyền)** | **PASS** | Đã loại bỏ `<select id="workspace-role-select">` trên `Sidebar.tsx`, thay bằng hiển thị chỉ đọc theo vai trò máy chủ xác thực (`Quyền do máy chủ xác thực`). |
| **Backend API RBAC Enforcement** | **FAIL / BLOCKED** | `POST /api/intake/ingest`, `POST /api/review/decision`, `POST /api/actions`, `DELETE /api/item/:id` chặn `viewer` đúng chuẩn (`403`). **Riêng `POST /api/reports/generate` với Bearer token của `viewer` (kèm spoof `X-Voc-Role: admin`) vẫn trả `200 OK`.** |
| **Privacy & Hygiene** | **PASS** | Ảnh `/showcase/*.png` dùng dữ liệu tổng hợp (`CUST_SN_*`, `REC_*`), không lộ PII thật hay token/secret. |

---

## 2. Lỗi cần đội ngũ Backend xử lý trước khi phát hành

1. **`POST /api/reports/generate` thiếu kiểm tra quyền RBAC (`rust_dashboard/src/routes.rs`)**
   - **Hiện tượng:** Tài khoản `viewer` gọi trực tiếp `POST /api/reports/generate` nhận `200 OK` thay vì `403 Forbidden`.
   - **Yêu cầu xử lý:** Kiểm tra vai trò từ `resolve_authenticated_role(&headers)` trong `proxy_reports_generate` và trả `403 Forbidden` đối với `viewer`.

---

## 3. Ghi chú Git Hygiene (Trước khi người dùng xác nhận commit/merge)
- `frontend/tsconfig.tsbuildinfo`: File cache build TypeScript phát sinh cục bộ, không cần đưa vào commit nếu không theo dõi build cache.
- `db/migrations/001_init.sql`, `db/migrations/002_embeddings.sql`: Thay đổi có sẵn trước phiên làm việc, giữ nguyên không chạm tới theo quy tắc `AGENTS.md`.
