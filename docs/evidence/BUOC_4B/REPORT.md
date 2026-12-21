# Báo cáo Bước 4B — Sửa cảm xúc theo khía cạnh bị chép từ cả câu

- **Kho mã nguồn:** `C:\Users\maido\Downloads\voc-backend`
- **Nhánh:** `backend/local`
- **Ngày hoàn thành:** 2026-12-21

---

## 1. Danh sách commit và tệp đã sửa

| Mã commit | Việc | Nội dung |
|---|---|---|
| `bdec0f3` | F1 | `fix(rules): gán neutral thay vì chép sentiment_hint khi khía cạnh không có từ cảm xúc (F1)` |
| `3eb9394` | F2 | `fix(rules): bỏ chữ ký tổ đội trong ngoặc ở cuối câu khi phân tích chủ đề và cảm xúc (F2)` |
| `fc788d2` | F3 | `feat(rules): bổ sung các từ tích cực phổ biến vào POSITIVE_HINTS (F3)` |
| `*(commit F4)*` | F4 | `test(rules): bổ sung kiểm thử cảm xúc khía cạnh và chữ ký tổ đội (F4)` |
| `*(commit F5)*` | F5 | `docs(evidence): thêm báo cáo đo trước/sau Bước 4B` |

### Tệp đã sửa / thêm mới
- `src/voc/rules.py` (F1, F2, F3)
- `tests/test_buoc4b_aspect_sentiment.py` (F4)
- `docs/evidence/BUOC_4B/REPORT.md` (F5)

---

## 2. Kết quả kiểm thử thực tế

- **`tests/test_buoc4b_aspect_sentiment.py` + `tests/test_local_model.py`:** `29/29 PASS` (`2.161s`) — bao gồm `test_model_still_fills_aspects_without_rule_cues`.
- **Toàn bộ bộ kiểm thử Python (`$env:PYTHONPATH="src"; python -m unittest discover -s tests`):** **`261/261 PASS`** (`114.438s`).
- **Test cũ phải đổi:** Không có (`0` test cũ bị sửa).

---

## 3. Bảng đo F5 trước / sau trên bản sao `data/seed/voc_demo.db` (900 phản hồi)

*(Đo bằng script tạm trong `$env:TEMP\measure_buoc4b.py`, không ghi vào DB thật)*

| Chỉ số | Trước (`452a1d3`) | Sau (Bước 4B) | Chênh lệch |
|---|---:|---:|---:|
| Tổng số nhãn khía cạnh | 1.376 | 1.362 | -14 |
| Số nhãn basis `fallback` | 673 | 564 | -109 |
| Phân bố `positive` | 625 | 455 | -170 |
| Phân bố `negative` | 425 | 312 | -113 |
| Phân bố `mixed` | 42 | 31 | -11 |
| Phân bố `neutral` | 284 | 564 | +280 |
| Số phản hồi có `service_coordination` | 359 | 345 | -14 |
| Số phản hồi `needs_review = true` | 209 | 209 | **0 (0%)** |

### 10 ví dụ có nhãn thay đổi (trích từ bản sao `voc_demo.db`, ≤ 120 ký tự)
1. **`REC_SC_00003`**: *"Thiết bị ABB-ACS580 đã được lắp đặt cho hệ thống HVAC và bơm quạt của xưởng cơ điện, ca sáng #3, hoạt động êm ái, tuy nh"*
   - Trước: `product_documentation=negative, service_coordination=negative` → Sau: `product_documentation=negative, service_coordination=neutral`
2. **`REC_SC_00010`**: *"Kỹ thuật đã thực hiện bảo trì định kỳ tuần trước, tuy nhiên, phản hồi về báo giá phụ tùng ABB-M3BP vẫn chậm hơn mong đợi"*
   - Trước: `response_time=negative, quotation_clarity=negative, service_coordination=negative` → Sau: `service_coordination=neutral` (giữ 2 khía cạnh kia)
3. **`REC_SC_00014`**: *"Đơn vị Bảo trì A, ca chiều #14, đã báo cáo về trường hợp chập điện của tủ điều khiển DODGE-SLEEVOIL khi vận hành với tải"*
   - Trước: `service_coordination=negative, reported_product_concern=negative` → Sau: `service_coordination=neutral, reported_product_concern=negative`
4. **`REC_SC_00020`**: *"Rất nhanh, đặt hàng thiết bị chắn dầu và bạc đạn cho BALDOR-NEMA từ đầu tháng mà hôm sau mới nhận được, đúng với ca đêm "*
   - Trước: `delivery_communication=positive` → Sau: `delivery_communication=neutral`
5. **`REC_SC_00023`**: *"Đúng là tốc độ giao hàng chậm chạp, đặt từ đầu tháng mà hôm nay mới nhận được thiết bị ABB-M3BP từ tổ bảo trì B, ca đêm "*
   - Trước: `response_time=negative, delivery_communication=negative, service_coordination=negative` → Sau: `service_coordination=neutral`
6. **`REC_SC_00026`**: *"Giao hàng linh kiện ABB-ACS880 đúng hẹn trong ba ngày, không gặp bất kỳ sự cố nào từ phía kho Bắc Ninh liên quan đến dây"*
   - Trước: `delivery_communication=positive, reported_product_concern=positive` → Sau: `delivery_communication=positive, reported_product_concern=neutral`
7. **`REC_SC_00030`**: *"Rất nhanh đấy, đặt hàng chắn dầu và bạc đạn cho ABB-M3BP từ đầu tháng mà hôm nay mới nhận được, đúng vào đợt kiểm tra đị"*
   - Trước: `delivery_communication=positive, service_coordination=positive` → Sau: `delivery_communication=neutral, service_coordination=neutral`
8. **`REC_SC_00032`**: *"Kỹ thuật đã thực hiện bảo trì định kỳ tuần trước, tuy nhiên, phản hồi báo giá phụ tùng ABB-ACS880 vẫn còn chậm so với kỳ"*
   - Trước: `response_time=negative, quotation_clarity=negative, service_coordination=negative` → Sau: `service_coordination=neutral`
9. **`REC_SC_00038`**: *"Giao hàng linh kiện ABB-ACS580 đúng hẹn trong ba ngày, không gặp bất kỳ sự cố nào từ kho Long An. Tình huống này xảy ra "*
   - Trước: `delivery_communication=positive, service_coordination=positive, reported_product_concern=positive` → Sau: `delivery_communication=positive, service_coordination=neutral, reported_product_concern=neutral`
10. **`REC_SC_00045`**: *"Kỹ thuật đã thực hiện bảo trì định kỳ tuần trước, tuy nhiên, phản hồi về báo giá phụ tùng ABB-M3BP vẫn chậm hơn mong đợi"*
   - Trước: `response_time=negative, quotation_clarity=negative, service_coordination=negative` → Sau: `service_coordination=neutral`

---

## 4. Cách làm mới dữ liệu demo & phần chưa kiểm chứng

- **Làm mới dữ liệu demo:** Hiện **chưa có** lệnh CLI riêng để phân tích lại toàn bộ bản ghi đang lưu sẵn trong `data/seed/voc_demo.db` (`scripts/start_web.py` chỉ chép file DB mẫu sang `data/runtime/` nếu chưa tồn tại). Để cập nhật kết quả hiển thị trên DB mới, cần chạy lại luồng nhập từ các tệp CSV mẫu qua API/CLI hoặc viết script cập nhật riêng khi cần.
- **Phần chưa kiểm chứng:** Chưa chạy `eval-human` trên dữ liệu do người thật gán nhãn sau Bước 4B (vì phiếu gán nhãn hiện chưa có dòng `da_duyet = x` của người dùng).
