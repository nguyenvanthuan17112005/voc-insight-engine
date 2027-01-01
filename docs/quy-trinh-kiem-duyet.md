# Quy trình kiểm duyệt

Dành cho Kiểm duyệt viên. Tình trạng: bản nháp 01/01/2027, chờ một thành viên khác trong nhóm duyệt.

Máy gắn chủ đề và khen chê trước, người kiểm duyệt xem lại những câu máy dễ sai. Kiểm duyệt viên và Quản trị viên được quyết định, Phân tích viên chỉ xem.

## 1. Câu nào vào hàng chờ

| Lý do | Nghĩa |
|---|---|
| Ưu tiên | Có từ cảnh báo như cháy, giật điện, dừng máy |
| Không khớp chủ đề nào | Máy không tìm thấy chủ đề phù hợp |
| Máy chưa chắc về chủ đề | Mô hình tự thêm chủ đề nhưng độ chắc chắn thấp |
| Có thể mỉa mai hoặc mâu thuẫn | Lời khen nhưng ý có thể là chê |
| Nhiều chủ đề trong một câu | Khách nói nhiều chuyện, dễ gắn nhầm |
| Quy tắc và mô hình đoán khác nhau | Hai cách phân tích cho kết quả khen chê khác nhau |
| Khen chê chưa rõ | Câu không có từ khen chê rõ ràng |
| Kiểm tra ngẫu nhiên | Khoảng 1 trong 20 câu máy tự tin, rút ra để biết máy sai bao nhiêu |

Câu ưu tiên luôn nằm trên cùng.

## 2. Các bước

1. Mở màn **Kiểm duyệt**, chọn **Ưu tiên** và xử lý hết nhóm này trước.
2. Đọc nguyên văn phản hồi, chưa nhìn nhãn máy gắn.
3. So với nhãn của máy: đúng chủ đề chưa, mỗi chủ đề khen hay chê.
4. Chọn một trong ba cách ở mục 3.
5. Chuyển sang thẻ **Tất cả** và làm tiếp.

Có phản ánh nguy hiểm thì báo người phụ trách ngay, không đợi duyệt xong hàng chờ.

Gặp câu sai ở màn **Phản hồi khách hàng** thì bấm **Sửa nhãn**, không cần tìm trong hàng chờ.

## 3. Chọn quyết định

| Trường hợp | Bấm | Lý do |
|---|---|---|
| Nhãn đúng hết | Phê duyệt | Không cần |
| Sai hoặc thiếu chủ đề, sai khen chê | Sửa nhãn rồi bấm Lưu chỉnh sửa | Bắt buộc, từ 5 ký tự |
| Câu không dùng được, không sửa được | Từ chối | Bắt buộc, từ 5 ký tự |

**Từ chối không loại câu đó khỏi số liệu.** Câu vẫn được tính với nhãn máy đã gắn, chỉ được đánh dấu là đã xem. Nếu nhãn sai thì phải sửa nhãn. Nếu là tin rác thì gắn chủ đề tin rác để câu không còn tính vào số liệu.

## 4. Cách gắn nhãn

- Một câu có thể có nhiều chủ đề. "Báo giá rõ nhưng chờ lâu" gồm báo giá (tích cực) và thời gian phản hồi (tiêu cực).
- Chỉ gắn điều khách nói ra, không suy đoán nguyên nhân.
- Khách nêu sự cố thiết bị thì ghi là phản ánh, không kết luận sản phẩm lỗi.
- Câu hỏi bình thường, không khen không chê, gắn trung tính.

Các trường hợp khó xem ở [hướng dẫn gán nhãn](HUONG_DAN_GAN_NHAN.md).

## 5. Khi hai người sửa cùng một câu

Người lưu sau sẽ nhận thông báo câu đã được người khác sửa, và màn hình tải lại nhãn mới. Đọc lại rồi mới quyết định. Nếu không thống nhất, hỏi trưởng nhóm.

## 6. Sau khi sửa nhãn

- Báo cáo đang dùng số liệu cũ chuyển sang trạng thái đã thay thế. Cần tạo và duyệt lại báo cáo.
- Câu đã sửa được lưu kèm lý do, và dùng làm dữ liệu khi Quản trị viên huấn luyện lại mô hình.
- Dòng **Kiểm tra ngẫu nhiên** trên màn Kiểm duyệt cho biết máy sai bao nhiêu câu trong số đã xem. Nếu tỷ lệ này tăng, báo Quản trị viên.

## 7. Dữ liệu nhập trước khi có quy tắc này

Để đưa câu cũ vào hàng chờ theo quy tắc hiện tại, Quản trị viên sao lưu rồi chạy:

```powershell
$env:PYTHONPATH = "src"
python -m voc.cli review-rescan --db data/runtime/voc_workspace.db
```

Lệnh không đổi nhãn và không đụng tới câu đã duyệt.
