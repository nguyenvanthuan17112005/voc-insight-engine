# Kịch Bản Demo Trực Tiếp (Demo Script — AI-12)

> **URL hệ thống (Docker Compose):** `http://127.0.0.1:8080`  
> **Thời lượng dự kiến:** 5–7 phút

---

## Bước 1: Import CSV & Controlled Intake (`Intake & Quarantine`)
1. Mở tab **Intake & Quarantine** trên thanh menu trái.
2. Chỉ ra bảng **Batch Reconciliation (`DAT-02`)** và **Quarantine Queue** (giải thích các ca bẫy bị chặn: thiếu text, sai `author_role`, vượt 8,000 ký tự không bị cắt cụt ngầm).
3. Chọn schema `service_case_feedback`, chọn file `data/sample/service_case_feedback.csv`, bấm **Kiểm định CSV** → cho thấy kết quả kiểm định tức thì (`accepted: 7, quarantined: 1, duplicate_retries: 1`).
4. Bấm **Nạp & Chạy Pipeline 5-Layer** để chạy thật qua Python Core + AI Engine và cập nhật PostgreSQL.

## Bước 2: AI Analysis & Benchmark (`Themes & Sentiment`)
1. Chuyển sang tab **Themes & Sentiment**.
2. Giới thiệu **Local-First & Pluggable AI Providers** (Lexicon Baseline đang `ONLINE`, sẵn sàng cắm Ollama Local hoặc Colab Pro PhoBERT).
3. Tại **Live Vietnamese ABSA & Priority Sandbox**, giữ nguyên câu mẫu có phủ định & từ khóa an toàn (`"Motor ABB bị nóng bất thường và có mùi khét nhưng đội kỹ thuật hỗ trợ rất nhiệt tình, giao hàng không chậm."`) → bấm **Phân tích ngay**.
4. Chỉ ra AI bắt đúng `PRIORITY: overheat, fire_hazard` (`ANL-05`) và xử lý phủ định `"không chậm"` → `positive` (`VN-01`).
5. Cuộn xuống phần **AI Acceptance Benchmark (`AT-01`, `AT-02`, `AT-03`)** trình bày trung thực số đo baseline trên tập giả lập.

## Bước 3: Human-in-the-Loop Review (`Staff Review (HITL)`)
1. Chuyển sang tab **Staff Review (HITL)** (lưu ý các ca có cờ `PRIORITY` được xếp lên đầu).
2. Thử bấm **✎ Edit** khi chưa nhập lý do → hệ thống chặn đúng chuẩn `INS-08` (*Reason is mandatory*).
3. Nhập lý do (ví dụ: `"Xác nhận phân loại sau khi đọc biên bản"`), chọn nhãn mới và bấm **✎ Edit** (hoặc **✓ Approve**).
4. Mở tab **Audit & Governance** để chứng minh quyết định vừa sửa đã được ghi vào **Audit Trail Log** và 6 ranh giới cấm (`EX-01` → `EX-06`) đang được khóa cứng.

## Bước 4: Dashboard & Source-Cited Drilldown (`Overview` → `Feedback Explorer`)
1. Quay lại **Overview** (trình diễn chuyển đổi **Light / Dark Mode** ở góc trên phải).
2. Chỉ ra 5 KPI tách riêng **Items / Cases / Known Customers** (`DAT-06`) và **Survey NPS** chỉ tính từ `rating` (`ANL-07`).
3. Lọc theo `Channel = email` (số liệu cập nhật ngay từ PostgreSQL), rồi bấm **Reset**.
4. Click vào một ô trong **Top Themes** → nhảy thẳng sang **Feedback Explorer**, bấm **Chi tiết** trên một dòng để mở **Source-Cited Evidence Drawer** xem văn bản gốc đã che PII kèm phần tô sáng `evidence_span`.

## Bước 5: Report Lifecycle, Export & Action Register (`Reports & Export`)
1. Chuyển sang tab **Reports & Export**.
2. Bấm **+ Tạo báo cáo mới** → bấm **Approve** để duyệt báo cáo với Named Owner (`INS-05`).
3. Thử bấm **⬇ Markdown** hoặc **⬇ Claims CSV** để tải báo cáo thực tế.
4. Tại **Internal Action Register (`INS-06`, `EX-03`)**, nhập một đề xuất cải tiến nội bộ → bấm **Thêm** → bấm **Accept** / **Done** để minh họa vòng đời theo dõi hành động nội bộ (không ghi ngược vào CRM).

## Bước 6: Kiểm chứng RBAC (Phân quyền)
1. Ở góc dưới bên trái Sidebar, đổi **Vai trò truy cập** từ `Admin / VoC Lead` sang `Restricted Viewer`.
2. Quay lại **Overview** → chỉ còn **294 items** thuộc các kênh dịch vụ (`ticket`, `service_sheet`, `portal`), ẩn hoàn toàn `email` và `survey`.
