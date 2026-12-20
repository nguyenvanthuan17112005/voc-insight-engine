# Song Nhật — Phân tích phản hồi khách hàng

**VoC Insight Engine** là công cụ nội bộ giúp Song Nhật đọc phản hồi khách hàng từ khảo sát, email và phiếu dịch vụ. Hệ thống gán chủ đề và cảm xúc cho từng ý trong phản hồi, gắn cờ các phản ánh cần ưu tiên, đưa kết quả cho nhân viên kiểm duyệt và luôn cho phép đối chiếu với câu gốc.

Hệ thống chạy trên máy nội bộ: backend Python, cơ sở dữ liệu SQLite, giao diện React. Mặc định không cần Internet và không gửi dữ liệu khách hàng ra ngoài.

![Trang hướng dẫn nội bộ](docs/assets/readme/01-trang-chu.png)

---

## Mục lục

1. [Bài toán](#1-bài-toán)
2. [Hệ thống làm được gì](#2-hệ-thống-làm-được-gì)
3. [Giao diện](#3-giao-diện)
4. [Trang hướng dẫn và đăng nhập](#4-trang-hướng-dẫn-và-đăng-nhập)
5. [Ba vai trò](#5-ba-vai-trò)
6. [Kiến trúc](#6-kiến-trúc)
7. [Vòng đời một phản hồi](#7-vòng-đời-một-phản-hồi)
8. [Lớp phân tích AI](#8-lớp-phân-tích-ai)
9. [Bảo vệ dữ liệu](#9-bảo-vệ-dữ-liệu)
10. [Cài đặt và chạy](#10-cài-đặt-và-chạy)
11. [Kiểm thử](#11-kiểm-thử)
12. [Cấu trúc thư mục](#12-cấu-trúc-thư-mục)
13. [Hạn chế hiện tại](#13-hạn-chế-hiện-tại)

---

## 1. Bài toán

Phản hồi của khách hàng thường trộn nhiều ý trong cùng một câu, ví dụ:

> "Báo giá **rõ ràng**, nhưng tôi phải **chờ quá lâu**."

Nếu chỉ chấm một cảm xúc cho cả câu, lời khen về báo giá và lời phàn nàn về thời gian chờ sẽ triệt tiêu nhau. Cách tiếp cận của hệ thống là đánh giá theo từng khía cạnh:

| Cụm từ trong câu gốc | Chủ đề | Cảm xúc mong muốn |
|---|---|---|
| "rõ ràng" | Độ rõ ràng báo giá | Tích cực |
| "chờ quá lâu" | Thời gian phản hồi | Tiêu cực |

Nhãn do máy đề xuất luôn kèm đoạn bằng chứng trong câu gốc và đi qua bước kiểm duyệt của con người trước khi đưa vào báo cáo.

## 2. Hệ thống làm được gì

- **Nạp dữ liệu** từ tệp CSV theo ba loại nguồn: khảo sát, phiếu dịch vụ, thư trao đổi. Dòng lỗi được cách ly để xử lý riêng.
- **Che thông tin cá nhân** (số điện thoại, email, tên liên hệ) trước khi phân tích và khi hiển thị.
- **Phân tích theo khía cạnh**: gán chủ đề trong danh mục cố định và cảm xúc cho từng ý, kèm đoạn bằng chứng.
- **Gắn cờ ưu tiên** cho các phản ánh có dấu hiệu rủi ro an toàn như chập điện, quá nhiệt hay cháy nổ.
- **Hàng đợi kiểm duyệt**: nhân viên phê duyệt, sửa nhãn hoặc từ chối kết quả của máy.
- **Tổng quan và chủ đề**: số phản hồi, số vụ việc, phân bố cảm xúc, bộ lọc theo kỳ, chi nhánh, kênh.
- **Báo cáo và sổ hành động**: tạo và xuất báo cáo, ghi nhận hành động khắc phục kèm người phụ trách và hạn xử lý.
- **Trợ lý phân tích AI**: trả lời câu hỏi tiếng Việt dựa trên dữ liệu trong hệ thống, kèm trích dẫn để mở lại câu gốc.
- **Trang hướng dẫn nội bộ**: giải thích hệ thống cho nhân viên mới, có hướng dẫn từng bước theo vai trò trên ảnh màn hình thật.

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

## 4. Trang hướng dẫn và đăng nhập

Trang đầu tiên nhân viên nhìn thấy là trang hướng dẫn nội bộ (`#about`), không phải trang quảng cáo. Trang trả lời bốn câu hỏi:

| Phần | Nội dung |
|---|---|
| Giới thiệu | Phiếu KS-01 "Báo giá rõ ràng, nhưng tôi phải chờ quá lâu." tự tách thành hai ý: một tích cực, một tiêu cực; có thể gộp lại hoặc tách ra |
| Dòng phản hồi | Ba phản hồi mẫu theo kênh Khảo sát, Email, Phiếu dịch vụ; mỗi câu đều có một ý khen và một ý chê, mở được câu gốc |
| Công việc theo vai trò | Việc chính của Quản trị viên, Kiểm duyệt viên, Phân tích viên. Nút "Xem cách làm" mở hướng dẫn 3 bước trên ảnh màn hình thật; bấm bước nào, vùng tương ứng trên ảnh sáng lên |
| Hỏi Trợ lý AI | Câu hỏi mẫu và cách đọc câu trả lời có trích dẫn |
| Hỗ trợ truy cập | Ba trường hợp thường gặp khi chưa vào được hệ thống |

Trang đăng nhập (`#login`) gồm minh họa bên trái và biểu mẫu bên phải, có hướng dẫn quên mật khẩu và nút đăng nhập nhanh bằng tài khoản demo.

**Nguyên tắc thiết kế:**

- Chữ chính Inter, thêm Lora nghiêng cho vài chữ nhấn ở tiêu đề; cả hai cài cục bộ. Chữ đậm 700 chỉ dùng cho tiêu đề, chữ nhỏ nhất 13 px.
- Tiêu đề giãn dòng đủ cho dấu tiếng Việt (`ồ`, `ẩ`).
- Độ tương phản chữ đạt chuẩn WCAG AA ở cả giao diện sáng và tối.
- Thanh điều hướng tự sáng mục đang xem khi cuộn.
- Hiển thị tốt từ 320 px đến 1440 px; trên điện thoại, form đăng nhập hiện ngay đầu trang.
- Dải lụa xanh/đỏ dưới phần giới thiệu tượng trưng cho cảm xúc tích cực/tiêu cực; có nút tạm dừng chuyển động nền và tự dừng khi bật giảm chuyển động của hệ điều hành.
- Giao diện sáng/tối dùng chung với khu làm việc; lần đầu theo thiết lập của hệ điều hành.
- Không tải tài nguyên nào từ Internet.

## 5. Ba vai trò

| Màn hình | Quản trị viên | Kiểm duyệt viên | Phân tích viên |
|---|:---:|:---:|:---:|
| Tổng quan, Phản hồi, Chủ đề, Ưu tiên | ✅ | ✅ | ✅ |
| Báo cáo, Trợ lý phân tích AI | ✅ | ✅ | ✅ |
| Kiểm duyệt AI | ✅ | ✅ | — |
| Nhập liệu | ✅ | ✅ | — |
| Quản trị và kiểm toán | ✅ | ✅ | — |

Menu chỉ hiện các màn hình được phép. Thao tác ghi như phê duyệt nhãn, quản lý tài khoản hay đổi cấu hình được kiểm tra thêm theo vai trò ở backend, không chỉ dựa vào việc ẩn nút.

Tài khoản demo dùng khi chạy thử:

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Quản trị viên | `administrator` | `admin123` |
| Kiểm duyệt viên | `reviewer` | `reviewer123` |
| Phân tích viên | `analyst` | `analyst123` |

Tắt tài khoản demo bằng `VOC_DEMO_ACCOUNTS_ENABLED=false` và đặt mật khẩu thật qua biến môi trường trước khi dùng nội bộ.

## 6. Kiến trúc

```mermaid
flowchart LR
    subgraph Browser["Trình duyệt nội bộ"]
        UI["React 19 + TypeScript<br/>Trang hướng dẫn · Đăng nhập · Không gian làm việc"]
    end

    subgraph Server["Máy chủ nội bộ (Python stdlib)"]
        API["HTTP server<br/>src/voc/web/app.py"]
        AUTH["Xác thực & phân quyền<br/>auth.py"]
        CORE["Lõi nghiệp vụ<br/>validator · pii · rules · counting · reporting"]
        AI["Phân loại lai<br/>luật + TF-IDF Ridge (numpy)"]
        LLM["Mô hình ngôn ngữ (tùy chọn)<br/>Ollama cục bộ"]
    end

    DB[("SQLite<br/>data/runtime/voc_workspace.db")]

    UI -- "HTTP / JSON" --> API
    API --> AUTH
    API --> CORE
    CORE --> AI
    AI -. "văn bản đã che PII" .-> LLM
    CORE <--> DB
```

| Thành phần | Công nghệ |
|---|---|
| Giao diện | React 19, TypeScript, Vite 6, Tailwind CSS 4, Apache ECharts, Motion |
| Máy chủ | Python 3.11+ thư viện chuẩn (`http.server`), không dùng framework web |
| Cơ sở dữ liệu | SQLite |
| Phân loại | Luật từ khóa tiếng Việt + TF-IDF Ridge (`numpy`) |
| Trợ lý AI | Tổng hợp từ SQLite; mô hình ngôn ngữ qua Ollama là tùy chọn |
| Đóng gói | Dockerfile, `render.yaml` |

## 7. Vòng đời một phản hồi

```mermaid
flowchart TD
    A["Tệp CSV<br/>khảo sát · phiếu dịch vụ · thư trao đổi"] --> B{"Kiểm tra cấu trúc"}
    B -- "lỗi" --> Q["Cách ly dòng lỗi<br/>màn Nhập liệu"]
    B -- "hợp lệ" --> C["Chuẩn hóa & che thông tin cá nhân"]
    C --> D["Gán chủ đề + cảm xúc<br/>kèm đoạn bằng chứng"]
    C --> E["Quét cờ ưu tiên an toàn"]
    D --> F["Hàng đợi kiểm duyệt"]
    E --> F
    F -- "Phê duyệt / Sửa nhãn / Từ chối" --> G["Nhãn đã kiểm duyệt"]
    G --> H["Tổng quan · Chủ đề · Trợ lý AI"]
    H --> I["Báo cáo"]
    H --> J["Sổ hành động<br/>người phụ trách · hạn xử lý · kết quả"]
    F --> K[("Nhật ký thao tác")]
```

## 8. Lớp phân tích AI

- **Chủ đề và cảm xúc**: luật từ khóa tiếng Việt kết hợp mô hình TF-IDF Ridge chạy bằng `numpy`, không cần GPU.
- **Cờ ưu tiên**: quét trên toàn văn bản bằng luật cố định, không phụ thuộc mô hình.
- **Trợ lý phân tích**: số liệu được tính từ SQLite; câu trả lời kèm trích dẫn để mở lại câu gốc.
- **Mô hình ngôn ngữ**: tùy chọn, ưu tiên Ollama chạy trên máy (`OLLAMA_URL`, mặc định `127.0.0.1:11434`). Chỉ gọi API bên ngoài khi quản trị viên tự cấu hình `VOC_AI_API_URL`; mặc định để trống.

Kết quả của máy là **đề xuất**, không phải kết luận cuối cùng: mọi nhãn đi qua bước kiểm duyệt của con người trước khi vào báo cáo.

## 9. Bảo vệ dữ liệu

- Chạy trên máy nội bộ; mặc định không gọi dịch vụ bên ngoài.
- Thông tin cá nhân được che trước khi phân tích và khi hiển thị.
- Nhóm có dưới 5 khách hàng bị ẩn số liệu chi tiết để tránh nhận diện ngược.
- Phiên đăng nhập có thời hạn (`VOC_SESSION_TTL_HOURS`); quản trị viên có thể thu hồi tài khoản.
- Thao tác kiểm duyệt và quản trị được ghi vào nhật ký.
- Khi chạy với `VOC_ENV=production`, máy chủ từ chối khởi động nếu thiếu `VOC_SECRET_KEY` đủ mạnh.

## 10. Cài đặt và chạy

**Yêu cầu:** Python 3.11 trở lên, `numpy`, Node.js 20 trở lên.

```powershell
# 1. Cài phụ thuộc Python
python -m pip install numpy

# 2. Build giao diện
cd frontend
npm install
npm run build
cd ..

# 3. Chạy máy chủ (lần đầu tự chép dữ liệu mẫu vào data/runtime/)
python scripts/start_web.py
```

Mở `http://127.0.0.1:8000`, bấm **Đăng nhập** và chọn một tài khoản demo.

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
| `VOC_DEMO_ACCOUNTS_ENABLED` | `true` | Bật tài khoản demo |
| `VOC_ADMIN_PASSWORD`, `VOC_REVIEWER_PASSWORD`, `VOC_ANALYST_PASSWORD` | — | Mật khẩu thật cho ba vai trò |
| `VOC_SESSION_TTL_HOURS` | — | Thời hạn phiên đăng nhập |
| `OLLAMA_URL`, `OLLAMA_MODEL` | `http://127.0.0.1:11434`, `qwen2.5:3b` | Mô hình ngôn ngữ cục bộ (tùy chọn) |
| `VOC_AI_API_URL` | trống | API bên ngoài; để trống thì không gửi dữ liệu ra ngoài |

## 11. Kiểm thử

```powershell
# Backend
$env:PYTHONPATH = "src"
python -m unittest discover -s tests

# Frontend: kiểm tra kiểu và build
cd frontend
npx tsc --noEmit
npm run build
```

Trạng thái hiện tại: 58 test backend pass, kiểm tra kiểu và build frontend pass.

| Tệp | Nội dung |
|---|---|
| `tests/test_homepage_f1_f3.py` | Ảnh trang hướng dẫn tải được khi chưa đăng nhập; chặn truy cập ngược thư mục |
| `tests/test_auth_sec.py` | Đăng nhập, phiên, cấu hình production |
| `tests/test_web.py` | Các API chính của không gian làm việc |
| `tests/test_rules.py` | Luật chủ đề, cảm xúc và cờ ưu tiên |

## 12. Cấu trúc thư mục

```text
.
├── src/voc/                 # Backend Python
│   ├── web/                 #   HTTP server và adapter cho giao diện
│   ├── ai/                  #   Phân loại lai, Trợ lý phân tích, nhà cung cấp mô hình
│   ├── auth.py              #   Đăng nhập, phiên, kiểm tra production
│   ├── pii.py               #   Che thông tin cá nhân
│   ├── rules.py             #   Luật chủ đề, cảm xúc, cờ ưu tiên
│   ├── store.py             #   Truy cập SQLite, tổng hợp số liệu
│   └── reporting.py         #   Báo cáo
├── frontend/                # Giao diện React
│   ├── public/songnhat/     #   Ảnh minh họa trang hướng dẫn và đăng nhập
│   └── src/
│       ├── views/           #   Các màn hình (LandingPage, LoginPage, …)
│       ├── components/      #   Thành phần giao diện; songnhat/ là trang hướng dẫn
│       └── lib/             #   API, nhãn tiếng Việt, định tuyến
├── configs/                 # Danh mục chủ đề và từ khóa
├── data/seed/               # Dữ liệu mẫu để chạy thử
├── scripts/                 # Khởi động, đánh giá
├── tests/                   # Test backend
└── docs/                    # Tài liệu và ảnh minh họa
```

## 13. Hạn chế hiện tại

- Chưa có tập đánh giá do người gán nhãn độc lập, nên chưa công bố số đo độ chính xác trên dữ liệu vận hành thật.
- Câu nhiều ý vẫn có thể bị chấm sai cảm xúc ở một khía cạnh; đây là lý do mọi nhãn phải qua kiểm duyệt.
- Nhận diện tiếng Việt không dấu còn hạn chế.
- Chưa có tệp `requirements.txt`; `numpy` cần được cài thủ công.

---

Tài liệu liên quan: [Hướng dẫn đóng góp](CONTRIBUTING.md)
