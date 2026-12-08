# Các vấn đề đã biết & Hạng mục chưa đạt RFP (Known Issues)

Tài liệu này ghi nhận trung thực các hạng mục chưa đạt, hạn chế còn lại và phát hiện trong quá trình kiểm chứng hợp nhất.

## 1. Hạng mục RFP chưa đạt / chưa đủ điều kiện nghiệm thu

1. **`AT 01` (Theme Macro F1 >= 0.85, mỗi chủ đề >= 0.75) & `AT 02` (Aspect Sentiment Macro F1 >= 0.80) — CHƯA ĐẠT**:
   - Dữ liệu kèm theo trong kho mã là **dữ liệu tổng hợp (Synthetic)**, không hợp lệ để nghiệm thu độc lập.
   - Kết quả đo trên tập mẫu nhỏ của A chỉ đạt khoảng `~0.61` (Theme) và `~0.35` (Aspect Sentiment), thấp hơn ngưỡng RFP.
   - Yêu cầu để nghiệm thu: tối thiểu **>= 600 bản ghi thật** do Song Nhật sở hữu và được **2 reviewer độc lập** gán nhãn holdout.
2. **`AT 08` (Hữu ích thực tế: >= 50 tác vụ trên 6 nhân viên, giảm >= 25% thời gian) & `NFR 06` (Độ sẵn sàng 99.5% trong 20 ngày làm việc) — CHƯA ĐO**:
   - Chỉ có thể đo trong giai đoạn vận hành pilot thực tế (20 ngày làm việc), không thể mô phỏng hoàn toàn trên môi trường local.
3. **`SEC 05`, `SEC 08`, `VN 06`, `VN 07` — CHỜ PHÊ DUYỆT CHỦ SỞ HỮU / PHÁP CHẾ**:
   - Tài liệu `docs/data-routes-and-subprocessors.md` đã được tạo, nhưng việc ký duyệt pháp lý Việt Nam, phân công trách nhiệm vận hành và đánh giá hiệu quả chi phí thuộc trách nhiệm của Song Nhật trước khi nạp dữ liệu khách hàng thật.

## 2. Ghi nhận kỹ thuật & Khắc phục đã xác nhận

1. **Lỗi flaky (`AssertionError: 0 != 1`) — ĐÃ KHẮC PHỤC**:
   - Đã tái hiện lỗi tại lần chạy thứ 2 của stress test 20 lần (`docs/evidence/flaky-stress-20.log`): `test_vn02_all_40_local_scenarios` fail tại `r2["manifest"]["duplicate_retries"]` (`0 != 1`).
   - Nguyên nhân gốc đã chứng minh: `ingest_single_feedback` trong `src/voc/store.py` (dòng 1086) tự gán `event_time = _utc_now()` (độ phân giải 1 giây) khi thiếu `event_time`, làm `compute_content_hash` khác nhau nếu `r1` và `r2` rơi qua ranh giới giây (đồng thời vi phạm `DAT 07`).
   - Đã sửa tận gốc trong `src/voc/store.py` (giữ `event_time` rỗng khi thiếu) + bổ sung tie-breaker `, rowid DESC` và `thread.join(timeout=2)`. Sau sửa, chạy lại **20/20 lần liên tiếp PASS (`54/54` tests mỗi lần)** (`docs/evidence/flaky-fix.md`).
2. **Nút "Tạo báo cáo mới" & banner cho vai trò `analyst` — ĐÃ XÁC NHẬN KHẮC PHỤC**:
   - Đã build lại `frontend/` (`0` lỗi) và kiểm chứng E2E trên trình duyệt thật (`docs/evidence/e2e_analyst.png`): nút `"Tạo báo cáo mới"` bị khóa (`disabled=true`, mờ, không bấm được), banner `"Vai trò Analyst chỉ được xem, xuất báo cáo và đề xuất hành động; không thể tạo mới hoặc phê duyệt báo cáo (SEC 01)."` hiển thị rõ, các nút `Phê duyệt`/`Từ chối` bị khóa, và `POST /api/reports/generate` trả đúng `HTTP 403`.
3. **Tệp runtime cục bộ**:
   - Khi chạy server web cục bộ (`python -m voc.web.app`), SQLite tạo tệp `data/voc.db` (hoặc theo cấu hình mặc định); tệp `*.db` đã nằm trong `.gitignore` để không lọt lên GitHub.
4. **13 lỗi UI/UX & đồng bộ API (`docs/evidence/ui-fix/`) — ĐÃ KHẮC PHỤC**:
   - **Đăng nhập nhanh (Demo)**: Thêm `POST /api/auth/demo-login` (`src/voc/auth.py`, `src/voc/store.py`, `src/voc/web/app.py`, `frontend/src/lib/api.ts`, `LoginPage.tsx`), chỉ bật khi `VOC_ENV != production` và `VOC_DEMO_ACCOUNTS_ENABLED=true`, trả `404` ngoài điều kiện đó; kiểm chứng đủ 3 vai trò `administrator`, `reviewer`, `analyst`.
   - **Bộ chủ đề & Kiểm duyệt**: Đồng bộ `THEME_LABELS` theo `configs/taxonomy_v0.1.csv` (`response_time`..`reported_product_concern`), sửa payload `/api/review/decision` trong `ReviewView.tsx` (gửi `item_id` + giữ chủ đề AI khi phê duyệt, ghi nhận sửa đổi vào nhật ký kiểm toán).
   - **Màn Nhập liệu, Tổng quan, Báo cáo & Copilot**: Đồng bộ `build_intake_payload`, `build_overview_payload`, `build_reports_payload`, `build_governance_payload` (`src/voc/web/adapters.py`) và `answer_copilot_safe` (`src/voc/ai/guarded_adapter.py`): hiển thị đúng `900 / 897 / 3` và 3 bản ghi cách ly, khớp `897` mục chờ duyệt giữa Tổng quan và thanh bên, hiển thị biểu đồ xu hướng theo tháng (`2026-11`) với `Chưa rõ ngày: 44`, hiển thị hướng dẫn rõ khi chưa có báo cáo, hiển thị `EX-01` → `EX-06`, tên chủ đề tiếng Việt và trạng thái rỗng/nhật ký ở Quản trị & kiểm toán.
   - **Chỉnh sửa giao diện & điều hướng**: Sửa mô tả công nghệ thực tế (`Python stdlib + SQLite + Guarded AI`, `0` tham chiếu Rust/Axum/PostgreSQL còn sót), bỏ số liệu cứng trên Landing, thêm lắng nghe `hashchange` cho nút Back/Forward (`App.tsx`), hiển thị `"Chưa rõ"` thay `"unknown"`, chống chớp sáng khi tải dark mode (`frontend/index.html`) và thêm nền mờ đọc chữ cho màn hình di động `375px` (`LandingPage.tsx`).
   - **Lưu ý còn lại**: Chế độ demo quick-login chỉ phục vụ môi trường phát triển/demo (`VOC_ENV=development`); khi triển khai thực tế (`VOC_ENV=production`) bắt buộc dùng `/api/auth/login` có mật khẩu.
