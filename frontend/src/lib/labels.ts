export const CHANNEL_LABEL: Record<string, string> = {
  survey: "Khảo sát",
  email: "Email",
  portal: "Cổng khách hàng",
  service_ticket: "Phiếu dịch vụ",
  service_sheet: "Phiếu dịch vụ",
  support_ticket: "Phiếu hỗ trợ",
  ticket: "Phiếu hỗ trợ",
  field_note: "Ghi chú hiện trường",
  phone: "Điện thoại",
  zalo: "Zalo",
  letter: "Thư",
  web: "Biểu mẫu web",
  survey_sim: "Khảo sát (dữ liệu giả)",
  unknown: "Chưa rõ",
};

export const SOURCE_KIND_LABEL: Record<string, string> = {
  customer_attributed: "Lời khách hàng",
  customer_direct: "Lời khách hàng",
  staff_reply: "Phản hồi của nhân viên",
  staff_reported: "Nhân viên ghi nhận lại",
  staff_note: "Ghi chú nội bộ nhân viên",
  survey_response: "Khảo sát khách hàng",
  correspondence: "Trao đổi chính thức",
  unattributed: "Chưa rõ nguồn",
  unknown: "Chưa rõ nguồn",
};

export const ROLE_LABEL: Record<string, string> = {
  administrator: "Quản trị viên",
  admin: "Quản trị viên",
  reviewer: "Kiểm duyệt viên",
  analyst: "Phân tích viên",
};

export const STATUS_LABEL: Record<string, string> = {
  draft: "Bản nháp",
  under_review: "Đang kiểm duyệt",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
  superseded: "Đã thay thế",
};

export const ANSWER_KIND_LABEL: Record<string, string> = {
  grounded_summary: "Tổng hợp có trích nguồn",
  llm_grounded: "Trả lời theo câu hỏi",
  small_talk: "Trò chuyện",
  blocked_injection: "Bị chặn vì không an toàn",
  blocked_rfp: "Ngoài ranh giới RFP",
  clarify: "Cần làm rõ yêu cầu",
  summary: "Tổng hợp điều hành",
  chart_themes: "Biểu đồ phân bố chủ đề",
  product_intelligence: "Phân tích sản phẩm",
  priority_alerts: "Cảnh báo ưu tiên",
  action_recommendations: "Đề xuất hành động nội bộ",
  clarification: "Cần làm rõ yêu cầu",
  out_of_scope: "Ngoài phạm vi cho phép",
};

const warnedUnknownKeys = new Set<string>();

/**
 * Tra cứu nhãn tiếng Việt từ bảng ánh xạ; ghi cảnh báo một lần nếu gặp khóa lạ.
 */
export function label(map: Record<string, string>, raw?: string | null): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "Khác";
  if (Object.prototype.hasOwnProperty.call(map, trimmed)) {
    return map[trimmed];
  }
  const lower = trimmed.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(map, lower)) {
    return map[lower];
  }
  if (!warnedUnknownKeys.has(lower)) {
    warnedUnknownKeys.add(lower);
    console.warn(`[labels] Chưa có nhãn tiếng Việt cho giá trị: "${trimmed}"`);
  }
  return "Khác";
}

/**
 * Chuyển mã khách hàng thô (VD: CUST_SN_024) thành dạng dễ đọc "Khách hàng #024".
 */
export function formatCustomerLabel(raw?: string | null): string {
  const s = String(raw ?? "").trim();
  if (!s || s.toLowerCase() === "unknown" || s.toLowerCase() === "chưa rõ") return "";
  const match = s.match(/(\d+)$/);
  if (match && /^cust/i.test(s)) {
    return `Khách hàng #${match[1]}`;
  }
  return s;
}

export const SOURCE_NAME_LABEL: Record<string, string> = {
  survey_response: "Phản hồi khảo sát",
  service_case_feedback: "Phản hồi vụ việc dịch vụ",
  curated_correspondence: "Trao đổi chọn lọc",
  ticket: "Phiếu hỗ trợ",
  email: "Email",
  portal: "Cổng khách hàng",
  service_sheet: "Phiếu dịch vụ",
};

export function formatSourceLabel(raw?: string | null): string {
  const s = String(raw ?? "").trim();
  if (!s) return "Khác";
  // Strip any "(schema_name)" suffix appended after a .csv filename
  const stripped = s.replace(/\s*\((survey_response|service_case_feedback|curated_correspondence)\)\s*$/i, "").trim();
  if (/\.csv$/i.test(stripped)) return stripped;
  const lower = stripped.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(SOURCE_NAME_LABEL, lower)) {
    return SOURCE_NAME_LABEL[lower];
  }
  return stripped;
}

export const TARGET_LABEL: Record<string, string> = {
  "copilot:query": "Câu hỏi Trợ lý AI",
  session: "Phiên đăng nhập",
  report: "Báo cáo",
};

export function formatAuditTarget(raw?: string | null): string {
  const s = String(raw ?? "").trim();
  if (!s) return "Khác";
  if (s === "copilot:query") return TARGET_LABEL["copilot:query"];
  if (s.startsWith("session:")) return TARGET_LABEL.session;
  if (s.startsWith("report:")) {
    const rest = s.slice("report:".length).trim();
    return rest ? `Báo cáo #${rest}` : "Báo cáo";
  }
  if (/^REC_/i.test(s)) return s;
  if (s.startsWith("model:") || s.startsWith("config:")) return "Mô hình AI";
  const record = s.match(/\b(?:REC|SIM)_\w+/i);
  if (record) return record[0];
  return "Khác";
}

export function formatActorLabel(raw?: string | null): string {
  const s = String(raw ?? "").trim();
  if (!s) return "Hệ thống";
  const lower = s.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(ROLE_LABEL, lower)) {
    return label(ROLE_LABEL, lower);
  }
  const paren = s.match(/^(.+?)\s*\((administrator|admin|reviewer|analyst)\)$/i);
  if (paren) {
    return `${paren[1].trim()} · ${label(ROLE_LABEL, paren[2])}`;
  }
  const colon = s.match(/^(.+?):(administrator|admin|reviewer|analyst)$/i);
  if (colon) {
    return `${colon[1].trim()} · ${label(ROLE_LABEL, colon[2])}`;
  }
  return s;
}

export function formatPeriodVi(raw?: string | null): string {
  const s = String(raw ?? "").trim();
  const m = s.match(/^(\d{4})-(\d{2})$/);
  if (m) return `Tháng ${m[2]}/${m[1]}`;
  return s;
}

export const NEEDS_REVIEW_REASON_LABEL: Record<string, string> = {
  no_supported_theme: "Không khớp chủ đề nào",
  no_complaint_statement: "Không có phàn nàn",
  no_complaint: "Không có phàn nàn",
  exceeds_five_themes: "Vượt quá 5 chủ đề",
  possible_sarcasm_or_contradiction: "Có thể mỉa mai hoặc mâu thuẫn",
  possible_sarcasm: "Có thể mỉa mai",
  model_low_confidence: "Máy chưa chắc về chủ đề",
  many_themes: "Nhiều chủ đề trong một câu",
  model_disagrees: "Quy tắc và mô hình đoán khác nhau",
  weak_sentiment: "Khen chê chưa rõ",
  random_check: "Kiểm tra ngẫu nhiên",
};

export function needsReviewReasonLabelVi(raw?: string | null): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  if (Object.prototype.hasOwnProperty.call(NEEDS_REVIEW_REASON_LABEL, s)) {
    return NEEDS_REVIEW_REASON_LABEL[s];
  }
  return s;
}

/**
 * Làm sạch mã quy chuẩn hoặc biệt ngữ do backend trả về trước khi hiển thị cho người dùng cuối.
 */
/** Shown in place of feedback text for rows that carry no comment (e.g. a survey score only). */
export const NO_COMMENT_TEXT = "(Không có lời nhận xét)";

/** Like humanizeBackendText, but never returns an empty string for a feedback text cell. */
export function feedbackTextOrPlaceholder(raw?: string | null): string {
  return humanizeBackendText(raw).trim() || NO_COMMENT_TEXT;
}

export function humanizeBackendText(raw?: string | null): string {
  let s = String(raw ?? "");
  if (!s) return "";
  if (/^\[SEC\s*04:/i.test(s.trim())) {
    return "Nội dung chi tiết chỉ hiển thị cho Kiểm duyệt viên hoặc Quản trị viên.";
  }
  s = s.replace(/\(Synthetic\)/gi, "(Dữ liệu mẫu)");
  s = s.replace(/\bSEC\s*04\b/g, "quy định bảo mật");
  s = s.replace(/\bquyền\s+[`*_]*\s*(administrator|admin|reviewer|analyst)\s*[`*_]*/gi, (_, r: string) => {
    return `quyền ${label(ROLE_LABEL, r)}`;
  });
  s = s.replace(
    /NPS\s*=\s*Chưa có dữ liệu,\s*CSAT\s*=\s*Chưa có dữ liệu/gi,
    "Chưa có dữ liệu khảo sát mức độ giới thiệu (NPS) và mức độ hài lòng (CSAT)"
  );
  return s;
}
