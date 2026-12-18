# Quyết định cấu hình AI (`AI-002`)

Tài liệu đối chiếu số đo hiện có trong `models/local_voc_model/meta.json` (không thay đổi `configs/ai_config.json`, không thay đổi model hay ngưỡng hybrid trong Phase 1).

## 1. Số liệu so sánh (trên 204 bản ghi tổng hợp, `human_review_records = 0`)

| Cấu hình | `theme_macro_f1` | `theme_min_f1` | `aspect_sentiment_e2e_macro_f1` | `abstentions` | Ghi chú |
|---|---:|---:|---:|---:|---|
| `rules_only` | `0.4590` | `0.0800` | `0.2666` | `67` | Thuần luật từ khóa, tỷ lệ bỏ qua cao |
| `model_only` | `0.8162` | `0.6528` | `0.8579` | `0` | Logistic regression (`numpy`) trên tập tổng hợp |
| `hybrid` *(đang bật)* | `0.5589` | `0.1176` | `0.5627` | `0` | Ngưỡng hiện tại bảo thủ hơn `model_only` |

## 2. Giới hạn của số đo hiện tại

- Toàn bộ số đo trên được **đo trên 204 bản ghi tổng hợp, chưa có nhãn người** (`human_review_records = 0`, `self_labeled_ai_checked = 179`).
- Chưa có tập kiểm thử vàng do người gán nhãn độc lập, nên không dùng số đo này để kết luận độ chính xác trên dữ liệu vận hành thực tế của Song Nhật.

## 3. Trạng thái

**Chờ chủ dự án quyết định** (giữ `hybrid`, chuyển sang `model_only`, hoặc hiệu chỉnh ngưỡng sau khi có tập đánh giá do người gán nhãn ở Phase 2).
