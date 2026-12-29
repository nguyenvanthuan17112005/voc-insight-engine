# RFP: [DEL 02](http://127.0.0.1:8000/rfp?q=DEL%2002) Tài liệu Thiết kế Kiến trúc & Đặc tả Kỹ thuật Chi tiết

- **Mã bàn giao RFP**: [`DEL 02`](http://127.0.0.1:8000/rfp?q=DEL%2002) — Design
- **Hệ thống**: SongNhat Vietnam — Voice of Customer (VoC) Insight Engine
- **Phiên bản**: `v1.0` (đồng bộ hoàn toàn với mã nguồn `src/voc/`)
- **Tài liệu liên quan**:
  - [taxonomy_v0.1.csv](../../configs/taxonomy_v0.1.csv) ([`ANL 01`](http://127.0.0.1:8000/rfp?q=ANL%2001) / `Pilot Taxonomy`)
  - [counting-policy.md](../counting-policy.md) ([`DAT 06`](http://127.0.0.1:8000/rfp?q=DAT%2006) / [`ANL 07`](http://127.0.0.1:8000/rfp?q=ANL%2007) / [`INS 04`](http://127.0.0.1:8000/rfp?q=INS%2004))
  - [data-policy.md](../data-policy.md) ([`SEC 03`](http://127.0.0.1:8000/rfp?q=SEC%2003) / [`SEC 05`](http://127.0.0.1:8000/rfp?q=SEC%2005) / [`SEC 06`](http://127.0.0.1:8000/rfp?q=SEC%2006))

---

## 1. Kiến trúc Tổng thể 5 Tầng (5-Layer Core Architecture)

Hệ thống vận hành trên một trục mã nguồn thống nhất `src/voc/` (Python 3.11+ chuẩn, không phụ thuộc framework ngoài, lưu trữ SQLite + tùy chọn AI fallback qua Colab Pro):

```mermaid
flowchart TD
    S1["3 Tệp CSV UTF-8<br/>service_case_feedback<br/>curated_correspondence<br/>survey_responses"] --> L1

    subgraph L1["Tầng 1: Tiếp nhận & Kiểm soát (01_INTAKE — DAT 01..03, 07..08)"]
        V["validator.py + intake_controls.py<br/>Kiểm tra schema, manifest đối soát,<br/>retry idempotent, chặn bản ghi cũ, tombstone"]
        PII["pii.py (SEC 03 / SEC 07)<br/>Ẩn danh PII & phát hiện Prompt Injection"]
    end

    subgraph L2["Tầng 2: Phân loại & Bằng chứng (02_CLASSIFY / 06_LEXICON — ANL 01..05, 08)"]
        R["rules.py<br/>Taxonomy phê duyệt (<=12, >=3 G1),<br/>từ khóa TV có/không dấu, phủ định cục bộ,<br/>cờ ưu tiên an toàn độc lập (AT 03)"]
        AI["ai_client.py (Tùy chọn Colab Pro)<br/>Chặn nhãn lạ -> label_review_backlog.json,<br/>chỉ nhận trích dẫn khớp chuỗi gốc"]
    end

    subgraph L3["Tầng 3: Đo lường Xác định (03_MEASURE — DAT 04..06, ANL 06..07, SEC 04)"]
        C["counting.py + store.py<br/>Tách item / case / known_customer,<br/>Decimal ROUND_HALF_UP, NPS/CSAT thật,<br/>5 lớp bảo vệ SEC 04 server-side"]
    end

    subgraph L4["Tầng 4: Báo cáo Trích dẫn Nguồn (04_REPORTS — INS 01..05)"]
        REP["reporting.py<br/>3 khối tách biệt: Sự kiện / Phản ánh / Giả thuyết,<br/>gắn aggregate_ref + exact character spans,<br/>tự superseded khi dữ liệu đổi"]
    end

    subgraph L5["Tầng 5: Kiểm duyệt, Hành động & Quản trị (05_REVIEW / 07_RFP_MAP)"]
        REV["Human Review & Action Register (INS 06..08)<br/>Sửa nhãn (không tự retrain), sổ hành động nội bộ"]
        GOV["compliance.py + operations.py (SEC 01, 02, 06, DEL 06)<br/>PBKDF2 Auth, RBAC, Audit Log, Backup/Restore, Exit ZIP"]
    end

    L1 --> L2 --> L3 --> L4 --> L5
    L5 -.->|"Hiệu chỉnh nhãn / Tombstone -> Superseded"| L3
```

---

## 2. Lược đồ Dữ liệu Đầu vào & Kiểm soát Tiếp nhận ([`DAT 01`](http://127.0.0.1:8000/rfp?q=DAT%2001)–[`DAT 08`](http://127.0.0.1:8000/rfp?q=DAT%2008))

### 2.1. Ba lược đồ CSV UTF-8 (`src/voc/schemas.py`)
1. `service_case_feedback`: phản hồi gắn với sự vụ dịch vụ (`case_key`, `customer_key`, `event_date`, `text`, `author_role`, `access_label`, ...).
2. `curated_correspondence`: thư từ / email B2B đã sàng lọc có quyền xử lý.
3. `survey_responses`: điểm khảo sát thật (`rating_value`, `rating_scale`: `0-10` cho NPS hoặc `1-5` cho CSAT) và nhận xét tự do (bản ghi chỉ có rating hợp lệ vẫn được tính vào công thức khảo sát).

### 2.2. Kiểm soát toàn vẹn & vòng đời dữ liệu
- **Truy xuất nguồn gốc ([`DAT 01`](http://127.0.0.1:8000/rfp?q=DAT%2001))**: Lưu nguyên bản không sửa (`raw_records` append-only) kèm `source_key`, `batch_id`, `record_version`, `event_date`, `extraction_time`, `import_time`, `channel`, `author_role`, `audience`, `access_label`.
- **Đối soát lô & Idempotency ([`DAT 02`](http://127.0.0.1:8000/rfp?q=DAT%2002))**: Đối soát `expected / received / accepted / quarantined / duplicate_retries`; chặn ghi đè phiên bản cũ (`late_file_older_version`); xóa dữ liệu phải dùng `tombstone` tường minh, không suy diễn từ việc thiếu dòng.
- **Giới hạn văn bản ([`DAT 03`](http://127.0.0.1:8000/rfp?q=DAT%2003))**: Không cắt cụt âm thầm. Bản ghi `> 8000` ký tự vào hàng cách ly (`quarantined`) nhưng vẫn quét cờ ưu tiên an toàn; bản ghi `> 4000` token tạm giữ bước gọi AI.
- **Tự động vô hiệu hóa báo cáo ([`DAT 08`](http://127.0.0.1:8000/rfp?q=DAT%2008), [`INS 05`](http://127.0.0.1:8000/rfp?q=INS%2005))**: Mọi thao tác sửa nguồn, sửa nhãn, gom nhóm/hoàn tác hoặc xóa tombstone tự động chuyển báo cáo `approved`/`draft` liên quan sang `superseded`.

---

## 3. Mô hình Taxonomy, Phân loại & Bằng chứng ([`ANL 01`](http://127.0.0.1:8000/rfp?q=ANL%2001)–[`ANL 08`](http://127.0.0.1:8000/rfp?q=ANL%2008))

- **Taxonomy phê duyệt** (`configs/taxonomy_v0.1.csv`, `src/voc/rules.py`):
  - Giới hạn trần: `MAX_TAXONOMY_THEMES = 12` chủ đề; hiện khởi tạo đúng **6 chủ đề gợi ý từ RFP** (`T01`–`T06`).
  - Khóa cổng [G1](http://127.0.0.1:8000/rfp?q=G1): `MIN_MANDATORY_THEMES_G1 = 3` (`T01 response_time`, `T02 quotation_clarity`, `T03 delivery_communication`).
  - Chế độ `mode`: `auto` (cho phép tự động phân loại) và `manual_only` (chủ đề chưa đủ mẫu chỉ cho nhân sự gắn tay ở `02_CLASSIFY`).
  - Giới hạn trên mỗi bản ghi: `MAX_THEMES_BEFORE_REVIEW = 5`; bản ghi `0` chủ đề (`no_supported_theme`) hoặc `> 5` chủ đề (`exceeds_five_themes`) tự bật cờ `needs_review = 1`.
- **Cảm xúc theo khía cạnh ([`ANL 03`](http://127.0.0.1:8000/rfp?q=ANL%2003))**: 4 nhãn `positive`, `negative`, `mixed`, `neutral`, có xử lý phủ định tiếng Việt cục bộ theo mệnh đề (`_is_negated_before`) và chuẩn hóa tiếng Việt không dấu có kiểm soát để tránh bẫy đồng âm (`_find_all_spans`).
- **Tách biệt quy gán ([`ANL 04`](http://127.0.0.1:8000/rfp?q=ANL%2004), [`ANL 08`](http://127.0.0.1:8000/rfp?q=ANL%2008))**: Chỉ ghi nhận `customer_report` hoặc `staff_observation`; tuyệt đối không suy đoán nguyên nhân gốc rễ, churn, ý định mua hay chấm điểm nhân viên.
- **Kiểm soát nhãn mới ([`ANL 01`](http://127.0.0.1:8000/rfp?q=ANL%2001))**: Nhãn lạ do mô hình AI sinh ra bị chặn khỏi production và đẩy vào `configs/label_review_backlog.json` để Reviewer/Admin duyệt ở `06_LEXICON`.

---

## 4. Chính sách Đếm Xác định & Báo cáo ([`DAT 05`](http://127.0.0.1:8000/rfp?q=DAT%2005)–[`DAT 07`](http://127.0.0.1:8000/rfp?q=DAT%2007), [`INS 01`](http://127.0.0.1:8000/rfp?q=INS%2001)–[`INS 05`](http://127.0.0.1:8000/rfp?q=INS%2005))

- Chi tiết công thức làm tròn và mẫu số quy định tại [docs/counting-policy.md](../counting-policy.md).
- 100% số liệu tổng hợp do Python (`src/voc/counting.py`) tính xác định bằng `Decimal` với `ROUND_HALF_UP`, tuyệt đối không để LLM tự đếm.
- Tách riêng 3 đơn vị: `items` (bản ghi phản hồi), `cases` (vụ việc định danh), `known_customers` (khách hàng định danh). Không tự gộp khách hàng/vụ việc ([`DAT 04`](http://127.0.0.1:8000/rfp?q=DAT%2004)); gom nhóm bản ghi chuyển tiếp/trùng lặp ([`DAT 05`](http://127.0.0.1:8000/rfp?q=DAT%2005)) chỉ gợi ý và yêu cầu Reviewer/Admin xác nhận, có hỗ trợ hoàn tác (`reversal`).
- Báo cáo (`src/voc/reporting.py`) cấu trúc 3 khối: (1) Sự kiện quan sát, (2) Phản ánh khách hàng, (3) Giả thuyết nội bộ; mỗi nhận định gắn `aggregate_ref` và `exact character spans (start..end)`.

---

## 5. Thiết kế Cơ sở Dữ liệu SQLite (`data/runtime/voc_workspace.db`)

| Bảng SQLite | Module quản lý | Mục đích chính |
| :--- | :--- | :--- |
| `batches` | `store.py` | Lưu manifest từng lô nhập CSV, tổng dòng nhận/chấp nhận/cách ly, cảnh báo batch cũ (`stale`). |
| `raw_records` | `store.py` | Kho nguyên bản append-only bất biến ([`DAT 01`](http://127.0.0.1:8000/rfp?q=DAT%2001)) phục vụ kiểm toán và đối soát trích dẫn. |
| `items` | `store.py` | Bản ghi đã chuẩn hóa, nhãn chủ đề, cảm xúc khía cạnh, cờ ưu tiên, bằng chứng span, trạng thái duyệt. |
| `duplicate_groups` | `store.py` | Nhóm bản ghi trùng lặp / chuyển tiếp đã xác nhận và lịch sử hoàn tác ([`DAT 05`](http://127.0.0.1:8000/rfp?q=DAT%2005)). |
| `reports` | `store.py` | Báo cáo 3 khối (`draft` -> `under_review` -> `approved`/`rejected`/`superseded`). |
| `actions` | `store.py` | Sổ đề xuất hành động nội bộ (`proposed` -> `accepted` -> `implemented` -> `outcome_reviewed`). |
| `users` / `sessions` | `auth.py`, `store.py` | Tài khoản băm mật khẩu `PBKDF2`, phiên làm việc kiểm tra trực tiếp không cache ([`SEC 01`](http://127.0.0.1:8000/rfp?q=SEC%2001), [`SEC 02`](http://127.0.0.1:8000/rfp?q=SEC%2002)). |
| `audit_logs` | `store.py` | Nhật ký kiểm toán toàn bộ thao tác đăng nhập, sửa nhãn, phê duyệt, xuất dữ liệu, xóa dữ liệu. |
| `deletion_ledger` | `store.py`, `operations.py` | Sổ cái các bản ghi đã xóa (tombstone) để tự động áp lại sau khi khôi phục backup ([`SEC 06`](http://127.0.0.1:8000/rfp?q=SEC%2006)). |
| `compliance_items` | `compliance.py` | Bảng đối chiếu 47 yêu cầu RFP, trạng thái, file bằng chứng và ghi chú thi công chỉnh sửa trực tiếp trên web. |

---

## 6. Kiến trúc Bảo mật & Kiểm soát Tiết lộ ([`SEC 01`](http://127.0.0.1:8000/rfp?q=SEC%2001)–[`SEC 07`](http://127.0.0.1:8000/rfp?q=SEC%2007))

- **[SEC 01](http://127.0.0.1:8000/rfp?q=SEC%2001) & [SEC 02](http://127.0.0.1:8000/rfp?q=SEC%2002) (`src/voc/auth.py`)**: Băm mật khẩu PBKDF2-HMAC-SHA256, token HttpOnly Cookie / Bearer; thu hồi phiên/tài khoản có hiệu lực tức thời (`0ms`, truy vấn trực tiếp SQLite không cache). Phân quyền fail-closed 3 vai trò: `analyst`, `reviewer`, `admin`.
- **[SEC 03](http://127.0.0.1:8000/rfp?q=SEC%2003) (`src/voc/pii.py`)**: Che email, số điện thoại, CCCD, tên chữ ký trước khi gửi ra Colab AI và trên chế độ xem chia sẻ.
- **[SEC 04](http://127.0.0.1:8000/rfp?q=SEC%2004) (`src/voc/store.py`)**: Cưỡng chế 5 lớp phía server (strip số liệu thô khỏi JSON trước khi trả về client):
  1. [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004)`.1`: Ngưỡng tối thiểu `k >= 5` khách hàng định danh.
  2. [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004)`.2`: Ẩn ô bù trừ (*complementary suppression*) khi chỉ có đúng 1 ô bị ẩn.
  3. [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004)`.3`: Chặn xếp hạng khi có phân khúc bị ẩn.
  4. [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004)`.4`: Chống suy luận chênh lệch đa kỳ (*period differencing*).
  5. [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004)`.5`: Chặn trích dẫn gốc đối với vai trò không có quyền `restricted` (`analyst` bị chặn cả lọc `/api/items?theme=...` trên chủ đề đang bị `suppressed`).
- **[SEC 06](http://127.0.0.1:8000/rfp?q=SEC%2006) (`src/voc/operations.py`)**: Chính sách lưu trữ `90` ngày cho dữ liệu thô (`raw`) và `365` ngày cho kho phân tích (`corpus`); quy trình `restore` bắt buộc chạy lại `deletion_ledger` trước khi mở phục vụ.
- **[SEC 07](http://127.0.0.1:8000/rfp?q=SEC%2007) (`src/voc/pii.py`)**: Phát hiện và đóng khung văn bản không tin cậy trong thẻ `<FEEDBACK_DATA>` để chống Prompt Injection.

---

## 7. Ánh xạ API và Giao diện Web (`src/voc/web/app.py`)

| Tuyến giao diện | API chính phục vụ | Quyền ghi |
| :--- | :--- | :--- |
| `01_INTAKE` (`/employee/intake`) | `/api/intake`, `/api/batches`, `/api/items`, `/api/tombstone` | Reviewer / Admin |
| `02_CLASSIFY` (`/employee/classification`) | `/api/items`, `/api/items/{id}/themes`, `/api/evaluation`, `/api/evaluation/at01-at02` | Reviewer / Admin |
| `03_MEASURE` (`/employee/measurement`) | `/api/summary`, `/api/groups`, `/api/groups/{id}/reverse` | Reviewer / Admin |
| `04_REPORTS` (`/employee/reports`) | `/api/reports`, `/api/reports/{id}/status`, `/api/reports/{id}/export` | Reviewer / Admin |
| `05_REVIEW` (`/employee/review`) | `/api/items/{id}/review`, `/api/actions`, `/api/actions/{id}/status` | Reviewer / Admin |
| `06_LEXICON` (`/employee/lexicon`) | `/api/lexicon`, `/api/taxonomy`, `/api/taxonomy/backlog`, `/api/ai/config` | Reviewer / Admin |
| `07_RFP_MAP` (`/employee/compliance`) | `/api/compliance`, `/api/compliance/status`, `/api/compliance/item`, `/rfp` | Reviewer / Admin |
