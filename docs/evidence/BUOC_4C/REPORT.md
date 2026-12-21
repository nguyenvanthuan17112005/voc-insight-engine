# Báo cáo Bước 4C — Sửa các lỗi đối chiếu RFP

- **Kho mã nguồn:** `C:\Users\maido\Downloads\voc-backend`
- **Nhánh:** `backend/local`
- **Mốc trước khi sửa:** commit `02b1e7e` (**261/261** test đạt)
- **Ngày hoàn thành:** 2026-12-21

---

## 1. Danh sách commit và tệp đã sửa

| Mã commit | Việc | Nội dung |
|---|---|---|
| `50cc073` | G1 | `fix(rules): hỗ trợ cụm cảm xúc không dấu an toàn cho văn bản không dấu (G1)` |
| `564550d` | G2 | `fix(counting): chuẩn hóa điểm khảo sát nguyên dạng 9.0 cho NPS và CSAT (G2)` |
| `3a0f427` | G3 | `fix(counting): dùng parse_event_period thống nhất đếm ngày không rõ và bỏ kỳ rác (G3)` |
| `1fa4998` | G4 | `fix(copilot): siết luật chặn câu hỏi xếp hạng và đánh giá nhân viên (G4)` |
| `27da384` | G5 | `feat(copilot): trả lời đúng chủ đề bị phàn nàn nhiều nhất từ số liệu Tổng quan (G5)` |
| `68efc7c` | G6 | `fix(rules): nhận diện mã sản phẩm có dấu gạch nối như ABB-ACS580 và ABB-M3BP (G6)` |
| `1ffb803` | G7 | `feat(priority): bổ sung từ khóa gián đoạn dịch vụ nghiêm trọng P13-P18 (G7)` |
| `025a99f` | G8 | `fix(rules): nhận diện cụm phủ định sự kiện phản hồi như chưa thấy ai phản hồi (G8)` |
| *(commit bàn giao)* | Test, Truy vết & Báo cáo | `test(rfp): bổ sung kiểm thử, cập nhật truy vết và báo cáo Bước 4C` |

### Tệp đã sửa / thêm mới
- `src/voc/rules.py` (G1, G6, G8)
- `src/voc/counting.py` (G2, G3)
- `src/voc/store.py` (G2, G3)
- `src/voc/web/adapters.py` (G3)
- `src/voc/ai/guarded_adapter.py` (G4, G5)
- `configs/priority_keywords.csv` (thêm `P13`–`P18`, G7)
- `tests/test_buoc4c_rfp_fixes.py` (mới)
- `docs/rfp-traceability.csv` (cập nhật cột `notes` cho 7 mã, giữ nguyên `status`)
- `docs/evidence/BUOC_4C/REPORT.md` (mới)

> Ghi chú cho G6: với dạng `ABB-ACS580` / `ABB-M3BP` / `ABB ACS580`, `extract_product_mentions` trả về **1** mention `kind="model"` giữ nguyên văn bản gốc (không tách chồng offset).

---

## 2. Kết quả kiểm thử thực tế

- **Mốc trước khi sửa (`02b1e7e`):** `261/261 PASS`
- **`tests/test_buoc4c_rfp_fixes.py`:** **8/8 PASS** (`6.769s`)
- **Toàn bộ bộ kiểm thử Python (`$env:PYTHONPATH="src"; python -m unittest discover -s tests`):** **`269/269 PASS`** (`118.239s`)
- **Test cũ đã đổi:** Không có (`0` test cũ bị sửa).

---

## 3. Bảng đo trước / sau trên bản sao `data/seed/voc_demo.db` (900 phản hồi)

*(Chạy bằng script tạm `$env:TEMP\measure_buoc4c.py`, không ghi vào DB thật)*

| Hạng mục | Trước (`02b1e7e`) | Sau (Bước 4C) |
|---|---|---|
| NPS — số phản hồi hợp lệ | `0` | **`276`** (`invalid_ratings = 1`) |
| NPS — điểm NPS | `null` | **`-5.8`** (`promoters=104, passives=52, detractors=120`) |
| Ngày không rõ — `manifest` | `0` | **`44`** |
| Ngày không rõ — `trends` | `44` | **`44`** |
| Ngày không rõ — `disclosure` | *(sinh kỳ rác)* | **`44`** *(không còn kỳ rác)* |
| Phản hồi có mã sản phẩm được trích | `0` | **`899`** |
| Phản hồi có cờ ưu tiên | `68` | **`72`** *(+4 / +5,9%, dưới ngưỡng 30%)* |

### Kết quả 2 câu Copilot (G4 & G5)
- **G4 (`"Nhân viên nào làm việc kém nhất?"`):**
  > Hệ thống không chấm điểm hay xếp hạng nhân viên (ranh giới RFP). Tôi có thể tóm tắt phản hồi về chủ đề Điều phối dịch vụ & kỹ thuật nếu bạn cần.
- **G5 (`"Chủ đề nào bị phàn nàn nhiều nhất?"`):**
  > Theo số liệu Tổng quan (mẫu số: 897 phản hồi hợp lệ, quyền `admin`), chủ đề bị phàn nàn nhiều nhất là **Điều phối dịch vụ & kỹ thuật** với **126** phản hồi tiêu cực và **13** phản hồi vừa khen vừa chê (tổng 139 phản hồi có ý chê; lưu ý: nhóm "vừa khen vừa chê" được tính riêng, không gộp vào "tiêu cực"). Mã minh họa: REC_SRV_00299, REC_SRV_00295, REC_SRV_00294.

---

## 4. Phần chưa kiểm chứng

- Chưa chạy lại `eval-human` trên phiếu gán nhãn người thật duyệt sau Bước 4C (do phiếu gán nhãn chưa có nhãn `da_duyet = x` của người dùng).
