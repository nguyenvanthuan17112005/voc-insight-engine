# Kịch bản demo theo RFP mục 13 "Required demonstration"

RFP yêu cầu demo đủ các tình huống sau:

- phủ định tiếng Việt
- cảm xúc khác nhau theo từng khía cạnh
- phản hồi bị chuyển tiếp
- nhiều vụ việc từ một khách hàng
- không rõ ngày
- thiếu một kênh dữ liệu
- phản hồi mâu thuẫn
- phản ánh cần ưu tiên
- nguồn bị hạn chế
- bản ghi đã xóa

Ngoài ra phải chứng minh được ba điều:

- cảm xúc không bị đổi thành NPS
- tin nhắn lặp lại không thành khách hàng mới
- nguyên nhân chưa kiểm chứng vẫn chỉ là giả thuyết

Dữ liệu demo nằm trong `data/demo/`. Đây là **dữ liệu tự dựng** để minh họa, không phải phản hồi thật của Song Nhật.

## Chuẩn bị (khoảng 1 phút)

```powershell
python scripts/demo_rfp_required.py --serve
```

Script làm các việc sau:

1. Tạo cơ sở dữ liệu riêng `data/demo/voc_demo_rfp.db`. Database làm việc `data/runtime/voc_workspace.db` không bị đụng tới.
2. Nạp dữ liệu demo.
3. Tự kiểm 13 tình huống, in kết quả "ĐẠT / LỖI" cho từng tình huống.
4. Mở ứng dụng tại http://127.0.0.1:8770.

Muốn chạy lại từ đầu thì tắt bằng `Ctrl+C` rồi chạy lại lệnh trên.

Kết quả lần chạy ngày 11/12/2026: **13/13 tình huống đạt**. Bộ test `tests/test_rfp_required_demo.py` cũng kiểm tra lại đúng 13 tình huống này.

## Thứ tự trình bày (khoảng 10 phút)

| # | Tình huống | RFP | Làm gì trên màn hình | Điều cần nói |
|---|---|---|---|---|
| 1 | Phủ định tiếng Việt | ANL 03 | Phản hồi khách hàng, mở DEMO-S01 | "Giao hàng không hề trễ" được gán **trung tính**, không phải tiêu cực. Không phàn nàn cũng không có nghĩa là tích cực. |
| 2 | Cảm xúc theo khía cạnh | ANL 03, Annex B ví dụ A | Mở DEMO-S02 | Báo giá **tích cực**, thời gian phản hồi **tiêu cực**. Mỗi khía cạnh có đoạn trích riêng, không gộp thành một điểm chung. |
| 3 | Phản hồi bị chuyển tiếp | DAT 05, Annex B ví dụ B | Quản trị và kiểm toán, mục gợi ý gom nhóm | DEMO-M02 ("Fwd:") chỉ được **gợi ý** gom với DEMO-M01, phải có người duyệt mới gom. Sự cố sau đó (DEMO-M03) vẫn là vụ việc riêng. |
| 4 | Nhiều vụ việc, một khách | DAT 04, DAT 06 | Lọc theo KH-103 | 2 phản hồi, 2 vụ việc, nhưng chỉ tính 1 khách hàng. |
| 5 | Không rõ ngày | DAT 07 | Tổng quan, dòng dưới biểu đồ xu hướng | DEMO-S05 không có ngày nên bị loại khỏi xu hướng theo tháng, kèm số lượng. Hệ thống không lấy ngày nhập để thay. |
| 6 | Thiếu kênh dữ liệu | DAT 02 | Nói về bước kiểm tra của script: nạp khảo sát sau cùng | Khi chưa có khảo sát, độ phủ báo **thiếu `survey_response`** và NPS không khả dụng. Nạp xong thì độ phủ đầy đủ. |
| 7 | Phản hồi mâu thuẫn | mục 3 | Lọc theo VV-106 | Lần 1 tích cực, lần 2 tiêu cực. Cả hai được giữ nguyên theo từng mục, không ghi đè lên nhau. |
| 8 | Phản ánh ưu tiên | ANL 05, Annex B ví dụ C | Phản ánh cần ưu tiên, mở DEMO-S08 | "Quá nhiệt, mùi khét" bật cờ P05, P07 theo luật cố định. Hệ thống ghi là "khách hàng phản ánh", không kết luận lỗi. |
| 9 | Nguồn bị hạn chế | SEC 01, SEC 04 | Đăng nhập **Phân tích viên** tìm DEMO-S09, rồi đăng nhập **Kiểm duyệt viên** tìm lại | Phân tích viên không thấy bản ghi restricted, kể cả trong số liệu tổng hợp. Kiểm duyệt viên thì thấy. |
| 10 | Bản ghi đã xóa | DAT 08, SEC 06 | Quản trị và kiểm toán, nhật ký xóa | DEMO-S10 đã bị xóa bằng tombstone. Nạp lại cùng tệp CSV cũng không làm nó xuất hiện lại. |
| 11 | Cảm xúc không thành NPS | ANL 07, Annex B ví dụ D | Tổng quan, ô "Chỉ số NPS khảo sát gốc" | NPS = **33,3**, tính chỉ từ 3 điểm khảo sát (9, 10, 4). DEMO-V01 có lời khen nhưng không chấm điểm nên không được tính. |
| 12 | Lặp lại không thành khách mới | DAT 05, DAT 06 | Lọc theo KH-111 | 2 tin nhắn giống nhau, vẫn chỉ 1 khách hàng, được gợi ý gom kiểu `repeated_copy`. |
| 13 | Nguyên nhân là giả thuyết | ANL 04, INS 01 | Báo cáo và xuất dữ liệu, mở báo cáo "Demo RFP mục 13" | Ghi chú "Có thể do lỗi sản xuất" nằm ở mục **Giả thuyết (chưa kiểm chứng)**, không nằm trong phần dữ kiện. |

### Gõ thử trực tiếp (nếu được hỏi)

Vào màn hình Chủ đề và cảm xúc, kéo xuống ô **Thử phân tích một câu phản hồi**. Bấm một câu ở dòng "Câu mẫu theo RFP" (hoặc tự gõ), rồi bấm **Phân tích thử**:

- "Báo giá rõ ràng nhưng phản hồi chậm": báo giá tích cực, thời gian phản hồi tiêu cực.
- "Không có gì phàn nàn": không gán chủ đề, không gán tích cực, chuyển sang cần kiểm duyệt.
- "Ừ, giao nhanh thật, đợi 2 tuần mới tới": chuyển sang **cần kiểm duyệt** vì có thể là mỉa mai.
- "Biến tần bốc khói": bật cờ ưu tiên.

## Giới hạn cần nói trung thực

- Dữ liệu demo do nhóm tự dựng. Theo RFP mục 8, độ chính xác chỉ được nghiệm thu trên **≥ 600 phản hồi thật**, có 2 người gán nhãn độc lập.
- Mỉa mai chỉ được **phát hiện để chuyển cho người duyệt**: tín hiệu tích cực và tiêu cực xuất hiện cùng lúc mà không có từ nối đối lập. Hệ thống không tự hiểu mỉa mai.
- Với văn bản không dấu, luật chỉ khớp những từ khóa có từ hai chữ trở lên. Một chữ đơn như "cham" có thể là "chậm" hoặc "chăm", nên luật không khớp để tránh hiểu nhầm. Mô hình AI cục bộ bù một phần cho trường hợp này.
- Tình huống 6 (thiếu kênh) được script kiểm tra ở bước trước khi nạp khảo sát. Trên màn hình lúc demo, dữ liệu đã đủ cả 3 nguồn.
