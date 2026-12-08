import { THEME_LABELS } from "@/lib/api";

export interface HeroFeedbackSample {
  id: string;
  channel: string;
  deviceCode: string;
  rawPrefix: string;
  piiName: string;
  piiPhone: string;
  rawSuffix: string;
  evidenceSpan: string;
  theme: string;
  themeIndex: number;
  sentiment: "Tiêu cực" | "Trung tính" | "Hỗn hợp" | "Tích cực";
  sentimentTone: "negative" | "neutral" | "mixed" | "positive";
  priority: boolean;
}

export interface TopicBarSample {
  id: string;
  label: string;
  count: number;
  tone: "negative" | "mixed" | "positive" | "neutral";
}

// 6 chủ đề & số phản hồi khớp trực tiếp với DB mẫu (accepted = 897)
export const TOPIC_BASE_COUNTS: TopicBarSample[] = [
  { id: "service_coordination", label: THEME_LABELS.service_coordination, count: 359, tone: "positive" },
  { id: "response_time", label: THEME_LABELS.response_time, count: 241, tone: "mixed" },
  { id: "delivery_communication", label: THEME_LABELS.delivery_communication, count: 220, tone: "mixed" },
  { id: "reported_product_concern", label: THEME_LABELS.reported_product_concern, count: 204, tone: "negative" },
  { id: "quotation_clarity", label: THEME_LABELS.quotation_clarity, count: 191, tone: "neutral" },
  { id: "product_documentation", label: THEME_LABELS.product_documentation, count: 76, tone: "neutral" },
];

export const HERO_FEEDBACKS: HeroFeedbackSample[] = [
  {
    id: "REC_SC_00009",
    channel: "Email kỹ thuật",
    deviceCode: "ABB-ACH580",
    rawPrefix: "Gửi từ ",
    piiName: "Nguyễn Văn A",
    piiPhone: "0903 412 776",
    rawSuffix:
      ": Biến tần ABB-ACH580 báo lỗi quá dòng liên tục khi chạy tải cao tại xưởng B.",
    evidenceSpan: "ABB-ACH580 báo lỗi quá dòng liên tục",
    theme: THEME_LABELS.reported_product_concern,
    themeIndex: 3,
    sentiment: "Tiêu cực",
    sentimentTone: "negative",
    priority: true,
  },
  {
    id: "REC_SC_00024",
    channel: "Khảo sát sau bàn giao",
    deviceCode: "BALDOR-NEMA",
    rawPrefix: "Phản hồi của ",
    piiName: "Trần Thị Minh",
    piiPhone: "0918 224 510",
    rawSuffix:
      ": Động cơ BALDOR-NEMA chạy êm nhưng giao phụ tùng thay thế chậm 2 ngày so với lịch.",
    evidenceSpan: "giao phụ tùng thay thế chậm 2 ngày",
    theme: THEME_LABELS.delivery_communication,
    themeIndex: 2,
    sentiment: "Hỗn hợp",
    sentimentTone: "mixed",
    priority: true,
  },
  {
    id: "REC_SC_00041",
    channel: "Phiếu hỗ trợ",
    deviceCode: "ABB-M3BP",
    rawPrefix: "Người liên hệ ",
    piiName: "Lê Hoàng Nam",
    piiPhone: "0982 610 309",
    rawSuffix:
      ": Đội kỹ thuật điều phối kiểm tra tủ điện rất nhanh, hệ thống vận hành ổn định sau bảo trì.",
    evidenceSpan: "điều phối kiểm tra tủ điện rất nhanh",
    theme: THEME_LABELS.service_coordination,
    themeIndex: 0,
    sentiment: "Tích cực",
    sentimentTone: "positive",
    priority: false,
  },
];

export interface ScatterCardSample {
  id: string;
  channel: "Email" | "Khảo sát" | "Phiếu hỗ trợ";
  group: "abb" | "baldor" | "other";
  text: string;
  tiltDeg: number;
}

export const PROBLEM_SCATTER_ITEMS: ScatterCardSample[] = [
  {
    id: "sc-e1",
    channel: "Email",
    group: "abb",
    text: "Biến tần ABB-ACH580 báo lỗi quá dòng khi tăng tải ca đêm.",
    tiltDeg: -1.4,
  },
  {
    id: "sc-e2",
    channel: "Email",
    group: "other",
    text: "Đề nghị gửi thêm bản tài liệu kỹ thuật tủ điều khiển mới.",
    tiltDeg: 1.2,
  },
  {
    id: "sc-e3",
    channel: "Email",
    group: "baldor",
    text: "Đơn phụ tùng BALDOR-NEMA hẹn thứ 3 nhưng thứ 5 mới giao.",
    tiltDeg: -1.0,
  },
  {
    id: "sc-e4",
    channel: "Email",
    group: "other",
    text: "Nhân viên kinh doanh phản hồi báo giá khá rõ ràng.",
    tiltDeg: 1.5,
  },
  {
    id: "sc-s1",
    channel: "Khảo sát",
    group: "other",
    text: "Chất lượng đóng gói đạt yêu cầu, không trầy xước.",
    tiltDeg: 1.3,
  },
  {
    id: "sc-s2",
    channel: "Khảo sát",
    group: "abb",
    text: "Tủ bơm dùng ABB-ACH580 bị ngắt quá dòng hai lần trong tuần.",
    tiltDeg: -1.5,
  },
  {
    id: "sc-s3",
    channel: "Khảo sát",
    group: "baldor",
    text: "Phụ kiện BALDOR-NEMA giao trễ làm lùi lịch bảo trì xưởng.",
    tiltDeg: 1.0,
  },
  {
    id: "sc-s4",
    channel: "Khảo sát",
    group: "other",
    text: "Cần bổ sung lịch bảo dưỡng định kỳ bằng tiếng Việt.",
    tiltDeg: -1.1,
  },
  {
    id: "sc-t1",
    channel: "Phiếu hỗ trợ",
    group: "baldor",
    text: "Kho báo thiếu vòng bi BALDOR-NEMA, trễ 2 ngày so với cam kết.",
    tiltDeg: -1.2,
  },
  {
    id: "sc-t2",
    channel: "Phiếu hỗ trợ",
    group: "abb",
    text: "Kỹ sư kiểm tra mã lỗi quá dòng trên ABB-ACH580 tại nhà máy.",
    tiltDeg: 1.4,
  },
  {
    id: "sc-t3",
    channel: "Phiếu hỗ trợ",
    group: "other",
    text: "Đã hướng dẫn khách hàng hiệu chuẩn cảm biến áp suất.",
    tiltDeg: -0.9,
  },
  {
    id: "sc-t4",
    channel: "Phiếu hỗ trợ",
    group: "other",
    text: "Yêu cầu xuất hóa đơn VAT bổ sung cho hợp đồng tháng 11.",
    tiltDeg: 1.1,
  },
];

// Số đếm khớp DB mẫu: ABB-ACH580 (40 bản ghi, 8 ưu tiên); BALDOR-NEMA (46 bản ghi, 9 ưu tiên); tổng ưu tiên = 67
export const PROBLEM_SUMMARY_CARDS = [
  {
    id: "sum-abb",
    code: "ABB-ACH580",
    badge: "8 ưu tiên · 40 phản ánh",
    badgeTone: "negative" as const,
    note: "Số liệu DB mẫu · Ví dụ minh hoạ trích đoạn",
    summary:
      "Biến tần báo lỗi quá dòng lặp lại ở cả Email, Khảo sát và Phiếu hỗ trợ.",
  },
  {
    id: "sum-baldor",
    code: "BALDOR-NEMA",
    badge: "9 ưu tiên · 46 phản ánh",
    badgeTone: "mixed" as const,
    note: "Số liệu DB mẫu · Ví dụ minh hoạ trích đoạn",
    summary:
      "Chậm bàn giao phụ kiện thay thế và thiếu chứng từ đối soát tại kho.",
  },
  {
    id: "sum-priority",
    code: "Phản ánh quá nhiệt / rò rỉ",
    badge: "67 phản ánh ưu tiên",
    badgeTone: "positive" as const,
    note: "Số liệu DB mẫu (toàn hệ thống)",
    summary:
      "Mọi phản hồi cảnh báo rủi ro được gom về hàng đợi ưu tiên để xử lý kịp thời.",
  },
];

export const SHOWCASE_SAMPLE = {
  kpis: [
    { label: "Tổng phản hồi", value: 897, tone: "neutral" as const },
    { label: "Khách hàng", value: 299, tone: "neutral" as const },
    { label: "Chủ đề đang theo dõi", value: 36, tone: "positive" as const },
    { label: "67 phản ánh cần ưu tiên", value: 67, tone: "negative" as const, interactive: true },
  ],
  explorerRows: [
    {
      id: "REC_SC_00009",
      channel: "Phiếu hỗ trợ",
      theme: THEME_LABELS.reported_product_concern,
      priority: true,
      prefix: "Động cơ chạy liên tục 4 giờ có hiện tượng ",
      highlight: "quá nhiệt",
      suffix: " ở đầu trục, cần kỹ thuật kiểm tra ngay.",
    },
    {
      id: "REC_SC_00014",
      channel: "Email",
      theme: THEME_LABELS.reported_product_concern,
      priority: true,
      prefix: "Biến tần ABB-ACH580 báo lỗi quá dòng khi tăng tải ca đêm.",
      highlight: "",
      suffix: "",
    },
    {
      id: "REC_SC_00021",
      channel: "Khảo sát",
      theme: THEME_LABELS.delivery_communication,
      priority: true,
      prefix: "Phụ kiện BALDOR-NEMA giao chậm 2 ngày so với lịch bảo trì.",
      highlight: "",
      suffix: "",
    },
  ],
  copilot: {
    question: "Tổng hợp nhanh vấn đề nổi bật",
    answer:
      "Nhóm ưu tiên cao nhất là Phản ánh về sản phẩm / thiết bị (ABB-ACH580 quá dòng/quá nhiệt: 8 ưu tiên trong 40 phản ánh) và Trao đổi giao hàng & tiến độ (BALDOR-NEMA: 9 ưu tiên trong 46 phản ánh).",
    citations: ["REC_SC_00009 · Quá nhiệt đầu trục", "REC_SC_00014 · ABB-ACH580 quá dòng"],
  },
  report: {
    code: "BC-0001",
    title: "Báo cáo điều hành VoC · Tuần 48",
    recordsCount: 897,
    priorityCount: 67,
    status: "Đã gửi duyệt",
  },
};

export interface ArchitectureLayerSample {
  step: string;
  title: string;
  shortLabel: string;
  description: string;
}

export const ARCHITECTURE_LAYERS: ArchitectureLayerSample[] = [
  {
    step: "01",
    title: "Tiếp nhận đa kênh",
    shortLabel: "Tiếp nhận hàng đợi",
    description:
      "Gom phản hồi từ Email, Khảo sát và Phiếu hỗ trợ vào một hàng đợi chuẩn hóa, tách riêng bản ghi lỗi.",
  },
  {
    step: "02",
    title: "Che thông tin cá nhân",
    shortLabel: "Ẩn danh trước khi AI đọc",
    description:
      "Tự động quét tên riêng, số điện thoại và email thành khối █ trước khi chuyển sang bước phân tích.",
  },
  {
    step: "03",
    title: "AI phân loại & trích nguồn",
    shortLabel: "Gắn chủ đề & cảm xúc",
    description:
      "Gắn đúng chủ đề, cảm xúc, độ tin cậy và giữ nguyên đoạn trích bằng chứng từ câu gốc.",
  },
  {
    step: "04",
    title: "Đo lường xác định",
    shortLabel: "Đếm trực tiếp từ dữ liệu",
    description:
      "Mọi con số đều đếm bằng truy vấn cơ sở dữ liệu, đảm bảo khớp 100% giữa các màn hình.",
  },
  {
    step: "05",
    title: "Kiểm duyệt & Kiểm toán",
    shortLabel: "Phê duyệt & Lưu vết",
    description:
      "Kiểm duyệt viên phê duyệt kết quả và lưu nhật ký thao tác không thể sửa xóa.",
  },
];

export const PILLARS_SAMPLE = {
  trace: {
    count: 11,
    prefix: "Thiết bị vận hành ổn định nhưng ",
    highlight: "giao phụ tùng chậm 2 ngày",
    suffix: ".",
  },
  counting: {
    total: 897,
    surfaces: ["Tổng quan", "Trợ lý AI", "Báo cáo"],
    badge: "✓ Khớp 100%",
  },
  privacy: {
    raw: "Liên hệ anh Minh – 0903 412 776",
    masked: "Liên hệ anh █████ – ██████████",
    label: "Tự động che trước khi phân tích",
  },
};
