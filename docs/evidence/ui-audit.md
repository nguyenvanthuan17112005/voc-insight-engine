# Kiểm tra UI/UX tự động – 11/12/2026

Công cụ (miễn phí, mã nguồn mở, chạy hoàn toàn trên máy, không gửi dữ liệu ra ngoài):

- **Playwright**: mở ứng dụng bằng Chrome có sẵn trên máy, đăng nhập vai trò Kiểm duyệt viên, mở lần lượt từng màn hình, chụp toàn trang.
- **axe-core** (qua `@axe-core/playwright`): kiểm tra khả năng truy cập theo WCAG 2.0/2.1 mức A và AA (độ tương phản màu, nhãn ô nhập, vai trò ARIA, thao tác bàn phím).
- Đo thêm: trang có bị tràn ngang không (lỗi thường gặp trên điện thoại) và lỗi trong console trình duyệt.

Phạm vi: 7 màn hình (Tổng quan, Phản hồi khách hàng, Chủ đề và cảm xúc, Kiểm duyệt AI, Phản ánh cần ưu tiên, Nhập liệu, Báo cáo) × 3 chế độ (máy tính sáng 1440×900, máy tính tối, điện thoại 390×844) = 21 lượt. Dữ liệu: bộ demo RFP mục 13 (18 phản hồi tự dựng, không phải dữ liệu khách hàng thật).

Chạy lại:

```powershell
python scripts/demo_rfp_required.py --serve
```

```powershell
cd frontend; npm run audit:ui
```

Ảnh chụp và `results.json` nằm trong `docs/evidence/ui-audit/`.

## Kết quả

| | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Lỗi khả năng truy cập (axe, số phần tử) | 56 trên 20/21 lượt | **0** trên 21/21 lượt |
| Trang tràn ngang trên điện thoại | 0 | 0 |
| Lỗi console | 0 | 0 |

## Lỗi tìm thấy và cách sửa

| Lỗi (mức axe) | Ở đâu | Cách sửa |
|---|---|---|
| Nút xanh lá chữ trắng tương phản 3,65:1, cần ≥ 4,5:1 (serious) | Nút chính ở mọi màn hình: Tra cứu, Áp dụng, Tìm kiếm, Phân tích thử… | Nền nút đổi `emerald-600` → `emerald-700`, khi rê chuột `emerald-800` |
| Chữ đỏ cỡ nhỏ 4,37–4,41:1 (serious) | "x tiêu cực" ở Tổng quan và Phản ánh ưu tiên | Chế độ sáng dùng `rose-700` (CSS trong `.ws-readable`) |
| Chữ xám mờ trên nền tối 2,31–3,61:1 (serious) | Màn hình Báo cáo, chế độ tối | Quy tắc làm đậm chữ xám (thêm trước đây) chỉ áp dụng chế độ sáng; chữ xám không có màu tối riêng được làm sáng lên ở chế độ tối |
| `aria-label` trên `div`/`svg` không có vai trò (serious) | Các biểu đồ ở Tổng quan | Thêm `role="img"` cho biểu đồ |
| Ô nhập và ô chọn không có nhãn (critical) | Ô "Thử phân tích một câu phản hồi" | Thêm `aria-label` "Câu phản hồi cần phân tích", "Bộ phân tích" |
| Vùng cuộn ngang không dùng được bằng bàn phím (serious) | Bảng ở Phản hồi khách hàng, Nhập liệu… | Bảng cuộn ngang nhận `tabIndex={0}`, `role="region"` và nhãn |

## Giới hạn

- axe chỉ tìm được lỗi kiểm tra tự động được (khoảng một phần ba các tiêu chí WCAG). Chưa thử bằng trình đọc màn hình thật và chưa thử toàn bộ thao tác chỉ bằng bàn phím.
- Chạy với vai trò Kiểm duyệt viên; màn hình Quản trị và Trợ lý AI chưa nằm trong lượt này.
- Đã sửa sau lượt đầu: thông báo "Đã đăng nhập với vai trò…" từng che nút "Áp dụng" vài giây sau khi đăng nhập. Thông báo giờ hiện ở góc dưới bên phải (giữa đáy màn hình trên điện thoại), và khung chứa là vùng `aria-live` để trình đọc màn hình đọc được. Ảnh trong `ui-audit/` là lượt chạy sau khi sửa.
