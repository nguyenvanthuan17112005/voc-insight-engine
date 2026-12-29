# RFP: [DEL 05](http://127.0.0.1:8000/rfp?q=DEL%2005) Tài liệu Bàn giao Cuối kỳ, Đào tạo & Runbook Vận hành (Cổng [G4](http://127.0.0.1:8000/rfp?q=G4))

- **Mã bàn giao RFP**: [`DEL 05`](http://127.0.0.1:8000/rfp?q=DEL%2005) — Handover (Cổng kiểm soát [`G4`](http://127.0.0.1:8000/rfp?q=G4))
- **Hệ thống**: SongNhat Vietnam — Voice of Customer (VoC) Insight Engine
- **Tài liệu triển khai bổ sung**: [DEMO_SETUP.md](../DEMO_SETUP.md)

---

## 1. Danh mục Kho mã nguồn, Cấu hình & Thư viện (Inventory)

### 1.1. Cấu trúc mã nguồn bàn giao
| Thư mục / Tệp | Vai trò |
| :--- | :--- |
| `src/voc/` | Lõi hệ thống Python (schema, validator, rules, counting, reporting, auth, pii, evaluation, operations, compliance, store). |
| `src/voc/web/` | Máy chủ HTTP (`app.py`) và giao diện web tĩnh (`static/*.html`, `*.js`, `styles.css`, `i18n.js`). |
| `configs/` | Cấu hình nghiệp vụ: `taxonomy_v0.1.csv`, `priority_keywords.csv`, `keyword_library.json`, `compliance_seed.json`. |
| `tests/` | Bộ kiểm thử tự động (`test_auth_sec.py`, `test_counting.py`, `test_evaluation_at.py`, `test_grouping_trends_csat.py`, `test_intake_lifecycle.py`, `test_ops_security_nfr.py`, `test_reporting_at05.py`, `test_web.py`) và fixtures (`at01_at02_holdout_600.jsonl`, `at03_safety_60_fixtures.jsonl`, `vn02_local_40_scenarios.jsonl`). |
| `scripts/benchmark_nfr.py` | Kịch bản kiểm thử tải & hiệu năng [`NFR 01`](http://127.0.0.1:8000/rfp?q=NFR%2001)`–03` ([`AT 07`](http://127.0.0.1:8000/rfp?q=AT%2007)). |
| `docs/` | Hồ sơ bàn giao theo từng mã RFP (`DEL_01`, `DEL_02`, `DEL_04`, `DEL_05`, `AT_08`, `counting-policy.md`, `data-policy.md`). |

### 1.2. Thư viện & Giấy phép (Licenses)
- **Runtime lõi**: Python 3.11+ Standard Library (`http.server`, `sqlite3`, `csv`, `json`, `decimal`, `hashlib`, `hmac`, `zipfile`, `unittest`). **Không phụ thuộc thư viện bên thứ ba bắt buộc** -> giảm thiểu rủi ro lỗ hổng chuỗi cung ứng và giấy phép thương mại.
- **Tùy chọn AI Fallback**: Kết nối HTTPS tới notebook Colab Pro thông qua cấu hình riêng `configs/ai_config.json` (đã loại khỏi Git trong `.gitignore`). Hệ thống vận hành độc lập hoàn toàn khi tắt AI (`VOC_DISABLE_AI=1`).

---

## 2. Hướng dẫn Khởi chạy & Cấu hình Môi trường

### 2.1. Khởi chạy nội bộ (Windows PowerShell)
```powershell
$env:PYTHONPATH = "src"
python -m voc.web.app --host 127.0.0.1 --port 8000
```

### 2.2. Biến môi trường quản trị
| Biến môi trường | Ý nghĩa | Giá trị khuyến nghị Production |
| :--- | :--- | :--- |
| `VOC_DB_PATH` | Đường dẫn tệp SQLite vận hành | `data/runtime/voc_workspace.db` |
| `VOC_DEMO_ACCOUNTS` | Bật/tắt tài khoản demo mặc định | `0` (tắt trên production, chỉ dùng tài khoản cấp riêng) |
| `VOC_DISABLE_AI` | Tắt gọi AI ngoài (chạy 100% deterministic) | `0` hoặc `1` tùy phê duyệt cổng [G1](http://127.0.0.1:8000/rfp?q=G1) |

---

## 3. Tài liệu Đào tạo Theo 3 Vai trò ([`SEC 01`](http://127.0.0.1:8000/rfp?q=SEC%2001))

### 3.1. Vai trò `Analyst` (Chuyên viên phân tích — Chỉ đọc, khóa [SEC 04](http://127.0.0.1:8000/rfp?q=SEC%2004))
- **Được phép**: Xem tổng quan đo lường tại `03_MEASURE`, danh sách phản hồi không thuộc nhóm `restricted` tại `02_CLASSIFY`, đọc báo cáo đã phê duyệt tại `04_REPORTS`.
- **Bị giới hạn phía server**: Mọi nhóm có `< 5` khách hàng định danh hoặc ô bù trừ hiển thị `[SUPPRESSED]` và không thể lọc xem chi tiết bản ghi thuộc chủ đề bị ẩn; thông tin định danh khách hàng được ẩn danh (`[REDACTED]`).

### 3.2. Vai trò `Reviewer` (Người kiểm duyệt nghiệp vụ)
- **Kiểm duyệt phân loại (`02_CLASSIFY`)**: Rà soát các bản ghi gắn cờ `needs_review`, `Chưa gán chủ đề`, hoặc `Chưa chốt (Trọng tài)`. Khi hiệu chỉnh nhãn chủ đề/cảm xúc phải nhập lý do; hệ thống lưu vết vai trò/thời điểm và không tự retrain.
- **Phê duyệt báo cáo (`04_REPORTS`)**: Kiểm tra đối chiếu trích dẫn nguồn gốc (`exact spans`) trước khi chuyển trạng thái `draft` -> `under_review` -> `approved` hoặc `rejected`.
- **Quản lý hành động nội bộ (`05_REVIEW`)**: Theo dõi đề xuất cải tiến nội bộ (`proposed` -> `accepted` -> `implemented` -> `outcome_reviewed`); bắt buộc có bằng chứng kết quả trước khi đóng.

### 3.3. Vai trò `Admin` (Quản trị hệ thống)
- **Nạp dữ liệu (`01_INTAKE`)**: Tải lên 3 tệp CSV UTF-8 đúng lược đồ, đối soát manifest (`received / accepted / quarantined`), kiểm tra hàng cách ly và xử lý yêu cầu xóa dữ liệu (`tombstone`).
- **Quản trị Taxonomy & Từ điển (`06_LEXICON`)**: Quản lý tối đa 12 chủ đề (`>= 3` bắt buộc cho cổng [G1](http://127.0.0.1:8000/rfp?q=G1)), bật/tắt chế độ `manual_only`, duyệt/từ chối nhãn lạ trong `AI Label Review Backlog`, cấu hình luật ưu tiên an toàn ([`AT 03`](http://127.0.0.1:8000/rfp?q=AT%2003)).
- **Theo dõi tuân thủ (`07_RFP_MAP`)**: Cập nhật trạng thái (`ĐÃ XONG` / `ĐÃ CHECK` / `MỘT PHẦN` / `CHƯA LÀM`), file bằng chứng và ghi chú thi công trực tiếp trên SQLite.

---

## 4. Runbook Vận hành & Xử lý Sự cố ([`SEC 02`](http://127.0.0.1:8000/rfp?q=SEC%2002), [`SEC 06`](http://127.0.0.1:8000/rfp?q=SEC%2006), [`DEL 06`](http://127.0.0.1:8000/rfp?q=DEL%2006))

### 4.1. Các lệnh CLI vận hành chuẩn
```powershell
# 1. Kiểm tra hợp lệ tệp CSV trước khi nạp
$env:PYTHONPATH = "src"
python -m voc.cli validate data/sample_service_cases.csv service_case_feedback

# 2. Chạy kiểm thử định kỳ an toàn AT 03 (60 fixtures) & holdout AT 01/02
python -m voc.cli eval-at03
python -m voc.cli evaluate --gold tests/fixtures/at01_at02_holdout_600.jsonl

# 3. Áp dụng chính sách lưu trữ dữ liệu (SEC 06: 90 ngày raw / 365 ngày corpus)
python -m voc.cli retention --raw-days 90 --corpus-days 365 --dry-run
python -m voc.cli retention --raw-days 90 --corpus-days 365

# 4. Sao lưu cơ sở dữ liệu & sổ cái xóa (Backup)
python -m voc.cli backup --out data/backups

# 5. Khôi phục từ bản sao lưu (tự động áp lại deletion_ledger trước khi mở phục vụ)
python -m voc.cli restore --backup data/backups/<backup_file>.db --target data/runtime/voc_workspace.db --ledger data/backups/<ledger_file>.json

# 6. Xuất gói bàn giao/thoát hệ thống di động có mã kiểm tra SHA-256 (DEL 06)
python -m voc.cli export-exit --out data/exports/songnhat_voc_exit.zip
```

### 4.2. Quy trình xử lý sự cố thường gặp
| Sự cố | Dấu hiệu nhận biết | Thao tác xử lý chuẩn |
| :--- | :--- | :--- |
| **Bản ghi rơi vào hàng cách ly (`quarantined`)** | Manifest `01_INTAKE` báo `quarantined > 0` (văn bản `> 8000` ký tự, lỗi schema, khóa trùng khác nội dung). | Mở tab `4. Hàng cách ly` ở `01_INTAKE`, kiểm tra cột lý do; kiểm tra cờ ưu tiên an toàn đã quét độc lập; yêu cầu chủ nguồn chuẩn hóa lại CSV và nạp phiên bản mới. |
| **Cảnh báo lô dữ liệu cũ (`stale batch > 2 ngày làm việc`)** | Cờ `stale` xuất hiện trong lịch sử batch `01_INTAKE`. | Đối chiếu ngày `extraction_time` so với `import_time`; không dùng lô cũ để kết luận xu hướng kỳ hiện tại nếu thiếu bản cập nhật mới nhất. |
| **Báo cáo tự chuyển `superseded`** | Trạng thái báo cáo ở `04_REPORTS` đổi sang `superseded` sau khi sửa nhãn / gom nhóm / xóa tombstone. | Đây là hành vi bảo toàn toàn vẹn số liệu ([`DAT 08`](http://127.0.0.1:8000/rfp?q=DAT%2008), [`INS 05`](http://127.0.0.1:8000/rfp?q=INS%2005)). Tạo bản báo cáo mới từ số liệu đã cập nhật và gửi Reviewer duyệt lại. |
| **Colab AI timeout hoặc mất kết nối** | `06_LEXICON` báo AI offline hoặc phân tích không có nhãn AI. | Hệ thống tự động fallback về luật từ khóa xác định (`rules.py`), không gián đoạn dịch vụ. Kiểm tra URL tunnel và Bearer token trong `06_LEXICON`. |
| **Cần thu hồi khẩn cấp tài khoản ([`SEC 02`](http://127.0.0.1:8000/rfp?q=SEC%2002))** | Nhân sự nghỉ việc hoặc nghi lộ phiên đăng nhập. | Admin thu hồi phiên/vô hiệu hóa tài khoản trong SQLite; hiệu lực chặn diễn ra tức thời (`0ms`) ở mọi request kế tiếp và được ghi vào `audit_logs`. |

---

## 5. Danh mục Xác nhận Bàn giao Cổng [G4](http://127.0.0.1:8000/rfp?q=G4)

| Hạng mục | Trạng thái kỹ thuật | Xác nhận Bên mời thầu (Song Nhật) |
| :--- | :--- | :--- |
| Kho mã nguồn, cấu hình và bộ test tự động | Đã sẵn sàng trong repository | [ ] Chờ ký duyệt [`G4`](http://127.0.0.1:8000/rfp?q=G4) |
| Hướng dẫn triển khai & đào tạo 3 vai trò | Hoàn tất tại tài liệu này | [ ] Chờ ký duyệt [`G4`](http://127.0.0.1:8000/rfp?q=G4) |
| Diễn tập Backup / Restore có áp lại `deletion_ledger` | Đã kiểm thử tự động (`test_ops_security_nfr.py`) | [ ] Chờ ký duyệt [`G4`](http://127.0.0.1:8000/rfp?q=G4) |
| Diễn tập Xuất gói thoát hệ thống [`DEL 06`](http://127.0.0.1:8000/rfp?q=DEL%2006) (ZIP + SHA-256) | Đã kiểm thử tự động (`test_ops_security_nfr.py`) | [ ] Chờ ký duyệt [`G4`](http://127.0.0.1:8000/rfp?q=G4) |
