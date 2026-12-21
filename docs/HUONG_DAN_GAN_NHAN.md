# Hướng dẫn gán nhãn phản hồi khách hàng (Song Nhật VoC)

Tài liệu này dùng cho nhân viên gán nhãn kiểm tra trên phiếu CSV (mở trực tiếp bằng Microsoft Excel).

## 1. Bảy chủ đề theo chuẩn `configs/taxonomy_v0.1.csv`

| Mã chủ đề (`chu_de`) | Tên tiếng Việt | Ý nghĩa | Không nhầm với |
|---|---|---|---|
| `response_time` | Thời gian phản hồi | Khen/phàn nàn tốc độ trả lời của bộ phận | Chất lượng sản phẩm |
| `quotation_clarity` | Độ rõ ràng báo giá | Báo giá dễ hiểu, đủ hạng mục hay thiếu | Giá cao hay thấp |
| `delivery_communication` | Trao đổi giao hàng & tiến độ | Cập nhật lịch giao, thông báo trễ hạn | Hư hỏng khi vận chuyển |
| `product_documentation` | Tài liệu kỹ thuật sản phẩm | Hướng dẫn, catalogue, chứng nhận | — |
| `service_coordination` | Điều phối dịch vụ & kỹ thuật | Lịch kỹ thuật viên, hẹn lịch | — |
| `reported_product_concern` | Phản ánh về sản phẩm / thiết bị | Khách nêu sự cố thiết bị (chỉ ghi nhận, không chẩn đoán) | Kết luận nguyên nhân |

> Ghi chú: Phiếu đánh giá tập trung vào **6 chủ đề phân tích tự động** ở bảng trên. Các câu tin rác/quảng cáo ngoài nghiệp vụ (`spam`, `manual_only`) không đưa vào tập đo 6 chủ đề.

## 2. Nhãn cảm xúc (`cam_xuc`)

- `positive`: Tích cực (khen, hài lòng, đáp ứng tốt).
- `negative`: Tiêu cực (phàn nàn, trễ, thiếu, lỗi, chưa đạt).
- `neutral`: Trung tính (nêu thông tin, hỏi đáp bình thường, không khen/chê).
- *(Khi một khía cạnh vừa khen vừa chê trong cùng ý có thể dùng `mixed`.)*

## 3. Cách điền vào phiếu CSV

- Giữ nguyên các cột `id`, `tap`, `cau_phan_hoi`. Hai cột `goi_y_chu_de` và `goi_y_cam_xuc` chỉ để tham khảo, **không cần sửa**.
- **Nhiều chủ đề:** nối bằng dấu chấm phẩy `;` (không khoảng trắng thừa).
- **Cảm xúc theo từng chủ đề (`theme=sentiment`):** mỗi chủ đề trong `chu_de` phải có đúng một cặp `chu_de=cam_xuc` tương ứng trong `cam_xuc`, nối bằng `;`.
- **Xác nhận người đã duyệt:** sau khi kiểm xong một câu, điền `x` (hoặc `ok`) vào cột `da_duyet`. Chỉ các dòng có dấu người duyệt mới được dùng để đo độ chính xác.

### Ví dụ mẫu
- **Câu phản hồi:** `"Báo giá rõ ràng, nhưng tôi phải chờ quá lâu."`
- **`chu_de`:** `quotation_clarity;response_time`
- **`cam_xuc`:** `quotation_clarity=positive;response_time=negative`
- **`da_duyet`:** `x`

## 4. Lệnh kiểm tra và đo kết quả

```powershell
# 1. Kiểm tra lỗi cú pháp, chủ đề lạ hoặc thiếu cảm xúc trước khi đo
$env:PYTHONPATH="src"; python -m voc.cli label-check data\training\phieu_gan_nhan_300.csv

# 2. Đo và so sánh 3 cấu hình (rules_only, model_only, hybrid) trên tập test do người duyệt
$env:PYTHONPATH="src"; python -m voc.cli eval-human data\training\phieu_gan_nhan_300.csv
```
