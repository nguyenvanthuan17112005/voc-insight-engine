# Cấu hình danh mục chủ đề

Dành cho người sửa chủ đề hoặc từ khóa. Tình trạng: bản nháp 01/01/2027, chờ một thành viên khác trong nhóm duyệt.

Mọi thay đổi ở đây chỉ áp dụng cho phản hồi **nhập sau đó**. Phản hồi cũ giữ nguyên nhãn.

## 1. Chủ đề đang dùng

Danh mục nằm ở `configs/taxonomy_v0.1.csv`:

| Mã | Tên trong hệ thống | Nghĩa |
|---|---|---|
| T01 | `response_time` | Tốc độ trả lời của bộ phận |
| T02 | `quotation_clarity` | Báo giá dễ hiểu, đủ hạng mục |
| T03 | `delivery_communication` | Thông báo lịch giao, trễ hẹn |
| T04 | `product_documentation` | Hướng dẫn, catalogue, chứng nhận |
| T05 | `service_coordination` | Lịch kỹ thuật viên, hẹn lịch |
| T06 | `reported_product_concern` | Khách nêu sự cố thiết bị |
| T07 | `spam` | Tin rác, chỉ người kiểm duyệt gắn |

T01 đến T06 là 6 chủ đề nêu trong RFP. T07 không tính vào số liệu chủ đề.

Ý nghĩa các cột: `description` là phạm vi, `exclusions` là phần không thuộc chủ đề, `example` là câu ví dụ. Cột `mode` có hai giá trị: `auto` để máy tự gắn, `manual_only` để chỉ người gắn.

## 2. Thêm từ khóa cho chủ đề có sẵn

Đây là việc hay cần nhất, ví dụ khách gọi báo giá là "phiếu chào hàng".

Từ khóa mặc định nằm ở biến `THEME_KEYWORDS` trong `src/voc/rules.py`. Nên sửa tại đây, thêm một test trong `tests/test_rules.py`, rồi chạy:

```powershell
$env:PYTHONPATH = "src"
python -m unittest tests.test_rules
```

Sau đó tắt và bật lại máy chủ.

Có thể thay từ khóa mà không sửa mã bằng tệp `configs/keyword_library.json`. Khi có tệp này, hệ thống dùng danh sách trong tệp **thay cho** danh sách mặc định, nên từ khóa thêm vào `rules.py` sau đó sẽ không có tác dụng. Chỉ chọn một trong hai cách.

Khi chọn từ khóa:

- Dùng cụm từ rõ nghĩa. "chào hàng" tốt hơn "hàng".
- Thử cả câu có từ đó nhưng không thuộc chủ đề, để tránh gắn nhầm.

## 3. Thêm từ khóa cảnh báo

Từ khóa báo ưu tiên, như cháy, giật điện, nằm ở `configs/priority_keywords.csv`. Thêm một dòng, mã không được trùng:

```csv
P99,safety,mùi khét lẹt
```

Không xóa từ khóa nhóm `safety` khi chưa hỏi người phụ trách, vì có thể bỏ sót phản ánh nguy hiểm.

## 4. Thêm chủ đề mới

Cần trưởng nhóm đồng ý trước, vì số liệu trước và sau khi thêm sẽ không so sánh được. Tối đa 12 chủ đề.

1. Thêm một dòng vào `configs/taxonomy_v0.1.csv`, ví dụ `T08,warranty_policy,no,Chính sách hậu mãi,,,auto`.
2. Thêm từ khóa cho `warranty_policy` theo mục 2. Thiếu bước này thì máy không bao giờ gắn chủ đề mới.
3. Thêm tên tiếng Việt ở ba chỗ: `frontend/src/lib/api.ts`, `src/voc/web/adapters.py`, `src/voc/reporting.py`.
4. Build lại giao diện, chạy toàn bộ test, bật lại máy chủ.
5. Ghi lại ngày thêm để chú thích khi so sánh theo thời gian.

Mô hình cục bộ chỉ biết 6 chủ đề ban đầu, nên chủ đề mới chỉ được nhận bằng từ khóa.

Không đổi tên hoặc xóa chủ đề đang có phản hồi: nhãn cũ vẫn giữ tên cũ và sẽ không còn khớp danh mục.

## 5. Thử sau khi sửa

Mở màn **Thử trực tiếp**, gõ một câu có từ khóa mới và một câu dễ nhầm. Câu thử không được lưu lại.

## Đã kiểm tra

Ngày 01/01/2027, đã thử trên bản sao của `configs/`: thêm từ khóa qua `keyword_library.json`, thêm từ khóa cảnh báo, và thêm một chủ đề mới ở phần luật. Chưa thử phần hiển thị chủ đề mới trên giao diện (bước 3 và 4 của mục 4).
