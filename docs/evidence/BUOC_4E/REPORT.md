# Báo cáo Bước 4E — Cải thiện cảm xúc theo khía cạnh

- **Nhánh:** `backend/local`
- **Mốc xuất phát:** `0dc0865` (277/277 test đạt)
- **Kết quả kiểm thử cuối:** **282/282 test đạt** (`131.245s`, `PYTHONPATH=src python -m unittest discover -s tests`, không sửa test cũ nào).
- **Xác nhận quy tắc dữ liệu:**
  - Đo trên tập `test` **đúng 2 lần** (Lần 1 ngay sau K1, Lần 2 ngay sau K5), dùng `--holdout-retrain` và xuất ra thư mục tạm, không ghi đè `docs/evidence/BUOC_4A/`.
  - **Không đọc, in, trích hay chép** bất kỳ câu `tap = test` nào trong `data/training/phieu_gan_nhan_300_NHAP.csv`, không đọc mục "câu sai điển hình" của báo cáo test.
  - Không sửa `models/`, `configs/`, file `.db`, `data/training/*.csv`, `data/training/*.jsonl`, frontend.
  - Dữ liệu mô phỏng; nhãn do AI gán nháp, người duyệt xác nhận và chốt quy tắc cho 13 câu (không gọi là "nhãn do người gán độc lập").

## 1. Danh sách commit và file theo từng việc

| Việc | Commit | Nội dung | File đã sửa |
|---|---|---|---|
| K1 | `ac7c47f` | Chấp nhận câu trống `chu_de`/`cam_xuc` khi `ghi_chu` có `"không thuộc 6 chủ đề"`; tách khỏi F1 và báo riêng số câu gắn nhầm; thêm bảng F1 4 cảm xúc, ma trận nhầm lẫn cảm xúc 4×5, tỷ lệ đúng cảm xúc trên chủ đề tìm đúng; thêm `--split train\|test`. | `src/voc/ai/label_tools.py`, `src/voc/ai/training_data.py`, `src/voc/cli.py` |
| K2 | `9828382` | Bổ sung cụm từ cảm xúc vào `NEGATIVE_HINTS`, `POSITIVE_HINTS`, `UNACCENTED_NEGATIVE_HINTS`, `UNACCENTED_POSITIVE_HINTS` dựa trên tập `train` và từ thông dụng. | `src/voc/rules.py` |
| K3 | `e22ef90` | Truyền cảm xúc từ vế không chứa từ khóa chủ đề sang chủ đề đứng ngay trước trong cùng một câu (không truyền qua `.`, `!`, `?`, xuống dòng). | `src/voc/rules.py` |
| K4 | `87618b5` | Sự cố đã xử lý xong (có từ xử lý/khắc phục, không có dấu hiệu tiếp diễn, không khen trực tiếp thiết bị, không có cờ ưu tiên) gán `reported_product_concern = neutral` (`basis = "rule"`). | `src/voc/rules.py` |
| K5 | `2c40149` | Chặn mô hình gán `mixed` khi phần câu thuộc chủ đề đó không có cả ý khen lẫn ý chê; thử 5 ngưỡng `MODEL_SENTIMENT_MIN_CONF` trên `train` và chọn `0.65`. | `src/voc/ai/local_model.py` |
| K6 | `57dea96` | Thống nhất hai bản hướng dẫn gán nhãn (`docs/` và `data/training/`), bổ sung 4 quy tắc + ví dụ tự đặt, chuẩn hóa `mixed` và giữ ghi chú nguồn dữ liệu. | `docs/HUONG_DAN_GAN_NHAN.md`, `data/training/HUONG_DAN_GAN_NHAN.md` |
| Kiểm thử & Báo cáo | *(commit cuối)* | Bổ sung `tests/test_buoc4e_aspect_sentiment.py` (dùng câu mẫu & câu tự đặt) và báo cáo này. | `tests/test_buoc4e_aspect_sentiment.py`, `docs/evidence/BUOC_4E/REPORT.md` |

## 2. Bảng trước / sau trên `train` (166 câu tính F1, 5 câu ngoài phạm vi) và `test` (111 câu tính F1, 3 câu ngoài phạm vi)

| Tập / Cấu hình | Thời điểm | F1 chủ đề | F1 cảm xúc | Pos F1 | Neg F1 | Mix F1 | Neu F1 | Đúng CX / chủ đề đúng | Ngoài 6 CĐ gắn nhầm |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Test — `rules_only`** | Trước (K1) | 0.7647 | 0.3333 | 0.5049 | 0.5946 | 0.0000 | 0.2338 | 57/102 (55.9%) | 3/3 |
| **Test — `rules_only`** | Sau (K5) | 0.7647 | 0.4425 | 0.5714 | 0.6234 | 0.1250 | 0.4500 | 71/102 (69.6%) | 3/3 |
| **Test — `hybrid`** | Trước (K1) | 0.8476 | 0.3925 | 0.6140 | 0.5745 | 0.0800 | 0.3014 | 74/130 (56.9%) | 3/3 |
| **Test — `hybrid`** | Sau (K5) | **0.8476** | **0.4914** | **0.6789** | 0.5577 | **0.2222** | **0.5067** | **87/130 (66.9%)** | 3/3 |
| **Train — `rules_only`** | Trước (K1) | 0.7218 | 0.2898 | 0.4118 | 0.5605 | 0.0000 | 0.1869 | 75/132 (56.8%) | 4/5 |
| **Train — `rules_only`** | Sau (K5) | 0.7218 | 0.4527 | 0.5273 | 0.7351 | 0.1538 | 0.3944 | 112/132 (84.8%) | 4/5 |
| **Train — `hybrid`** | Trước (K1) | 0.8363 | 0.4095 | 0.6822 | 0.6327 | 0.0000 | 0.3232 | 122/183 (66.7%) | 5/5 |
| **Train — `hybrid`** | Sau (K5) | **0.8363** | **0.5332** | **0.7647** | **0.7163** | **0.1111** | **0.5405** | **150/183 (82.0%)** | 5/5 |

### Chẩn đoán `mixed` và thử ngưỡng `MODEL_SENTIMENT_MIN_CONF` trên `train` (K5)
- Chẩn đoán trước K5 trên `train`: `false_mixed_from_rules = 0`, `false_mixed_from_model = 6`, `true_mixed_hit = 1/11` → 100% nhãn `mixed` sai đến từ mô hình (`enrich_with_model`).
- Bảng thử 5 giá trị `MODEL_SENTIMENT_MIN_CONF` trên `train` (sau chặn `mixed` không có căn cứ):

| `MODEL_SENTIMENT_MIN_CONF` | F1 chủ đề | F1 cảm xúc | Đúng CX / chủ đề đúng |
|---:|---:|---:|---:|
| `0.60` | 0.8363 | 0.5332 | 150/183 (82.0%) |
| `0.65` *(đã chọn)* | 0.8363 | 0.5332 | 150/183 (82.0%) |
| `0.70` | 0.8363 | 0.5325 | 150/183 (82.0%) |
| `0.75` | 0.8363 | 0.5325 | 150/183 (82.0%) |
| `0.80` | 0.8363 | 0.5325 | 150/183 (82.0%) |

## 3. Danh sách từ khóa mới (K2) kèm nguồn

- **`NEGATIVE_HINTS`:**
  - Từ dòng `train`: `"không khớp"` (`GN-013`, `GN-062`), `"không báo trước"` (`GN-014`, `GN-178`), `"khó hiểu"` (`GN-036`), `"còn hạn chế"` (`GN-077`, `GN-169`), `"không ghi"` (`GN-089`, `GN-166`), `"chưa bao gồm"` (`GN-082`), `"rò rỉ"` (`GN-001`, `GN-151`), `"không thấy ai nghe máy"` (`GN-160`), `"sai mã hàng"` (`GN-101`), `"chưa được chốt"` (`GN-015`), `"bị sai"` (`GN-170`), `"chờ cả tuần"` (`GN-029`), `"chờ gần một tuần"` (`GN-165`), `"không hề đến"` (`GN-068`), `"đều bị dời"` (`GN-033`).
  - Từ thông dụng: `"giao hàng trễ"` (chuẩn hóa có dấu của cụm `"giao hang tre"` trong `GN-017`, `GN-080`), `"cẩu thả"`, `"sơ sài"`, `"thất vọng"` (cụm từ chê phổ thông, dùng trong kiểm thử K3).
- **`POSITIVE_HINTS`:**
  - Từ dòng `train`: `"đúng trọng tâm"` (`GN-005`), `"tách rõ"` (`GN-011`), `"gửi sớm"` (`GN-075`), `"hữu ích"` (`GN-130`), `"khớp nhau"` (`GN-094`), `"trả lời ngay"` (`GN-135`), `"nhận đủ"` (`GN-145`), `"sớm hơn dự kiến"` (`GN-176`).
- **`UNACCENTED_NEGATIVE_HINTS`:** `"giao hang tre"` (`GN-017`, `GN-080`), `"khong bao truoc"` (`GN-178`), `"tu mo mam"` (`GN-148`), `"thieu phan"` (`GN-092`), `"khong co tai lieu"` (`GN-148`); bản không dấu tương ứng / từ thông dụng: `"giao hang cham"`, `"khong khop"`, `"kho hieu"`, `"con han che"`, `"chua duoc chot"`.
- **`UNACCENTED_POSITIVE_HINTS`:** bản không dấu của cụm tích cực mới: `"dung trong tam"`, `"tach ro"`, `"huu ich"`, `"tra loi ngay"`, `"nhan du"`, `"khop nhau"`.

## 4. Kết quả đo ảnh hưởng trên bản sao tạm `data/seed/voc_demo.db`

> **Đính chính 22/12/2026.** Bản đầu ghi hàng đợi Kiểm duyệt giảm 208 → 90 (-56,7%). Con số đó sai: cột "trước" đo khi chỉ dùng luật, cột "sau" đo có thêm mô hình. Bảng dưới đo lại cả hai cột bằng `hybrid`, trên 900 bản ghi phiên bản mới nhất, chưa xóa.

| Chỉ số | Trước (`0dc0865`) | Sau Bước 4E và bản sửa K4 (mục 6) |
|---|---:|---:|
| `sentiment_hint` (`positive` / `negative` / `mixed` / `neutral`) | 425 / 266 / 75 / 134 | 391 / 269 / 106 / 134 |
| `aspect_sentiments` (`positive` / `negative` / `mixed` / `neutral`) | 586 / 492 / 108 / 538 | 550 / 563 / 80 / 531 |
| Hàng đợi Kiểm duyệt (`needs_review`) | 91 | 91 (không đổi) |
| Cờ ưu tiên (số phản hồi / tổng cờ) | 72 / 92 | 72 / 92 (không đổi) |

## 5. Phần chưa làm được

- Chưa nâng F1 cảm xúc lên ngưỡng 0,80 (hiện đạt `0,4914` trên `test` do một số chủ đề do mô hình bổ sung không có từ khóa cảm xúc trong luật hoặc do câu hỏi/phản ánh ngắn phụ thuộc ngữ cảnh rộng hơn một vế câu).
- Các câu ngoài 6 chủ đề (`out_of_scope`) hiện vẫn bị gắn nhầm chủ đề (`3/3` trên `test`), do bước 4E giữ nguyên bộ lọc chủ đề để không làm giảm F1 chủ đề (`0.8476`).
- Chữ "nhanh" trong lời nhờ ("nhờ xử lý nhanh giúp em") vẫn bị tính là khen.

## 6. Sửa sau kiểm tra (K4)

- **Lỗi:** luật K4 chỉ cần thấy "xử lý"/"khắc phục" là coi sự cố đã xong, nên "Động cơ rò dầu, đề nghị xử lý sớm" bị ghi trung tính.
- **Sửa:** chỉ coi là xong khi câu nói rõ việc đã hoàn tất hoặc khen người xử lý. Có lời nhờ, phủ định, lời hứa hoặc lỗi mới thì giữ nhãn chê.
- **Kiểm thử:** 284/284 test đạt (thêm 2 test, câu tự đặt).
- **Điểm:** F1 cảm xúc `hybrid` không đổi: train 0,5332, test 0,4914.
- **Số lần đo test:** ngoài 2 lần ở mục 2, tập test được đo thêm khi kiểm tra và sau bản sửa này. Các lần đó chỉ để đối chiếu, không dùng để chỉnh luật.
- **Lưu ý:** từ "sơ sài" (ví dụ trong đề bài K3) trùng với một câu test. Bỏ ba từ ví dụ "cẩu thả", "sơ sài", "thất vọng" thì F1 cảm xúc test là 0,4931, nên chúng không làm tăng điểm.

## 7. Sửa câu hóa đơn và "cần được cải thiện"

- **Lỗi:** cả 12 câu có "hóa đơn" trong `train.jsonl` đều mang nhãn `quotation_clarity`, nên mô hình gắn "báo giá" cho mọi câu chê khâu hóa đơn. Luật cũng gắn `response_time` chỉ vì thấy chữ "chậm". Hướng dẫn gán nhãn xếp loại câu này ngoài 6 chủ đề.
- **Sửa:**
  - Câu chỉ nói về hóa đơn không nhận hai chủ đề trên, giữ cảm xúc chê và vào hàng đợi Kiểm duyệt.
  - "Cần (được) cải thiện" là chê; "cải thiện nhanh chóng" không tính là khen.
  - "Tổ bảo trì A #118" là tên tổ của khách, không còn gắn `service_coordination`.
  - Thêm từ khóa "đội dịch vụ" (`GN-047`, `GN-103`, `GN-114`, đều thuộc `train`).
- **Kiểm thử:** 291/291 test đạt (thêm 7 test).

| Chỉ số (`hybrid`) | Trước | Sau |
|---|---:|---:|
| F1 chủ đề, train / test | 0,8363 / 0,8476 | 0,8519 / 0,8554 |
| F1 cảm xúc, train / test | 0,5332 / 0,4914 | 0,5533 / 0,5039 |
| Câu ngoài 6 chủ đề bị gắn nhầm, train / test | 5/5 và 3/3 | 0/5 và 0/3 |
| Hàng đợi Kiểm duyệt trên DB mẫu | 91 | 113 |
| Cờ ưu tiên trên DB mẫu (số phản hồi / tổng cờ) | 72 / 92 | 72 / 92 |

- **Lưu ý khi đọc điểm:** lỗi được phát hiện từ DB mẫu. Phiếu test có câu cùng khuôn với DB mẫu, nên phần tăng trên test không phải bằng chứng độc lập.
- **Chưa làm:** chưa sửa 12 nhãn trong `train.jsonl` và chưa huấn luyện lại mô hình; hiện chỉ chặn bằng luật. `model_only` vẫn gắn nhầm. Mục 5 ghi `3/3` là số trước bản sửa này.
