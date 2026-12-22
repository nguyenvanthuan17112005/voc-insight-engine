# Hướng dẫn duyệt nhãn `self_labeled.csv`

File có 179 câu phản hồi tự soạn (trong đó 30 câu bổ sung cho hai loại cảm xúc `mixed` và `neutral`), nhãn trong file là **nhãn gợi ý**. Mỗi câu cần được người duyệt
đọc lại trước khi dùng. Mô hình chỉ học và chỉ đo trên những dòng đã đánh dấu ở cột `da_duyet`.

## Cách làm

1. Mở `self_labeled.csv` bằng Excel (file đã lưu UTF-8 nên tiếng Việt hiển thị đúng).
2. Với từng dòng:
   - Đọc câu ở cột `cau_phan_hoi`.
   - Sửa `chu_de` và `cam_xuc` nếu thấy chưa đúng (xem bảng mã bên dưới).
   - Ghi `x` vào cột `da_duyet` khi đã chắc chắn.
   - Dòng nào không chắc: để trống `da_duyet` và ghi lý do vào `ghi_chu`.
3. Lưu lại đúng định dạng **CSV UTF-8**.
4. Train lại bằng một trong hai cách:
   - Bấm **Train lại** ở trang *Quản trị và kiểm toán*.
   - Hoặc chạy lệnh: `python scripts/train_local_model.py`

Nếu file có nhãn sai mã, lệnh train sẽ dừng và liệt kê từng dòng lỗi.

**Không sửa cột `tap`.** Các dòng `test` được giữ riêng để đo độ chính xác, mô hình không bao giờ học
từ những dòng này. Nếu chuyển dòng giữa train và test, số đo sẽ không còn trung thực.

## Mã chủ đề (`chu_de`, nhiều chủ đề ngăn bằng `;`)

| Mã | Nghĩa |
|---|---|
| `response_time` | Tốc độ phản hồi: gọi, nhắn, email có được trả lời nhanh không |
| `quotation_clarity` | Báo giá: rõ ràng, đúng, đủ hạng mục, thuế, điều khoản |
| `delivery_communication` | Giao hàng: đúng hẹn, đủ hàng, có báo trước |
| `product_documentation` | Tài liệu: hướng dẫn, datasheet, bản vẽ, CO/CQ, phiếu bảo hành |
| `service_coordination` | Kỹ thuật và dịch vụ: lịch lắp đặt, bảo trì, sửa chữa, bảo hành |
| `reported_product_concern` | Tình trạng thiết bị: lỗi, rung, nóng, rò dầu, hoặc chạy tốt |

## Mã cảm xúc (`cam_xuc`, dạng `chu_de=cam_xuc`)

| Mã | Khi nào dùng |
|---|---|
| `positive` | Khen, hài lòng |
| `negative` | Chê, phàn nàn, đang gặp sự cố hoặc sự cố chưa xử lý xong |
| `mixed` | Cùng một chủ đề nhưng vừa khen vừa chê, ví dụ "giao đúng hẹn nhưng giao nhầm địa chỉ" |
| `neutral` | Hỏi thông tin, yêu cầu, thông báo, không có ý khen hay chê |

### Quy tắc bổ sung khi phân biệt nhãn

1. **Sự cố đã xử lý xong, khách không phàn nàn thiết bị → `neutral`:** Ví dụ *"Kỹ thuật viên khắc phục lỗi quạt gió nhanh và lịch sự."* → `reported_product_concern=neutral`, `service_coordination=positive`.
2. **Kể sự việc rõ ràng là xấu dù không có từ chê → `negative`:** Ví dụ *"Bản vẽ gửi kèm không khớp với mã hàng đặt mua."* → `product_documentation=negative`.
3. **Phân biệt `"sửa nhanh"` và `response_time`:** `"Sửa nhanh"` là khen dịch vụ (`service_coordination=positive`); `response_time` chỉ dùng cho tốc độ trả lời khách (ví dụ *"Kỹ thuật viên sửa nhanh, xử lý gọn trong buổi sáng."* → `service_coordination=positive`).
4. **Câu không thuộc 6 chủ đề:** Để trống `chu_de`, `cam_xuc` và ghi chú `không thuộc 6 chủ đề` (ví dụ *"Nhờ xuất lại hóa đơn VAT tháng trước giúp bên mình."*).

**Ví dụ:** `chu_de` = `quotation_clarity;delivery_communication`, `cam_xuc` =
`quotation_clarity=positive;delivery_communication=negative`

## Lưu ý khi viết báo cáo

Đây là câu do sinh viên soạn (có AI hỗ trợ gợi ý câu và nhãn) và tự duyệt nhãn, không phải phản hồi thật
của khách hàng Song Nhật. Số đo trên bộ này chỉ dùng để so sánh các cách làm, không dùng để nghiệm thu
AT 01/AT 02.
