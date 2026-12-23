# Song Nhật — Phân tích phản hồi khách hàng

**VoC Insight Engine** là công cụ nội bộ giúp Song Nhật đọc phản hồi khách hàng từ khảo sát, email và phiếu dịch vụ. Hệ thống tách từng ý trong một phản hồi theo chủ đề và cảm xúc, gắn cờ các phản ánh cần ưu tiên, đưa kết quả cho nhân viên kiểm duyệt và luôn cho phép đối chiếu với câu gốc.

Toàn bộ hệ thống chạy trên máy nội bộ: backend Python, cơ sở dữ liệu SQLite, giao diện React. Không cần Internet và không gửi dữ liệu khách hàng ra ngoài.

![Trang hướng dẫn nội bộ](docs/assets/readme/01-trang-chu.png)

---

## Mục lục

1. [Bài toán](#1-bài-toán)
2. [Hệ thống làm được gì](#2-hệ-thống-làm-được-gì)
3. [Giao diện](#3-giao-diện)
4. [Ba vai trò và quyền hạn](#4-ba-vai-trò-và-quyền-hạn)
5. [Kiến trúc](#5-kiến-trúc)
6. [Vòng đời một phản hồi](#6-vòng-đời-một-phản-hồi)
7. [Lớp phân tích AI](#7-lớp-phân-tích-ai)
8. [Bảo vệ dữ liệu](#8-bảo-vệ-dữ-liệu)
9. [Cài đặt và chạy](#9-cài-đặt-và-chạy)
10. [Kiểm thử](#10-kiểm-thử)
11. [Cấu trúc thư mục](#11-cấu-trúc-thư-mục)
12. [Hạn chế hiện tại](#12-hạn-chế-hiện-tại)

---

## 1. Bài toán

Phản hồi của khách hàng thường trộn nhiều ý trong cùng một câu, ví dụ:

> "Báo giá **rõ ràng**, nhưng tôi phải **chờ quá lâu**."

Nếu chỉ chấm một cảm xúc cho cả câu, lời khen về báo giá và lời phàn nàn về thời gian chờ sẽ triệt tiêu nhau. Hệ thống tách câu này thành hai khía cạnh:

| Cụm từ trong câu gốc | Chủ đề | Cảm xúc |
|---|---|---|
| "rõ ràng" | Độ rõ ràng báo giá | Tích cực |
| "chờ quá lâu" | Thời gian phản hồi | Tiêu cực |

Mỗi nhãn đều kèm đoạn bằng chứng trong câu gốc, nên nhân viên kiểm duyệt có thể kiểm tra lại thay vì tin máy một cách mù quáng.

## 2. Hệ thống làm được gì

- **Nạp dữ liệu** từ tệp CSV theo ba loại nguồn: khảo sát, phiếu dịch vụ, thư trao đổi. Dòng lỗi được cách ly để xử lý riêng.
- **Che thông tin cá nhân** (số điện thoại, email, tên liên hệ) trước khi phân tích, và hiển thị theo quyền của từng vai trò.
- **Phân tích theo khía cạnh**: gán chủ đề trong danh mục cố định và cảm xúc cho từng ý, kèm đoạn bằng chứng.
- **Gắn cờ ưu tiên** cho các phản ánh có dấu hiệu rủi ro an toàn như chập điện, quá nhiệt hay cháy nổ.
- **Hàng đợi kiểm duyệt**: mục ưu tiên đứng đầu. Nhân viên phê duyệt, sửa nhãn (bắt buộc ghi lý do) hoặc từ chối.
- **Tổng quan và chủ đề**: số phản hồi, số vụ việc, phân bố cảm xúc theo khía cạnh, bộ lọc theo kỳ, chi nhánh, kênh.
- **Báo cáo và sổ hành động**: tạo và xuất báo cáo (CSV, Markdown, PDF), ghi nhận hành động khắc phục kèm người phụ trách và hạn xử lý.
- **Trợ lý phân tích AI**: trả lời câu hỏi tiếng Việt trên dữ liệu trong hệ thống, kèm trích dẫn để mở lại câu gốc.
- **Trang hướng dẫn nội bộ**: giải thích hệ thống cho nhân viên mới. Mỗi vai trò có hướng dẫn từng bước trên ảnh màn hình thật.

## 3. Giao diện

| Trang hướng dẫn — giao diện tối | Hướng dẫn từng bước cho mỗi vai trò |
|---|---|
| ![Trang hướng dẫn, giao diện tối](docs/assets/readme/02-trang-chu-toi.png) | ![Hộp thoại Xem cách làm của Kiểm duyệt viên](docs/assets/readme/03-huong-dan-vai-tro.png) |

| Đăng nhập | Tổng quan |
|---|---|
| ![Trang đăng nhập](docs/assets/readme/04-dang-nhap.png) | ![Màn Tổng quan](docs/assets/readme/05-tong-quan.png) |

| Kiểm duyệt kết quả AI | Chủ đề và cảm xúc |
|---|---|
| ![Màn Kiểm duyệt AI](docs/assets/readme/06-kiem-duyet.png) | ![Màn Chủ đề và cảm xúc](docs/assets/readme/07-chu-de.png) |

| Khám phá phản hồi |
|---|
| ![Màn Khám phá phản hồi](docs/assets/readme/08-kham-pha.png) |

> Mọi ảnh được chụp trên **dữ liệu mẫu** (`data/seed/voc_demo.db`), không chứa dữ liệu khách hàng thật.

Giao diện có chế độ sáng và tối, dùng font Inter cài cục bộ, hiển thị tốt từ màn hình 320 px đến 1440 px và tôn trọng thiết lập giảm chuyển động của hệ điều hành.

## 4. Ba vai trò và quyền hạn

| | Quản trị viên | Kiểm duyệt viên | Phân tích viên |
|---|:---:|:---:|:---:|
| Xem tổng quan, phản hồi, chủ đề, ưu tiên | ✅ | ✅ | ✅ |
| Xem nội dung phản hồi chưa che | ✅ | ✅ | — (chỉ bản đã che) |
| Nạp tệp phản hồi (màn Nhập liệu) | ✅ | ✅ | — |
| Sửa nhãn chủ đề và cảm xúc | ✅ | ✅ | — |
| Tạo và duyệt báo cáo | ✅ | ✅ | — |
| Đề xuất hành động khắc phục | ✅ | ✅ | ✅ |
| Dùng Trợ lý phân tích AI | ✅ | ✅ | ✅ |
| Nạp dữ liệu mẫu, đổi cấu hình AI | ✅ | — | — |
| Quản trị tài khoản, xem nhật ký | ✅ | Chỉ xem | — |

Quyền được kiểm tra ở **backend** cho từng API, không dựa vào việc ẩn nút trên giao diện. Ma trận trên được chốt bằng test tự động trong `tests/test_rbac_matrix.py`.

Tài khoản demo dùng khi chạy thử:

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Quản trị viên | `administrator` | `admin123` |
| Kiểm duyệt viên | `reviewer` | `reviewer123` |
| Phân tích viên | `analyst` | `analyst123` |

Khi chạy với `VOC_ENV=production`, tài khoản demo tự tắt, ba tài khoản `admin`, `reviewer`, `analyst` được tạo từ các biến mật khẩu, và mật khẩu demo có sẵn trong dữ liệu mẫu bị thay. Tạo thêm tài khoản: `python -m voc.cli create-user --username <tên> --role analyst`.

## 5. Kiến trúc

```mermaid
flowchart LR
    subgraph Browser["Trình duyệt nội bộ"]
        UI["React 19 + TypeScript<br/>Trang hướng dẫn · Đăng nhập · Không gian làm việc"]
    end

    subgraph Server["Máy chủ nội bộ (Python stdlib)"]
        API["HTTP server<br/>src/voc/web/app.py"]
        AUTH["Xác thực & phân quyền<br/>auth.py"]
        CORE["Lõi nghiệp vụ<br/>validator · pii · rules · counting · reporting"]
        AI["Lớp AI có rào chắn<br/>src/voc/ai/"]
        MODEL["Mô hình cục bộ<br/>logistic regression (numpy)"]
        LLM["LLM cục bộ (tùy chọn)<br/>chỉ chấp nhận localhost"]
    end

    DB[("SQLite<br/>data/runtime/voc_workspace.db")]

    UI -- "HTTP / JSON" --> API
    API --> AUTH
    API --> CORE
    CORE --> AI
    AI --> MODEL
    AI -. "văn bản đã che PII" .-> LLM
    CORE <--> DB
```

| Thành phần | Công nghệ |
|---|---|
| Giao diện | React 19, TypeScript, Vite 6, Tailwind CSS 4, Apache ECharts, Motion |
| Máy chủ | Python 3.11+ thư viện chuẩn (`http.server`), không dùng framework web |
| Cơ sở dữ liệu | SQLite |
| Phân loại | Luật từ khóa + logistic regression cục bộ (`numpy`) |
| Trợ lý AI | Tổng hợp từ SQLite; LLM cục bộ qua Ollama là tùy chọn |
| Đóng gói | Dockerfile, `render.yaml` |

## 6. Vòng đời một phản hồi

```mermaid
flowchart TD
    A["Tệp CSV<br/>khảo sát · phiếu dịch vụ · thư trao đổi"] --> B{"Kiểm tra cấu trúc"}
    B -- "lỗi" --> Q["Cách ly dòng lỗi<br/>màn Nhập liệu"]
    B -- "hợp lệ" --> C["Chuẩn hóa & che thông tin cá nhân"]
    C --> D["Tách khía cạnh<br/>chủ đề + cảm xúc + đoạn bằng chứng"]
    C --> E["Quét cờ ưu tiên an toàn"]
    D --> F["Hàng đợi kiểm duyệt"]
    E --> F
    F -- "Phê duyệt / Sửa nhãn / Từ chối" --> G["Nhãn đã kiểm duyệt<br/>(lưu tách riêng với dự đoán AI)"]
    G --> H["Tổng quan · Chủ đề · Trợ lý AI"]
    H --> I["Báo cáo"]
    H --> J["Sổ hành động<br/>người phụ trách · hạn xử lý · kết quả"]
    F --> K[("Nhật ký thao tác")]
```

Dự đoán của AI và nhãn sau kiểm duyệt được lưu riêng, nên luôn biết nhãn nào do máy đề xuất và nhãn nào do người xác nhận.

## 7. Lớp phân tích AI

- **Chủ đề và cảm xúc**: luật từ khóa tiếng Việt kết hợp mô hình logistic regression huấn luyện cục bộ. Ở chế độ `hybrid` (mặc định), mô hình chỉ bổ sung nhãn khi đủ tự tin; trường hợp không chắc chắn được đánh dấu để người kiểm duyệt.
- **Cờ ưu tiên**: quét độc lập trên toàn văn bản bằng luật cố định, không phụ thuộc mô hình.
- **Trợ lý phân tích**: số liệu được tính từ SQLite, sau đó (nếu bật) LLM cục bộ diễn đạt lại. Câu trả lời luôn kèm trích dẫn để mở câu gốc. Trợ lý từ chối các yêu cầu ngoài phạm vi như chấm điểm nhân viên hoặc kết luận nguyên nhân gốc khi thiếu bằng chứng.
- **Rào chắn**: che PII trước khi đưa vào mô hình, đóng khung văn bản không tin cậy để chống prompt injection, giới hạn token, chỉ chấp nhận LLM chạy trên `localhost`.

Số đo hiện có trên **204 bản ghi tổng hợp** (chưa có nhãn do người gán độc lập):

| Cấu hình | Theme macro-F1 | Aspect-sentiment macro-F1 |
|---|---:|---:|
| `rules_only` | 0,459 | 0,267 |
| `model_only` | 0,816 | 0,858 |
| `hybrid` (đang bật) | 0,559 | 0,563 |

Các số này chỉ phản ánh dữ liệu tổng hợp và **chưa đủ để kết luận độ chính xác trên dữ liệu vận hành thật**. Chi tiết và lựa chọn cấu hình: [`docs/decisions/ai-config.md`](docs/decisions/ai-config.md).

## 8. Bảo vệ dữ liệu

- Chạy hoàn toàn trên máy nội bộ; mặc định không gọi dịch vụ bên ngoài.
- Thông tin cá nhân được che trước khi phân tích và trước khi hiển thị cho Phân tích viên.
- Nhóm có dưới 5 khách hàng bị ẩn số liệu chi tiết để tránh nhận diện ngược.
- Phiên đăng nhập dùng cookie và token phía máy chủ; quản trị viên có thể thu hồi tài khoản.
- Đăng nhập, kiểm duyệt nhãn, xuất báo cáo và thay đổi cấu hình được ghi vào nhật ký; Kiểm duyệt viên và Quản trị viên xem được nhật ký này.
- Cổng gửi phản hồi ẩn danh **tắt mặc định** (`VOC_PUBLIC_INTAKE_ENABLED=false`).

## 9. Cài đặt và chạy

**Yêu cầu:** Python 3.11 trở lên, `numpy`, Node.js 20 trở lên.

```powershell
# 1. Cài phụ thuộc Python (chỉ cần numpy cho mô hình cục bộ)
python -m pip install -r requirements.txt

# 2. Build giao diện
cd frontend
npm install
npm run build
cd ..

# 3. Chạy máy chủ (lần đầu tự chép dữ liệu mẫu vào data/runtime/)
python scripts/start_web.py
```

Mở `http://127.0.0.1:8000`, bấm **Đăng nhập** và chọn một tài khoản demo.

Huấn luyện lại mô hình cục bộ (thư mục `models/` không nằm trong repo):

```powershell
$env:PYTHONPATH = "src"
python scripts/train_local_model.py --db data/runtime/voc_workspace.db
```

Phát triển giao diện với hot reload (cần máy chủ Python chạy song song):

```powershell
cd frontend
npm run dev
```

### Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `VOC_ENV` | `development` | Đặt `production` để bật kiểm tra bảo mật khi khởi động |
| `VOC_SECRET_KEY` | — | Bắt buộc, tối thiểu 16 ký tự khi chạy production |
| `VOC_DEMO_ACCOUNTS_ENABLED` | `true` | Bật tài khoản demo; luôn tắt khi production |
| `VOC_ADMIN_PASSWORD`, `VOC_REVIEWER_PASSWORD`, `VOC_ANALYST_PASSWORD` | — | Mật khẩu thật cho ba vai trò |
| `VOC_ALLOW_PUBLIC_DEMO` | `false` | Cho phép mở ra mạng khi tài khoản demo còn bật; mặc định máy chủ từ chối khởi động |
| `VOC_LOCAL_MODEL_ENABLED` | `false` | Bật mô hình cục bộ khi chưa có `configs/ai_config.json` |
| `VOC_PUBLIC_INTAKE_ENABLED` | `false` | Cho phép gửi phản hồi không cần đăng nhập |
| `VOC_CORE_STRICT` | `false` | Khóa các tính năng ngoài phạm vi lõi |

## 10. Kiểm thử

```powershell
# Backend: 226 test (API, phân quyền, số liệu, bảo mật, trang chủ)
$env:PYTHONPATH = "src"
python -m unittest discover -s tests

# Frontend: kiểm tra kiểu và build
cd frontend
npx tsc --noEmit
npm run build
```

Một số nhóm test đáng chú ý:

| Tệp | Nội dung |
|---|---|
| `tests/test_rbac_matrix.py` | Ma trận quyền từng API theo vai trò |
| `tests/test_metrics_consistency.py` | Số liệu khớp nhau giữa Tổng quan, hàng đợi và báo cáo xuất ra |
| `tests/test_auth_sec.py` | Đăng nhập, thu hồi phiên, cấu hình production |
| `tests/test_homepage_f1_f3.py` | Ảnh trang hướng dẫn, chặn truy cập ngược thư mục, câu mẫu khớp engine |

## 11. Cấu trúc thư mục

```text
.
├── src/voc/                 # Backend Python
│   ├── web/                 #   HTTP server và adapter cho giao diện
│   ├── ai/                  #   Lớp AI có rào chắn, Trợ lý phân tích
│   ├── auth.py              #   Đăng nhập, phiên, kiểm tra production
│   ├── pii.py               #   Che thông tin cá nhân, chống prompt injection
│   ├── rules.py             #   Luật chủ đề, cảm xúc, cờ ưu tiên
│   ├── store.py             #   Truy cập SQLite, tổng hợp số liệu
│   └── reporting.py         #   Báo cáo CSV, Markdown, PDF
├── frontend/                # Giao diện React
│   └── src/
│       ├── views/           #   Các màn hình
│       ├── components/      #   Thành phần giao diện, trang hướng dẫn
│       └── lib/             #   API, nhãn tiếng Việt, định tuyến
├── configs/                 # Danh mục chủ đề, từ khóa, cấu hình AI
├── data/seed/               # Dữ liệu mẫu để chạy thử
├── scripts/                 # Khởi động, huấn luyện, đánh giá
├── tests/                   # Test backend
└── docs/                    # Kiến trúc, quyết định, ảnh minh họa
```

## 12. Hạn chế hiện tại

- Số đo độ chính xác mới dựa trên dữ liệu tổng hợp; cần một tập đánh giá do người gán nhãn độc lập.
- Nhận diện tiếng Việt không dấu còn hạn chế.
- Sổ hành động đã có người phụ trách, hạn xử lý và lý do quyết định, nhưng chưa có lịch sử từng lần đổi trạng thái.
- Bản đóng gói Docker chưa được chạy thử trên máy chủ thật.

---

Tài liệu liên quan: [Kiến trúc](docs/architecture.md) · [Quyết định cấu hình AI](docs/decisions/ai-config.md) · [Hướng dẫn đóng góp](CONTRIBUTING.md)
