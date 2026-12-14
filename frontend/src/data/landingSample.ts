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
  barPct: number;
  tone: "negative" | "mixed" | "positive" | "neutral";
}

// 6 chủ đề cố định — thanh ngang minh họa không gắn số liệu bịa
export const TOPIC_BASE_COUNTS: TopicBarSample[] = [
  { id: "service_coordination", label: THEME_LABELS.service_coordination, barPct: 84, tone: "positive" },
  { id: "response_time", label: THEME_LABELS.response_time, barPct: 72, tone: "mixed" },
  { id: "delivery_communication", label: THEME_LABELS.delivery_communication, barPct: 68, tone: "mixed" },
  { id: "reported_product_concern", label: THEME_LABELS.reported_product_concern, barPct: 62, tone: "negative" },
  { id: "quotation_clarity", label: THEME_LABELS.quotation_clarity, barPct: 54, tone: "neutral" },
  { id: "product_documentation", label: THEME_LABELS.product_documentation, barPct: 40, tone: "neutral" },
];

export const HERO_FEEDBACKS: HeroFeedbackSample[] = [
  {
    id: "VD-01",
    channel: "Email kỹ thuật",
    deviceCode: "Biến tần",
    rawPrefix: "Gửi từ ",
    piiName: "Khách hàng",
    piiPhone: "[PHONE]",
    rawSuffix:
      ": Biến tần báo lỗi quá dòng liên tục khi chạy tải cao tại xưởng.",
    evidenceSpan: "báo lỗi quá dòng liên tục",
    theme: THEME_LABELS.reported_product_concern,
    themeIndex: 3,
    sentiment: "Tiêu cực",
    sentimentTone: "negative",
    priority: true,
  },
  {
    id: "VD-02",
    channel: "Khảo sát sau bàn giao",
    deviceCode: "Động cơ",
    rawPrefix: "Phản hồi của ",
    piiName: "Khách hàng",
    piiPhone: "[PHONE]",
    rawSuffix:
      ": Động cơ chạy êm nhưng giao phụ tùng thay thế chậm so với lịch hẹn.",
    evidenceSpan: "giao phụ tùng thay thế chậm",
    theme: THEME_LABELS.delivery_communication,
    themeIndex: 2,
    sentiment: "Hỗn hợp",
    sentimentTone: "mixed",
    priority: true,
  },
  {
    id: "VD-03",
    channel: "Phiếu hỗ trợ",
    deviceCode: "Máy bơm",
    rawPrefix: "Người liên hệ ",
    piiName: "Khách hàng",
    piiPhone: "[PHONE]",
    rawSuffix:
      ": Đội kỹ thuật điều phối kiểm tra máy bơm rất nhanh, hệ thống vận hành ổn định sau bảo trì.",
    evidenceSpan: "điều phối kiểm tra máy bơm rất nhanh",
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
  group: "inverter" | "motor" | "other";
  text: string;
  tiltDeg: number;
}

export const PROBLEM_SCATTER_ITEMS: ScatterCardSample[] = [
  {
    id: "sc-e1",
    channel: "Email",
    group: "inverter",
    text: "Biến tần báo lỗi quá dòng khi tăng tải ca đêm.",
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
    group: "motor",
    text: "Đơn phụ tùng động cơ giao trễ hơn lịch hẹn ban đầu.",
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
    group: "inverter",
    text: "Tủ máy bơm dùng biến tần bị ngắt quá dòng hai lần trong tuần.",
    tiltDeg: -1.5,
  },
  {
    id: "sc-s3",
    channel: "Khảo sát",
    group: "motor",
    text: "Phụ kiện động cơ giao trễ làm lùi lịch bảo trì xưởng.",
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
    group: "motor",
    text: "Kho báo thiếu vòng bi động cơ, trễ so với cam kết.",
    tiltDeg: -1.2,
  },
  {
    id: "sc-t2",
    channel: "Phiếu hỗ trợ",
    group: "inverter",
    text: "Kỹ sư kiểm tra mã lỗi quá dòng trên biến tần tại nhà máy.",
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
    text: "Yêu cầu xuất hóa đơn bổ sung cho hợp đồng nghiệm thu.",
    tiltDeg: 1.1,
  },
];

export const PROBLEM_SUMMARY_CARDS = [
  {
    id: "sum-inverter",
    code: "Biến tần",
    badge: "Cờ ưu tiên an toàn",
    badgeTone: "negative" as const,
    note: "Minh họa · Gom từ 3 nguồn",
    summary:
      "Biến tần báo lỗi quá dòng lặp lại ở cả Email, Khảo sát và Phiếu hỗ trợ.",
  },
  {
    id: "sum-motor",
    code: "Động cơ",
    badge: "Cần theo dõi tiến độ",
    badgeTone: "mixed" as const,
    note: "Minh họa · Gom từ 3 nguồn",
    summary:
      "Chậm bàn giao phụ kiện thay thế và thiếu chứng từ đối soát tại kho.",
  },
  {
    id: "sum-priority",
    code: "Phản ánh quá nhiệt / rò rỉ",
    badge: "Hàng đợi ưu tiên",
    badgeTone: "positive" as const,
    note: "Quy trình chuẩn hóa",
    summary:
      "Mọi phản hồi cảnh báo rủi ro được gom về hàng đợi ưu tiên để xử lý kịp thời.",
  },
];

export const SHOWCASE_SAMPLE = {
  kpis: [
    { label: "Nguồn dữ liệu chuẩn", value: "3 nguồn", tone: "neutral" as const },
    { label: "Chủ đề vận hành", value: "6 chủ đề", tone: "positive" as const },
    { label: "Phân quyền truy cập", value: "3 vai trò", tone: "neutral" as const },
    { label: "Phản ánh cần ưu tiên", value: "5 bước xử lý", tone: "negative" as const, interactive: true },
  ],
  explorerRows: [
    {
      id: "VD-01",
      channel: "Phiếu hỗ trợ",
      theme: THEME_LABELS.reported_product_concern,
      priority: true,
      prefix: "Động cơ chạy liên tục có hiện tượng ",
      highlight: "quá nhiệt",
      suffix: " ở đầu trục, cần kỹ thuật kiểm tra ngay.",
    },
    {
      id: "VD-02",
      channel: "Email",
      theme: THEME_LABELS.reported_product_concern,
      priority: true,
      prefix: "Biến tần báo lỗi quá dòng khi tăng tải ca đêm.",
      highlight: "",
      suffix: "",
    },
    {
      id: "VD-03",
      channel: "Khảo sát",
      theme: THEME_LABELS.delivery_communication,
      priority: true,
      prefix: "Phụ kiện máy bơm giao chậm so với lịch bảo trì.",
      highlight: "",
      suffix: "",
    },
  ],
  copilot: {
    question: "Tổng hợp nhanh vấn đề nổi bật",
    answer:
      "Nhóm ưu tiên cần kiểm tra gồm Phản ánh về sản phẩm / thiết bị (biến tần báo lỗi quá dòng, động cơ quá nhiệt) và Trao đổi giao hàng & tiến độ, kèm mã bản ghi gốc để đối chiếu.",
    citations: ["VD-01 · Quá nhiệt đầu trục", "VD-02 · Biến tần quá dòng"],
  },
  report: {
    code: "BC-VD-01",
    title: "Báo cáo điều hành định kỳ (Minh họa)",
    scopeLabel: "Tổng hợp từ bản ghi đã duyệt",
    priorityLabel: "Kèm danh sách phản ánh ưu tiên",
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
      "Tự động thay số điện thoại thành [PHONE] và địa chỉ email thành [EMAIL] trước khi chuyển sang bước phân tích.",
  },
  {
    step: "03",
    title: "AI phân loại & trích nguồn",
    shortLabel: "Gắn chủ đề & cảm xúc",
    description:
      "Gắn đúng chủ đề, cảm xúc theo từng khía cạnh và giữ nguyên đoạn trích bằng chứng từ câu gốc.",
  },
  {
    step: "04",
    title: "Đo lường xác định",
    shortLabel: "Đếm trực tiếp từ dữ liệu",
    description:
      "Mọi số liệu đều đếm bằng truy vấn cơ sở dữ liệu, đảm bảo thống nhất giữa các màn hình.",
  },
  {
    step: "05",
    title: "Kiểm duyệt & Kiểm toán",
    shortLabel: "Phê duyệt & Lưu vết",
    description:
      "Kiểm duyệt viên phê duyệt kết quả và lưu nhật ký thao tác phục vụ kiểm toán.",
  },
];

export const PILLARS_SAMPLE = {
  trace: {
    badge: "Mở câu gốc",
    prefix: "Máy bơm vận hành ổn định nhưng ",
    highlight: "giao phụ tùng chậm lịch hẹn",
    suffix: ".",
  },
  counting: {
    surfaces: ["Tổng quan", "Trợ lý AI", "Báo cáo"],
    badge: "Cùng một nguồn truy vấn",
  },
  privacy: {
    raw: "Liên hệ Khách hàng · [PHONE] · [EMAIL]",
    masked: "Đã che: Khách hàng · [PHONE] · [EMAIL]",
    label: "Tự động che trước khi phân tích",
  },
};
