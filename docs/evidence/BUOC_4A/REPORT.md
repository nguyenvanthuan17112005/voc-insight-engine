# Báo cáo Bước 4A — Công cụ gán nhãn và đo độ chính xác AI

- **Kho mã nguồn:** `C:\Users\maido\Downloads\voc-backend`
- **Nhánh:** `backend/local`
- **Ngày hoàn thành:** 2026-12-21

---

## 1. Commit và tệp đã tạo / chỉnh sửa

| Mã commit | Việc | Nội dung |
|---|---|---|
| `af8a55b` | D1 | `feat(eval): thêm lệnh label-sheet, label-check và hướng dẫn gán nhãn (D1)` |
| `ff3ec67` | D2 | `feat(eval): thêm lệnh eval-human so sánh rules_only, model_only và hybrid (D2)` |
| *(commit bàn giao)* | Test & Report | `test(eval): bổ sung kiểm thử và báo cáo Bước 4A` |

### Tệp đã tạo / sửa
- `src/voc/ai/label_tools.py` (`generate_label_sheet`, `check_label_sheet`, `evaluate_human_labels`)
- `src/voc/cli.py` (thêm lệnh `label-sheet`, `label-check`, `eval-human`)
- `docs/HUONG_DAN_GAN_NHAN.md` (hướng dẫn gán nhãn 1 trang theo `configs/taxonomy_v0.1.csv`)
- `data/training/phieu_gan_nhan_300.csv` (300 câu: 180 `train`, 120 `test`, UTF-8 BOM mở trực tiếp bằng Excel; cột `chu_de`, `cam_xuc`, `da_duyet` để trống hoàn toàn, `human_reviewed = 0`)
- `tests/test_buoc4a_label_tools.py`
- `docs/evidence/BUOC_4A/REPORT.md`

---

## 2. Kết quả kiểm thử thực tế

- **Kiểm tra sinh phiếu thật (`data/training/phieu_gan_nhan_300.csv`):**
  - `python -m voc.cli label-sheet --n 300 --out data/training/phieu_gan_nhan_300.csv`: `300` câu (`180 train`, `120 test`), tập `test` phủ đủ cả 6 chủ đề (`delivery_communication`, `product_documentation`, `quotation_clarity`, `reported_product_concern`, `response_time`, `service_coordination`), `human_reviewed = 0`.
  - `python -m voc.cli label-check data/training/phieu_gan_nhan_300.csv`: `valid = true`, `errors = []`, `human_reviewed = 0`, `unreviewed = 300`.
- **`tests/test_buoc4a_label_tools.py`:** `3/3 PASS` (`0.150s`).
- **Toàn bộ bộ kiểm thử Python (`$env:PYTHONPATH="src"; python -m unittest discover -s tests`):** **`252/252 PASS`** (`113.722s`).

---

## 3. Đường dẫn phiếu gán nhãn & việc bạn cần làm tiếp

- **Phiếu gán nhãn:** `C:\Users\maido\Downloads\voc-backend\data\training\phieu_gan_nhan_300.csv`
- **Hướng dẫn:** `C:\Users\maido\Downloads\voc-backend\docs\HUONG_DAN_GAN_NHAN.md`

**Các bước tiếp theo do người gán nhãn thực hiện:**
1. Mở `data\training\phieu_gan_nhan_300.csv` bằng Excel, tự điền `chu_de`, `cam_xuc` và đánh dấu `da_duyet = x` sau khi kiểm xong từng câu (tuyệt đối không dùng tự động).
2. Kiểm tra lỗi cú pháp trước khi đo:
   ```powershell
   $env:PYTHONPATH="src"; python -m voc.cli label-check data\training\phieu_gan_nhan_300.csv
   ```
3. Chạy đo và so sánh 3 cấu hình (`rules_only`, `model_only`, `hybrid`) trên tập `test` do người duyệt:
   ```powershell
   $env:PYTHONPATH="src"; python -m voc.cli eval-human data\training\phieu_gan_nhan_300.csv
   ```
   (Kết quả chi tiết sẽ được ghi tại `docs/evidence/BUOC_4A/KET_QUA_<ngày>.md`.)

---

## 4. Sửa rò rỉ dữ liệu (Bước 4A-Sửa)

### Commit cục bộ & tệp đã sửa
| Mã commit | Việc | Nội dung |
|---|---|---|
| `057dbd0` | E1 | `feat(eval): thêm find_leakage kiểm tra rò rỉ tập test trong label-check (E1)` |
| `53da356` | E2 | `feat(eval): thêm chế độ --holdout-retrain mô hình tạm chống rò rỉ dữ liệu (E2)` |
| `e15872b` | E2b | `feat(eval): thêm tùy chọn --exclude-note bỏ câu do nhân viên viết khi đo (E2b)` |
| `8f51dd0` | E3 | `test(eval): bổ sung kiểm thử chống rò rỉ dữ liệu và exclude-note (E3)` |
| *(commit E4)* | E4 | `docs(evidence): cập nhật báo cáo Bước 4A-Sửa chống rò rỉ dữ liệu` |

### Chạy thử chỉ đọc trên `data/training/phieu_gan_nhan_300_NHAP.csv`
- **Không sửa, không ghi, không commit** `phieu_gan_nhan_300_NHAP.csv`.
- **`label-check data/training/phieu_gan_nhan_300_NHAP.csv`:**
  - `total_rows = 300`, `human_reviewed = 0`, `ai_checked = 292`, `unreviewed = 8`, `valid = true`.
  - Rò rỉ tập test: `120/120` câu trùng nguồn huấn luyện (`train.jsonl`: 24, `val.jsonl`: 8, `test.jsonl`: 16, `self_labeled.csv (train)`: 43, `self_labeled.csv (test)`: 29).
- **`eval-human data/training/phieu_gan_nhan_300_NHAP.csv`:**
  - Kết quả ghi tại `docs/evidence/BUOC_4A/KET_QUA_NHAP_2026-12-21.md`.
  - `evaluated_test_count = 0` (vì chưa có câu nào người duyệt `da_duyet = x`), bỏ qua `ai`: `277`, chưa duyệt: `8`, lọc bỏ theo `--exclude-note "câu do nhân viên viết"`: **`15`** dòng.
  - In cảnh báo: `CẢNH BÁO: chưa đủ dữ liệu để kết luận (cần >= 50 câu test do người duyệt, hiện có 0 câu).`

### Kết quả kiểm thử
- `tests/test_buoc4a_label_tools.py`: **6/6 PASS** (`0.422s`) — kiểm tra `find_leakage`, `--holdout-retrain` (`remaining_overlap == 0`), hash thư mục `models/` không đổi trước/sau khi chạy, cảnh báo `--use-production-model`, và `--exclude-note`.
- Toàn bộ bộ kiểm thử Python (`$env:PYTHONPATH="src"; python -m unittest discover -s tests`): **`255/255 PASS`** (`120.926s`).
