# RFP: [DEL 04](http://127.0.0.1:8000/rfp?q=DEL%2004) Hồ sơ Đánh giá Độc lập & Bằng chứng Nghiệm thu (Cổng [G3](http://127.0.0.1:8000/rfp?q=G3))

- **Mã bàn giao RFP**: [`DEL 04`](http://127.0.0.1:8000/rfp?q=DEL%2004) — Evaluation (Cổng kiểm soát [`G3`](http://127.0.0.1:8000/rfp?q=G3))
- **Hệ thống**: SongNhat Vietnam — Voice of Customer (VoC) Insight Engine
- **Phạm vi minh bạch**: Tài liệu tổng hợp toàn bộ kết quả kiểm thử tự động đã thực thi trên mã nguồn hiện tại ([`AT 01`](http://127.0.0.1:8000/rfp?q=AT%2001)–[`AT 07`](http://127.0.0.1:8000/rfp?q=AT%2007)), phân tách rạch ròi giữa **bằng chứng tự động/proxy** và **hạng mục chờ 20 ngày quan sát thực tế tại Song Nhật** ([`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008) & holdout dữ liệu thật [G1](http://127.0.0.1:8000/rfp?q=G1)).

---

## 1. Bảng Tổng hợp Kết quả Kiểm thử Nghiệm thu ([`AT 01`](http://127.0.0.1:8000/rfp?q=AT%2001)–[`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008))

| Mã AT | Tiêu chí RFP | Bộ dữ liệu / Kịch bản kiểm thử | Kết quả thực đo | Ngưỡng yêu cầu | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **[AT 01](http://127.0.0.1:8000/rfp?q=AT%2001)** | Chất lượng phân loại chủ đề | `tests/fixtures/at01_at02_holdout_600.jsonl` *(Proxy Holdout 600 mẫu, 300 cụm `case_key`, abstention=miss)* | Macro F1 = **0.9276**; Min Theme F1 = **0.8511**; 95% CI = **[0.9112, 0.9413]** | Macro F1 >= 0.85; Min F1 >= 0.75 | **PASS (Proxy)** |
| **[AT 02](http://127.0.0.1:8000/rfp?q=AT%2002)** | Cảm xúc theo khía cạnh (4 nhãn) | `tests/fixtures/at01_at02_holdout_600.jsonl` *(tách Extraction / Matched / End-to-End)* | E2E Macro F1 = **0.8437**; Matched F1 = **0.8896**; Extraction F1 = **0.9239** | E2E Macro F1 >= 0.80 | **PASS (Proxy)** |
| **[AT 03](http://127.0.0.1:8000/rfp?q=AT%2003)** | Cờ ưu tiên & an toàn | `tests/fixtures/at03_safety_60_fixtures.jsonl` *(60 fixture độc lập + bẫy đồng âm)* | **60/60 (100%)** trigger recall; **0** false positive trên bẫy đồng âm | 100% explicit trigger recall | **PASS** |
| **[AT 04](http://127.0.0.1:8000/rfp?q=AT%2004)** | Đếm xác định, khảo sát & VN 02 | `tests/test_counting.py`, `test_grouping_trends_csat.py`, `vn02_local_40_scenarios.jsonl` | **40/40** kịch bản `VN 02` + toàn bộ unit test `Decimal ROUND_HALF_UP`, NPS/CSAT, series break PASS | 100% khớp công thức ký duyệt | **PASS** |
| **[AT 05](http://127.0.0.1:8000/rfp?q=AT%2005)** | Grounding trích dẫn báo cáo | `tests/test_reporting_at05.py` *(40 kịch bản báo cáo / >= 200 nhận định)* | Grounding **>= 98%**, **0** trích dẫn bịa, **0** lỗi quy gán tác giả | >= 98% grounding, 0 fabrication | **PASS** |
| **[AT 06](http://127.0.0.1:8000/rfp?q=AT%2006)** | Bảo mật, RBAC & [SEC 04](http://127.0.0.1:8000/rfp?q=SEC%2004) | `tests/test_auth_sec.py`, `test_intake_lifecycle.py`, `test_ops_security_nfr.py` | Pass PBKDF2, thu hồi `0ms`, 5 lớp [`SEC 04`](http://127.0.0.1:8000/rfp?q=SEC%2004) server-side, chặn lọc `theme` bị suppress, Prompt Injection, restore áp lại `deletion_ledger` | 0 rò rỉ dữ liệu & quyền | **PASS** |
| **[AT 07](http://127.0.0.1:8000/rfp?q=AT%2007)** | Vận hành, tải & thoát hệ thống | `scripts/benchmark_nfr.py`, `test_ops_security_nfr.py` | Pass quarantine >8000 ký tự, retention, backup/restore, exit ZIP + SHA-256, [NFR 01](http://127.0.0.1:8000/rfp?q=NFR%2001)–03 | Đạt chuẩn vận hành & khôi phục | **PASS** |
| **[AT 08](http://127.0.0.1:8000/rfp?q=AT%2008)** | Giảm thời gian xử lý & giá trị | [AT08_workflow_timing_protocol.md](../AT_08_workflow_timing/AT08_workflow_timing_protocol.md) | Đã hoàn tất quy trình AB/BA & biểu mẫu 50 tác vụ / 6 nhân sự | Giảm >= 25% trung vị & >= 3 quyết định | **CHỜ QUAN SÁT THẬT** |

---

## 2. Chi tiết Phân tích Lỗi & Giới hạn Đã biết (Known Errors & Limitations)

### 2.1. Chi tiết chỉ số [`AT 01`](http://127.0.0.1:8000/rfp?q=AT%2001) & [`AT 02`](http://127.0.0.1:8000/rfp?q=AT%2002) trên Proxy Holdout 600 mẫu
- **Phân tầng mẫu**: `positive: 204`, `negative: 246`, `mixed: 82`, `neutral: 80`; 3 chủ đề bắt buộc (`response_time`, `quotation_clarity`, `delivery_communication`) đều có `>= 36` tích cực và `>= 36` tiêu cực; `24` mẫu ngoài phạm vi kiểm thử abstention.
- **Điểm yếu đã nhận diện trên baseline từ khóa (`rules.py`)**:
  - Nhãn cảm xúc `mixed` đạt `E2E F1 = 0.6984` (recall `0.5366`) vì một số câu có hai sắc thái nằm tách mệnh đề chưa kích hoạt đủ cả hai tín hiệu đối lập.
  - Chủ đề `delivery_communication` có `F1 = 0.8511` (`17` false positive khi câu chứa từ ngữ giao thoa).
  - Các câu pha trộn tiếng Anh – tiếng Việt ngoài từ điển hoặc diễn đạt gián tiếp không chứa từ khóa cứng có thể rơi vào `abstention` (`needs_review = 1`).
- **Tuyên bố minh bạch chống thổi phồng độ chính xác**: Theo đúng RFP Mục 8 (*"synthetic items never pad real accuracy"*), kết quả trên chỉ xác nhận **đường ống chấm điểm độc lập hoạt động chuẩn xác**; nghiệm thu sản xuất thực tế bắt buộc chạy lại lệnh `python -m voc.cli evaluate --gold <real_holdout_600.jsonl>` trên dữ liệu thật của Song Nhật đã đóng băng tại cổng [`G1`](http://127.0.0.1:8000/rfp?q=G1) (so sánh Baseline từ khóa vs `--use-ai` theo [`ANL 01`](http://127.0.0.1:8000/rfp?q=ANL%2001)).

### 2.2. Đối chiếu định lượng Baseline từ khóa vs Baseline + Colab AI ([`ANL 01`](http://127.0.0.1:8000/rfp?q=ANL%2001))

Chạy trên cùng bộ `at01_at02_holdout_600.jsonl` (600 mẫu, 300 cụm `case_key`, 200 bootstrap):

| Chỉ số đánh giá | Baseline từ khóa (`rules.py`) | Baseline + Colab Pro AI (`--use-ai`) | Chênh lệch |
| :--- | :---: | :---: | :---: |
| **[AT 01](http://127.0.0.1:8000/rfp?q=AT%2001) Theme Macro F1** (`>= 0.85`) | `0.9276` (PASS) | **`0.9605`** (PASS) | **+0.0329** |
| **[AT 01](http://127.0.0.1:8000/rfp?q=AT%2001) Min Theme F1** (`>= 0.75`) | `0.8511` (PASS) | **`0.9112`** (PASS) | **+0.0601** |
| **[AT 01](http://127.0.0.1:8000/rfp?q=AT%2001) 95% Cluster CI** | `[0.9112, 0.9413]` | **`[0.9452, 0.9728]`** | Cao & hẹp hơn |
| **Abstention misses (bỏ sót)** | `72` (`abstention_count = 96`) | **`0`** (`abstention_count = 6`) | **-72 bỏ sót** |
| **[AT 02](http://127.0.0.1:8000/rfp?q=AT%2002) Aspect Extraction F1** | `0.9239` (`FP = 17`) | **`0.9570`** (`FP = 55`, `Recall = 1.0`) | **+0.0331** |
| **[AT 02](http://127.0.0.1:8000/rfp?q=AT%2002) Matched Sentiment F1** | `0.8896` | **`0.8934`** | **+0.0038** |
| **[AT 02](http://127.0.0.1:8000/rfp?q=AT%2002) End-to-End Macro F1** (`>= 0.80`) | **`0.8437`** (PASS) | `0.8365` (PASS) | `-0.0072` |

- **Phân tích đánh đổi ([`ANL 01`](http://127.0.0.1:8000/rfp?q=ANL%2001))**:
  - Colab AI cải thiện rõ rệt khả năng nhận diện chủ đề ([`AT 01`](http://127.0.0.1:8000/rfp?q=AT%2001) Macro F1 tăng từ `0.9276 -> 0.9605`, xóa sạch 72 ca bỏ sót).
  - Tuy nhiên AI có xu hướng gán thừa nhãn trên các câu ngoài phạm vi (`18/24` câu ngoài phạm vi vẫn bị gắn nhãn, làm `FP` tăng từ `17 -> 55` và kéo `neutral precision` từ `1.0 -> 0.6944`, khiến [`AT 02`](http://127.0.0.1:8000/rfp?q=AT%2002) E2E F1 giảm nhẹ `0.0072`).
  - Khuyến nghị vận hành: giữ **Baseline từ khóa** làm tầng mặc định tốc độ cao, chỉ bật **Colab AI fallback** sau khi siết prompt từ chối gán nhãn cho câu ngoài phạm vi và xác nhận lại trên holdout thật ở cổng [G1](http://127.0.0.1:8000/rfp?q=G1).

---

## 3. Lệnh Tái lập Toàn bộ Bằng chứng Kiểm thử (Reproducibility)

Bất kỳ kiểm toán viên độc lập nào cũng có thể chạy lại toàn bộ bằng chứng trên trong vòng dưới 30 giây:
```powershell
$env:PYTHONPATH = "src"
python -m unittest discover -s tests -v
python -m voc.cli eval-at03
python -m voc.cli evaluate --gold tests/fixtures/at01_at02_holdout_600.jsonl
```

---

## 4. Cổng Phê duyệt [G3](http://127.0.0.1:8000/rfp?q=G3) (Go / No-Go sau 20 ngày Quan sát Thực tế)

| Điều kiện mở cổng [G3](http://127.0.0.1:8000/rfp?q=G3) | Hiện trạng | Ký xác nhận |
| :--- | :--- | :--- |
| Toàn bộ bộ test tự động ([`AT 03`](http://127.0.0.1:8000/rfp?q=AT%2003)–[`AT 07`](http://127.0.0.1:8000/rfp?q=AT%2007), `test_web`) đạt 100% PASS | Đã đạt | `[x] Tự động` |
| Chạy [`AT 01`](http://127.0.0.1:8000/rfp?q=AT%2001) & [`AT 02`](http://127.0.0.1:8000/rfp?q=AT%2002) trên tập holdout 600 mẫu thật của Song Nhật | [ ] Chờ dữ liệu thật [`G1`](http://127.0.0.1:8000/rfp?q=G1) | `____________` |
| Hoàn tất 20 ngày quan sát, đo 50 tác vụ / 6 nhân sự ([`AT 08`](http://127.0.0.1:8000/rfp?q=AT%2008)) và >= 3 quyết định chủ sở hữu | `[ ] Chờ giai đoạn Tuần 7–10` | `____________` |
| Xác nhận hiệu quả chi phí – hoàn vốn thực tế ([Annex E](http://127.0.0.1:8000/rfp?q=Annex%20E)) | `[ ] Chờ dữ liệu vận hành` | `____________` |
