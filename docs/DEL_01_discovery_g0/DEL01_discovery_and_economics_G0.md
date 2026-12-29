# RFP: [`DEL 01`](http://127.0.0.1:8000/rfp?q=DEL%2001) — Hồ sơ Khảo sát Dữ liệu & Bài toán Kinh tế [Annex E](http://127.0.0.1:8000/rfp?q=Annex%20E) (Cổng [G0](http://127.0.0.1:8000/rfp?q=G0))

- **Mã bàn giao RFP**: [`DEL 01`](http://127.0.0.1:8000/rfp?q=DEL%2001) — Discovery (Cổng kiểm soát [`G0`](http://127.0.0.1:8000/rfp?q=G0))
- **Mục đích**: Xác lập hồ sơ nguồn dữ liệu, quyền xử lý hợp lệ, so sánh 3 phương án triển khai và kiểm chứng hiệu quả kinh tế theo Phụ lục E trước khi chốt đầu tư triển khai thực tế.
- **Lưu ý minh bạch**: Các số liệu khối lượng và giờ công thực tế của Song Nhật hiện đang là **giả định khảo sát ban đầu (`discovery assumptions`)** theo [[`R01`](http://127.0.0.1:8000/rfp?q=R01)] và cần được chủ sở hữu nghiệp vụ xác nhận trong giai đoạn khảo sát giới hạn ngân sách (2–4 tuần) tại cổng [`G0`](http://127.0.0.1:8000/rfp?q=G0).

---

## 1. Hồ sơ Khảo sát 3 Nguồn Dữ liệu Đầu vào ([`DAT 01`](http://127.0.0.1:8000/rfp?q=DAT%2001)–[`DAT 04`](http://127.0.0.1:8000/rfp?q=DAT%2004))

| Nguồn dữ liệu (Lược đồ CSV) | Nội dung dự kiến | Khóa định danh bắt buộc | Quyền xử lý & Tình trạng thực tế |
| :--- | :--- | :--- | :--- |
| `service_case_feedback` | Ghi nhận sự vụ dịch vụ, khiếu nại kỹ thuật, bảo trì thiết bị công nghiệp. | `record_id`, `case_key`, `customer_key` | `[Chờ Song Nhật xác nhận nguồn & mẫu xuất thực tế]` |
| `curated_correspondence` | Email/trao đổi B2B đã chọn lọc, tách rõ đoạn khách viết và ghi chú nhân viên. | `record_id`, `customer_key`, `author_role` | `[Chờ Song Nhật xác nhận cơ sở pháp lý & phạm vi lọc]` |
| `survey_responses` | Điểm khảo sát thật (NPS `0–10` hoặc CSAT `1–5`) kèm nhận xét văn bản (nếu có). | `record_id`, `rating_value`, `rating_scale` | `[Chờ xác nhận kênh khảo sát hiện hữu; nếu chưa có sẽ ghi Unavailable]` |

### Danh mục kiểm tra sẵn sàng dữ liệu Cổng [G0](http://127.0.0.1:8000/rfp?q=G0)
- [ ] Xuất thử thành công 3 tệp UTF-8 CSV đạt chuẩn `python -m voc.cli validate`.
- [ ] Khóa `customer_key` và `case_key` ổn định xuyên suốt các kỳ xuất (không bị cấp lại ngẫu nhiên).
- [ ] Tách biệt rạch ròi `author_role` (`customer` vs `staff`) để không gán nhầm nhận xét nội bộ thành trích dẫn khách hàng.
- [ ] Xác nhận khối lượng lịch sử 12 tháng gần nhất (trần thí điểm: tối đa `50.000` bản ghi, không bao gồm ghi âm cuộc gọi).

---

## 2. Sổ đăng ký Quyền Dữ liệu & Tuân thủ Pháp lý Việt Nam ([`SEC 05`](http://127.0.0.1:8000/rfp?q=SEC%2005), [`SEC 08`](http://127.0.0.1:8000/rfp?q=SEC%2008), [[`R02`](http://127.0.0.1:8000/rfp?q=R02)–[`R05`](http://127.0.0.1:8000/rfp?q=R05)])

Tham chiếu chi tiết: [docs/data-policy.md](../data-policy.md).

| Văn bản pháp lý tham chiếu | Nghĩa vụ cần xác nhận trước khi nạp dữ liệu thật | Trạng thái [G0](http://127.0.0.1:8000/rfp?q=G0) |
| :--- | :--- | :--- |
| [[`R02`](http://127.0.0.1:8000/rfp?q=R02)] Luật Bảo vệ Dữ liệu Cá nhân (PDPL) & [[`R03`](http://127.0.0.1:8000/rfp?q=R03)] Nghị định hướng dẫn | Xác lập cơ sở xử lý hợp pháp, ẩn danh PII trước khi gửi AI ([`SEC 03`](http://127.0.0.1:8000/rfp?q=SEC%2003)), thực thi yêu cầu xóa (`tombstone` + `deletion_ledger`). | `[Chờ Pháp chế Song Nhật xác nhận]` |
| [[`R04`](http://127.0.0.1:8000/rfp?q=R04)] Luật Trí tuệ nhân tạo | Minh bạch vai trò hỗ trợ của AI, duy trì kiểm duyệt con người (`human review`), không ra quyết định tự động ảnh hưởng khách hàng/nhân sự. | `[Chờ Pháp chế Song Nhật xác nhận]` |
| [[`R05`](http://127.0.0.1:8000/rfp?q=R05)] Luật An ninh mạng | Xác định vị trí lưu trữ dữ liệu, kiểm soát truy cập `RBAC` ([`SEC 01`](http://127.0.0.1:8000/rfp?q=SEC%2001)), thu hồi phiên tức thời ([`SEC 02`](http://127.0.0.1:8000/rfp?q=SEC%2002)), nhật ký kiểm toán (`audit_logs`). | `[Chờ IT / Pháp chế Song Nhật xác nhận]` |

---

## 3. So sánh 3 Phương án Triển khai (Route Comparison)

| Tiêu chí đánh giá | Phương án 1: Báo cáo đơn giản (Excel / BI thủ công) | Phương án 2: Sản phẩm SaaS cấu hình sẵn | Phương án 3: Thí điểm giới hạn tùy chỉnh (`src/voc` hiện tại) |
| :--- | :--- | :--- | :--- |
| **Chi phí đầu tư ban đầu** | Thấp nhất | Trung bình – Cao (phí thuê bao định kỳ theo seat/volume) | Giới hạn ngân sách thí điểm, không phí bản quyền lõi (Python stdlib + SQLite) |
| **Xử lý tiếng Việt B2B & phủ định** | Hoàn toàn thủ công, tốn nhiều giờ công lặp lại | Thường thiên về tiếng Anh / B2C, khó kiểm soát trích dẫn từng span | Hỗ trợ tiếng Việt có/không dấu, phủ định cục bộ, exact span, tùy chọn AI fallback |
| **Kiểm soát tiết lộ [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004) (k>=5)** | Dễ rò rỉ khi nhân viên tự lọc bảng tính | Hiếm sản phẩm có đủ 5 lớp chặn server-side & ẩn ô bù trừ | Cưỡng chế 5 lớp [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004) trực tiếp từ server |
| **Toàn vẹn số liệu & Exit ([`DEL 06`](http://127.0.0.1:8000/rfp?q=DEL%2006))** | Khó kiểm soát phiên bản khi sửa dữ liệu | Phụ thuộc nhà cung cấp (vendor lock-in) | Đếm xác định `Decimal`, tự `superseded`, xuất gói thoát ZIP + SHA-256 |
| **Điều kiện khuyến nghị chọn** | Khi sản lượng phản hồi rất thấp (`< 200` mục/tháng) | Khi Song Nhật đã có sẵn nền tảng CXM hỗ trợ đủ [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004) | Khi khảo sát [`G0`](http://127.0.0.1:8000/rfp?q=G0) xác nhận đủ khối lượng lặp lại và có lợi ích ròng dương |

---

## 4. Mô hình Kinh tế & Độ nhạy Hoàn vốn (Theo RFP [Annex E](http://127.0.0.1:8000/rfp?q=Annex%20E))

Theo mô hình minh họa tại Phụ lục E của RFP (giả định tham khảo chờ thay bằng giá thầu và giờ công thực tế tại [`G0`](http://127.0.0.1:8000/rfp?q=G0)):
- **Cổng hoàn vốn mục tiêu**: `<= 24 tháng`.
- **Độ nhạy thời gian hoàn vốn minh họa trong RFP**:
  - Ở mức hiện thực hóa `100%` (chưa cộng công sức quản trị nội bộ bổ sung): **25,3 tháng**.
  - Khi cộng thêm `10 giờ/tháng` quản trị nội bộ (chuẩn bị xuất dữ liệu, bảo trì taxonomy, rà soát báo cáo): **29,6 tháng**.
- **Kết luận đầu tư ([`G0`](http://127.0.0.1:8000/rfp?q=G0) Investment Gate)**:
  - **Không giả định sẵn** tăng doanh thu hay giảm tỷ lệ khiếu nại.
  - Chỉ chuyển sang mở rộng sản xuất sau [`G0`](http://127.0.0.1:8000/rfp?q=G0) nếu khảo sát 2–4 tuần chứng minh được: (1) khối lượng phân tích lặp lại thực tế đủ lớn, (2) mức tiết kiệm giờ công thực đo ([`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008)) bù đắp được chi phí vận hành và quản trị, và (3) báo giá thực tế đáp ứng ngưỡng hoàn vốn `<= 24 tháng` đã phê duyệt.

---

## 5. Rủi ro Trọng yếu & Quyết định Cổng [G0](http://127.0.0.1:8000/rfp?q=G0)

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
| :--- | :--- | :--- |
| Dữ liệu nguồn rời rạc, thiếu `customer_key`/`case_key` ổn định | Cao | Chốt kiểm tra hợp lệ 3 lược đồ ngay tuần 1 khảo sát; giữ trạng thái `unknown`, không tự gộp. |
| Thiếu mẫu thực tế cho 3 chủ đề bắt buộc (`< 30` tích cực / `< 30` tiêu cực) | Trung bình | Điều chỉnh phạm vi tường minh tại [`G1`](http://127.0.0.1:8000/rfp?q=G1); chuyển chủ đề thiếu mẫu sang chế độ `manual_only`. |
| Nhân sự không đủ 80 giờ gán nhãn holdout & rà soát báo cáo | Cao | Xác nhận quỹ giờ chủ sở hữu nghiệp vụ ngay trước khi ký [`G0`](http://127.0.0.1:8000/rfp?q=G0). |

### Khung ký duyệt Cổng [G0](http://127.0.0.1:8000/rfp?q=G0) (Go / Revise / Stop)
- **Quyết định**: `[ ] Go (Tiếp tục giai đoạn Pilot)   [ ] Revise (Điều chỉnh phạm vi/giá)   [ ] Stop (Dừng / chọn Báo cáo đơn giản)`
- **Đại diện Bên mời thầu (Song Nhật)**: `______________________` — **Ngày**: `____/____/2026`
