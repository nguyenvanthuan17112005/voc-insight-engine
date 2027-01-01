# Hướng dẫn vận hành

Dành cho người giữ máy chủ. Tình trạng: bản nháp 01/01/2027, chờ một thành viên khác trong nhóm duyệt.

Cài đặt lần đầu và bảng lỗi thường gặp nằm ở [README, mục 9](../README.md#9-cài-đặt-và-chạy).

Mọi lệnh dưới đây chạy bằng PowerShell, ở thư mục gốc của dự án. Mở cửa sổ mới thì chạy dòng này trước:

```powershell
$env:PYTHONPATH = "src"
```

## 1. Bật và tắt

| Việc | Cách làm |
|---|---|
| Bật | `python scripts/start_web.py`, rồi mở <http://127.0.0.1:8000> |
| Bật ở cổng khác | `python scripts/start_web.py --port 8080` |
| Tắt | Bấm `Ctrl + C` ở cửa sổ đang chạy |

Lỗi của máy chủ hiện ngay ở cửa sổ đó.

## 2. Dữ liệu nằm ở đâu

| Nội dung | Vị trí |
|---|---|
| Dữ liệu đang dùng | `data/runtime/voc_workspace.db` |
| Bản sao lưu tự tạo trước khi xóa toàn bộ dữ liệu | `data/runtime/backups/` |
| Dữ liệu mẫu, không sửa | `data/seed/voc_demo.db` |
| Mô hình đã huấn luyện | `models/` |
| Chủ đề và từ khóa | `configs/` |

`data/runtime/` và `models/` không nằm trong Git. Mất máy là mất, nên phải sao lưu riêng. Lệnh ở mục 3 chỉ sao lưu dữ liệu, không kèm `models/` và `configs/`.

## 3. Sao lưu

Chạy được cả khi hệ thống đang mở:

```powershell
python -m voc.cli backup --out "D:\sao-luu-voc"
```

Lệnh tạo ba tệp có cùng mốc thời gian:

- `voc_backup_....db`: toàn bộ dữ liệu.
- `deletion_ledger_....json`: sổ ghi các phản hồi đã bị xóa.
- `backup_manifest_....json`: mã kiểm tra và số bản ghi.

Giữ đủ cả ba tệp. Bản sao lưu chứa nguyên văn phản hồi và thông tin liên hệ chưa che, nên chỉ để ở nơi Quản trị viên mở được.

Hệ thống chưa tự sao lưu theo lịch. Nên chạy lệnh trên cuối mỗi ngày có nhập dữ liệu.

## 4. Khôi phục

1. Tắt máy chủ.
2. Đổi tên `data/runtime/voc_workspace.db` để giữ bản cũ. Nếu có tệp `voc_workspace.db-wal` và `voc_workspace.db-shm` thì đổi tên theo.
3. Chạy lệnh dưới, thay tên tệp cho đúng. Dùng sổ xóa **mới nhất** đang có, không nhất thiết cùng ngày với bản sao lưu:

```powershell
python -m voc.cli restore --backup "D:\sao-luu-voc\voc_backup_....db" --target "data\runtime\voc_workspace.db" --ledger "D:\sao-luu-voc\deletion_ledger_....json"
```

4. Bật lại máy chủ, đăng nhập và so tổng số phản hồi với số `active_items_count` trong tệp manifest.

Lệnh này ghi đè tệp ở `--target`. Nếu bỏ `--ledger`, phản hồi đã xóa theo yêu cầu của khách có thể xuất hiện lại.

## 5. Tạo tài khoản và đặt lại mật khẩu

```powershell
python -m voc.cli create-user --username ten_dang_nhap --role reviewer --display-name "Tên hiển thị"
```

Vai trò là `analyst`, `reviewer` hoặc `admin`. Lệnh sẽ hỏi mật khẩu, tối thiểu 10 ký tự. Để đặt lại mật khẩu, thêm `--reset-password`.

Khi nhân viên nghỉ việc, Quản trị viên khóa tài khoản ở màn **Quản trị và kiểm toán**.

## 6. Dọn dữ liệu quá hạn

Mặc định: tệp nhập gốc giữ 90 ngày, phản hồi giữ 365 ngày. Luôn xem trước:

```powershell
python -m voc.cli retention --dry-run
```

Kết quả cho biết sẽ xóa bao nhiêu bản ghi. Nếu đúng, sao lưu rồi chạy lại lệnh không có `--dry-run`. Phần đã dọn không lấy lại được, trừ khi khôi phục từ bản sao lưu. Báo cáo dựa trên dữ liệu bị dọn sẽ chuyển sang trạng thái đã thay thế.

## 7. Xuất toàn bộ để chuyển hệ thống

```powershell
python -m voc.cli export-exit --out "D:\xuat-voc"
```

Lệnh xuất phản hồi, nhãn, chủ đề, báo cáo và hành động thành một tệp nén.

**Lưu ý:** tệp `items.csv` trong gói còn giữ nguyên ô bắt đầu bằng dấu `=`. Không mở trực tiếp bằng Excel cho tới khi lỗi này được sửa (SCRUM-101).

## 8. Trước khi dùng thật

- Đặt `VOC_ENV=production` và `VOC_SECRET_KEY`. Chế độ này tắt tài khoản demo và chặn nút xóa toàn bộ dữ liệu.
- Đặt mật khẩu riêng cho từng vai trò. Các biến cần đặt nằm ở [README](../README.md#biến-môi-trường).
- Chạy thử sao lưu và khôi phục một lần trên chính máy đó.

## Đã kiểm tra

Ngày 01/01/2027, các lệnh ở mục 3 đến mục 7 đã chạy trên bản sao của dữ liệu mẫu. Riêng lệnh dọn dữ liệu chỉ chạy ở chế độ xem trước. Bước đổi tên tệp và bật lại máy chủ ở mục 4, cùng chế độ production ở mục 8, chưa được thử trong lần này.
