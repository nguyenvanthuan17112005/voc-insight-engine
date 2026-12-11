# Đánh giá mô hình phân loại cục bộ (không dùng API)

- Thời điểm train: 2026-12-11T06:08:45+00:00
- Dữ liệu train: 564 bản ghi + 0 bản ghi do nhân viên kiểm duyệt (nhân trọng số x2); val: 123; test: 204
- Câu tự gán nhãn đã duyệt (`self_labeled.csv`): 120 câu train (x2), 59 câu test độc lập; trong đó 0 câu người duyệt, 179 câu **chỉ do AI kiểm tra** (chưa có người duyệt); còn 0 câu chưa duyệt (không dùng)
- Thời gian train: 6.2 giây; dự đoán trung bình: 0.33 ms/bản ghi
- **Lưu ý:** dữ liệu hiện là dữ liệu tổng hợp (synthetic) của nhóm, chưa phải dữ liệu thật của Song Nhật. Số liệu dưới đây chỉ so sánh các cách làm với nhau, không dùng để nghiệm thu AT 01/AT 02.

## So sánh trên tập test (không dùng khi train)

| Cách | Theme macro F1 | Theme F1 thấp nhất | Aspect sentiment F1 (e2e) | Không gán được chủ đề |
|---|---|---|---|---|
| Chỉ luật từ khóa (trước) | 0.459 | 0.080 | 0.267 | 68/204 |
| Chỉ mô hình | 0.816 | 0.653 | 0.858 | 0/204 |
| Luật + mô hình (đang dùng) | 0.559 | 0.118 | 0.568 | 0/204 |

## F1 theo chủ đề (luật + mô hình)

| Chủ đề | Support | Precision | Recall | F1 |
|---|---|---|---|---|
| response_time | 3 | 0.062 | 1.000 | 0.118 |
| quotation_clarity | 45 | 0.957 | 1.000 | 0.978 |
| delivery_communication | 10 | 0.476 | 1.000 | 0.645 |
| product_documentation | 0 | 0.000 | 0.000 | 0.000 |
| service_coordination | 99 | 0.620 | 0.495 | 0.551 |
| reported_product_concern | 47 | 0.336 | 1.000 | 0.503 |

## Bộ kiểm tra độc lập (câu viết tay, không sinh từ cùng mẫu)

| Bộ | Cách | Theme macro F1 | Aspect sentiment F1 (e2e) | Không gán được |
|---|---|---|---|---|
| self_labeled | Chỉ luật | 0.632 | 0.238 | 22/59 |
| self_labeled | Chỉ mô hình | 0.794 | 0.330 | 2/59 |
| self_labeled | Luật + mô hình | 0.820 | 0.332 | 1/59 |
| unseen_independent | Chỉ luật | 0.500 | 0.347 | 4/12 |
| unseen_independent | Chỉ mô hình | 0.920 | 0.388 | 0/12 |
| unseen_independent | Luật + mô hình | 0.880 | 0.420 | 0/12 |
| vn02_language | Chỉ luật | 1.000 | 0.822 | 1/9 |
| vn02_language | Chỉ mô hình | 0.861 | 0.472 | 1/9 |
| vn02_language | Luật + mô hình | 1.000 | 0.822 | 1/9 |

## Ghi chú phương pháp

- Dữ liệu dự án A (891 câu, 1 chủ đề/câu) được quy đổi sang 6 chủ đề của ứng dụng và **chia lại theo mẫu câu** (template) để câu test không trùng mẫu với câu train. Chia ngẫu nhiên ban đầu làm 66% câu test giống câu train ≥ 50% và cho F1 ảo 0,99.
- Dữ liệu dự án A không có chủ đề `product_documentation`; chủ đề này chỉ được học từ câu tự gán nhãn (nếu đã duyệt).
- Câu tự gán nhãn (`self_labeled.csv`) do AI soạn và gợi ý nhãn; dòng đánh dấu `ai` mới chỉ được AI rà lại, dòng `x` đã có người duyệt. Đây chưa phải phản hồi thật của khách hàng, và bộ test 60 câu cũng do cùng nguồn soạn nên số đo trên đó có thể cao hơn thực tế.
- Nhãn gốc chỉ có 1 chủ đề/câu nên khi luật gắn thêm chủ đề phụ đúng thực tế vẫn bị tính là sai — F1 của cách "Luật + mô hình" trên tập test vì vậy thấp hơn thực tế.
- Cờ cảnh báo an toàn (ANL 05) luôn do luật xác định quyết định; mô hình không bật/tắt cờ này.
