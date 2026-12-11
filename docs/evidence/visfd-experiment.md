# Thử nghiệm: dùng bộ dữ liệu công khai UIT-ViSFD để train phần cảm xúc

Ngày thử: 11/12/2026. Kết luận: **không bật mặc định**. Bộ dữ liệu chỉ được giữ lại dưới dạng tùy chọn
(`--visfd-limit`) để thử nghiệm.

## Nguồn dữ liệu

- **UIT-ViSFD**: 11.122 bình luận về điện thoại trên một sàn thương mại điện tử Việt Nam. Mỗi bình luận
  được gán cảm xúc cho từng khía cạnh trong 10 khía cạnh.
- Tác giả: Phan et al. (2021), *SA2SL: From Aspect-Based Sentiment Analysis to Social Listening System
  for Business Intelligence*, KSEM 2021.
- Bản dùng trong thử nghiệm: https://huggingface.co/datasets/visolex/ViSFD (repo gốc:
  https://github.com/LuongPhan/UIT-ViSFD).
- Giấy phép: **chỉ dùng cho nghiên cứu**. Doanh nghiệp muốn dùng thương mại phải liên hệ tác giả.
- Dữ liệu tải về nằm ở `data/external/` và không đưa vào git.

## Cách dùng

- Chỉ lấy bình luận thuộc tập train của ViSFD mà mọi khía cạnh có **cùng một** cảm xúc. Cả bình luận
  được gán đúng cảm xúc đó.
- Số bình luận lấy theo từng nhãn được cân bằng với nhau. Riêng nhãn trung lập chỉ có khoảng 150 bình luận.
- Các khía cạnh điện thoại (pin, camera…) **không** được quy đổi sang 6 chủ đề của ứng dụng.
  Dữ liệu này chỉ dạy phần cảm xúc; phần chủ đề vẫn chỉ học từ dữ liệu cùng lĩnh vực.

## Kết quả

Số liệu là F1 cảm xúc theo khía cạnh, cách "luật + mô hình". Có hai cấu hình dữ liệu train:

- **Chỉ dữ liệu A**: chỉ dùng dữ liệu dự án A.
- **A + 179 câu nháp**: dữ liệu A cộng 179 câu tự soạn, dùng nhãn gợi ý và chưa được duyệt.

| Dữ liệu train | Số bình luận ViSFD | Tập test A | 60 câu viết tay | 12 câu unseen | VN02 |
|---|---|---|---|---|---|
| Chỉ dữ liệu A | 0 | 0,634 | — | 0,349 | 0,775 |
| Chỉ dữ liệu A | 2.108 | 0,619 | — | 0,536 | 0,775 |
| A + 179 câu nháp | 0 | 0,594 | 0,298 | 0,358 | 0,822 |
| A + 179 câu nháp | 2.108 | 0,552 | 0,308 | 0,584 | 0,822 |

Nếu chỉ xét mô hình (bỏ luật), F1 cảm xúc trên 60 câu viết tay chỉ tăng từ 0,268 lên 0,281.

## Nhận xét

- Trên câu viết theo lĩnh vực của dự án (60 câu viết tay), điểm gần như **không đổi**.
- Trên tập test A, điểm **giảm** khoảng 0,04.
- Bộ 12 câu unseen tăng nhiều, nhưng 12 câu là quá ít để kết luận.
- Nguyên nhân là **khác lĩnh vực**. Bình luận mua điện thoại nói về pin, camera, giá; phản hồi doanh
  nghiệp của Song Nhật nói về giao hàng, báo giá, kỹ thuật và thiết bị công nghiệp.
- Bài học rút ra: dữ liệu công khai tiếng Việt không thay được dữ liệu cùng lĩnh vực. Để cải thiện thật
  sự, vẫn cần câu đã duyệt nhãn trong `self_labeled.csv` hoặc dữ liệu thật của Song Nhật.
