# Kết quả đánh giá trên nhãn người duyệt (2026-12-21)

- **Phiếu đánh giá:** `data\training\phieu_gan_nhan_300_NHAP.csv`
- **Chế độ đo:** `holdout-retrain (mô hình tạm đã loại sạch câu test)`
- **Số câu `tap=test` do người duyệt:** **0** (bỏ qua `ai`: 277, `train` đã duyệt: 0, chưa duyệt: 8)
- **Kiểm tra rò rỉ tập test:** 120/120 câu trùng nguồn huấn luyện.
- **Lọc theo ghi chú (`câu do nhân viên viết`):** đã bỏ **15** dòng.
- **Cảnh báo:** chưa đủ dữ liệu để kết luận (cần >= 50 câu test do người duyệt, hiện có 0 câu).
- **Lưu ý:** `rules_only` dùng bộ từ khóa viết tay, có thể đã được chỉnh dựa trên chính các câu này → con số `rules_only` chỉ mang tính tham khảo.

Chưa có câu `tap=test` nào được người duyệt để đo độ chính xác.

## Khuyến nghị
- Tiếp tục gán nhãn và điền `da_duyet = x` trên phiếu gán nhãn, sau đó chạy lại `eval-human`.
