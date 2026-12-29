# RFP: [AT 08](http://127.0.0.1:8000/rfp?q=AT%2008) Quy trình Đo lường Hiệu quả & Thời gian Xử lý Tác vụ (Usefulness & Value)

- **Mã nghiệm thu RFP**: [`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008) — Usefulness and value
- **Tệp biểu mẫu ghi log đi kèm**: [AT08_timing_log_template.csv](./AT08_timing_log_template.csv) (50 tác vụ chuẩn hóa cho 6 nhân sự)
- **Giai đoạn thực hiện theo kế hoạch RFP**: Tuần 7–10 (20 ngày quan sát thực tế tại Song Nhật)

---

## 1. Mục tiêu & Ngưỡng Nghiệm thu (RFP Mục 8 — [`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008))

1. **Giảm thời gian xử lý trung vị (Median Handling Time Reduction)**:
   - Đạt mức giảm **>= 25%** thời gian xử lý trung vị trên tối thiểu **50 tác vụ phân tích tương đương** thực hiện bởi **6 nhân sự** (so sánh quy trình thủ công hiện tại với quy trình có hỗ trợ VoC Insight Engine).
   - Công thức tính:
     $$\text{Mức giảm (\%)} = \frac{\text{Median}(T_{\text{manual}}) - \text{Median}(T_{\text{voc}})}{\text{Median}(T_{\text{manual}})} \times 100\% \ge 25\%$$
2. **Không làm tăng lỗi nghiêm trọng (No More Material Errors)**:
   - Tỷ lệ lỗi trọng yếu (gán sai chủ đề cốt lõi, bỏ sót cờ ưu tiên an toàn, trích dẫn sai nguồn hoặc sai quy gán khách hàng/nhân viên) của quy trình dùng VoC Engine phải **nhỏ hơn hoặc bằng** quy trình thủ công.
3. **Quyết định hành động có văn bản của chủ sở hữu (Owner Decisions)**:
   - Ghi nhận tối thiểu **3 quyết định bằng văn bản** của chủ sở hữu nghiệp vụ đối với các đề xuất hành động nội bộ tại `05_REVIEW` (trạng thái `accepted`, `deferred` hoặc `rejected` kèm lý do cụ thể đều hợp lệ).

---

## 2. Thiết kế Thí nghiệm Đối xứng (Counterbalanced AB / BA Protocol)

Để loại trừ sai lệch do quen tay (*learning-curve bias*) và độ khó tác vụ:
- **6 nhân sự tham gia** (`STAFF_01` đến `STAFF_06`) được chia thành 2 nhóm đối xứng:
  - **Nhóm A (`STAFF_01`, `STAFF_02`, `STAFF_03`)**: Làm quy trình **Thủ công (Manual)** trước -> **VoC Engine** sau.
  - **Nhóm B (`STAFF_04`, `STAFF_05`, `STAFF_06`)**: Làm quy trình **VoC Engine** trước -> **Thủ công (Manual)** sau.
- **50 tác vụ tương đương (`TASK_01` đến `TASK_50`)** được phân bổ theo 3 mức độ phức tạp khớp nhau (`low`, `medium`, `high`):
  - Nhóm tác vụ 1: Phân loại chủ đề & cảm xúc khía cạnh cho 1 lô phản hồi (`02_CLASSIFY`).
  - Nhóm tác vụ 2: Đối soát cờ ưu tiên an toàn và trích dẫn bằng chứng gốc (`02_CLASSIFY` / `05_REVIEW`).
  - Nhóm tác vụ 3: Tổng hợp chỉ số kỳ và rà soát bản thảo báo cáo nội bộ (`03_MEASURE` / `04_REPORTS`).
- **Quy tắc bấm giờ**:
  - Thời gian `T_voc` **bắt buộc bao gồm** cả thời gian nhân sự rà soát, kiểm tra trích dẫn gốc và hiệu chỉnh nhãn (*human review & corrections*).
  - **Đo tách riêng** (không trộn vào thời gian từng tác vụ nhưng bắt buộc ghi nhận độc lập trong báo cáo [G3](http://127.0.0.1:8000/rfp?q=G3)):
    - Thời gian chuẩn bị & xuất 3 tệp CSV (`export_preparation_mins`).
    - Thời gian bảo trì taxonomy & từ khóa (`taxonomy_maintenance_mins`).
    - Thời gian quản trị hệ thống, phân quyền, sao lưu (`administration_mins`).

---

## 3. Lưu ý Quan trọng Về Giá trị Kinh tế ([Annex E](http://127.0.0.1:8000/rfp?q=Annex%20E) Boundary)

Theo đúng điều khoản [`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008) trong RFP:
- **Đạt mục tiêu giảm `>= 25%` ở [`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008) KHÔNG tự động chứng minh mức tiết kiệm 2 phút/mục trong mô hình Phụ lục E.**
- Kết quả đo thời gian thực tế (`T_manual`, `T_voc`) cộng với chi phí giờ công chuẩn bị dữ liệu và quản trị phải được đưa ngược lại vào bảng tính kinh tế của [`DEL 01`](http://127.0.0.1:8000/rfp?q=DEL%2001) / [`DEL 04`](http://127.0.0.1:8000/rfp?q=DEL%2004) để ra quyết định mở rộng tại cổng [`G3`](http://127.0.0.1:8000/rfp?q=G3).

---

## 4. Hướng dẫn Ghi nhận & Tổng hợp Kết quả

1. Mở tệp [AT08_timing_log_template.csv](./AT08_timing_log_template.csv) và điền đầy đủ các cột `manual_seconds`, `voc_seconds`, `manual_material_errors`, `voc_material_errors` cho 50 tác vụ.
2. Ghi nhận tối thiểu 3 quyết định chủ sở hữu tại màn hình `05_REVIEW` (`Sổ đề xuất hành động nội bộ`) và đối chiếu bảng dưới đây:

| STT | Mã đề xuất (`05_REVIEW`) | Chủ sở hữu (`owner`) | Quyết định (`accept` / `defer` / `reject`) | Lý do bằng văn bản | Ngày chốt |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `[ACT-001]` | `[Trưởng DVKH]` | `[Chờ quan sát Tuần 7–10]` | `[Ghi lý do]` | `____/____/2026` |
| 2 | `[ACT-002]` | `[Trưởng Kinh doanh]` | `[Chờ quan sát Tuần 7–10]` | `[Ghi lý do]` | `____/____/2026` |
| 3 | `[ACT-003]` | `[Trưởng Kho vận]` | `[Chờ quan sát Tuần 7–10]` | `[Ghi lý do]` | `____/____/2026` |
