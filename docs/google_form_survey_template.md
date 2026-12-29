# RFP: [DAT 01](http://127.0.0.1:8000/rfp?q=DAT%2001) / [ANL 07](http://127.0.0.1:8000/rfp?q=ANL%2007) / [SEC 05](http://127.0.0.1:8000/rfp?q=SEC%2005) Mẫu Biểu mẫu Khảo sát Google Form (`survey_response`)

## 1. Khi nào dùng Google Form vs Form tự host trên Render Free (`/customer`)

| Tiêu chí | Form `/customer` trên Render Free | Google Form -> Export CSV -> `01_INTAKE` |
| :--- | :--- | :--- |
| **Mục đích phù hợp** | Demo, thuyết trình, bảo vệ đồ án | Thu thập khảo sát khách hàng thật giai đoạn Pilot |
| **Tốc độ mở trang** | Ngủ đông 30–60 giây sau 15 phút không truy cập | Mở tức thì (~0 giây), uptime 99.9% |
| **Độ bền dữ liệu** | Ổ đĩa tạm (mất SQLite khi restart/redeploy nếu không mua Persistent Disk) | Lưu vĩnh viễn trên Google Sheets, không mất dữ liệu |
| **Tuân thủ RFP ([`DAT 01`](http://127.0.0.1:8000/rfp?q=DAT%2001)`–02`)** | Nạp trực tiếp qua API | Nạp theo lô CSV có đối soát manifest, idempotency, dễ kiểm duyệt PII |

---

## 2. Cấu trúc Biểu mẫu Google Form Chuẩn RFP

### Tiêu đề & Thông báo Quyền riêng tư ([`SEC 05`](http://127.0.0.1:8000/rfp?q=SEC%2005) / PDPL)
- **Tiêu đề**: `Song Nhật Việt Nam — Khảo sát Chất lượng Bán hàng & Dịch vụ Công nghiệp`
- **Mô tả đầu biểu mẫu**:
  > Ý kiến phản hồi của Quý khách chỉ được sử dụng cho mục đích cải thiện chất lượng dịch vụ nội bộ tại Song Nhật Việt Nam. Vui lòng không nhập thông tin cá nhân nhạy cảm (CCCD, mật khẩu, tài khoản ngân hàng).

### Danh sách 5 Câu hỏi (Đúng tên cột để script tự map)

| STT | Tên câu hỏi trên Google Form | Loại trường | Bắt buộc | Ghi chú thiết kế |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `Mã khách hàng` | Short answer | Không | Dùng **Pre-filled link** do nhân viên gửi kèm (`customer_key`), bỏ trống = `unknown`. |
| 2 | `Mã sự vụ` | Short answer | Không | Dùng **Pre-filled link** gắn mã vụ việc (`case_key`), bỏ trống = `unknown`. |
| 3 | `Mức độ sẵn sàng giới thiệu Song Nhật (0-10)` | Linear scale (`0`–`10`) | Không | Dùng tính **NPS thật** ([`ANL 07`](http://127.0.0.1:8000/rfp?q=ANL%2007)). Nếu khảo sát CSAT, đổi sang thang `1`–`5`. |
| 4 | `Ý kiến phản hồi chi tiết` | Paragraph | Không | Phản hồi văn bản tự do; có thể bỏ trống nếu chỉ chấm điểm ([`AT 04`](http://127.0.0.1:8000/rfp?q=AT%2004)). |
| 5 | `Xác nhận đồng ý sử dụng nội bộ` | Checkbox (`Đồng ý`) | Có | Ghi nhận căn cứ đồng ý xử lý phản hồi ([`SEC 05`](http://127.0.0.1:8000/rfp?q=SEC%2005)). |

---

## 3. Quy trình Xuất CSV & Nạp vào `01_INTAKE`

1. Trong Google Form -> tab **Câu trả lời (Responses)** -> bấm **Liên kết với Trang tính (Link to Sheets)** -> **Tệp -> Tải xuống -> Giá trị được phân tách bằng dấu phẩy (.csv)** (ví dụ `data/google_form_raw.csv`).
2. Chạy script chuẩn hóa sang đúng schema `survey_response` ([schemas.py](../src/voc/schemas.py)):
   ```powershell
   $env:PYTHONPATH = "src"
   python scripts/convert_google_form_csv.py --input data/google_form_raw.csv --output data/survey_from_gform.csv --scale 0-10
   ```
3. Kiểm tra hợp lệ trước khi nạp:
   ```powershell
   python -m voc.cli validate data/survey_from_gform.csv survey_response
   ```
4. Mở `01_INTAKE` -> tab **1. Nạp CSV (UTF-8)** -> chọn schema `survey_response` -> tải file `data/survey_from_gform.csv`.
