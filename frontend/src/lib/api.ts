import type { RoleType, ViewType } from "@/types/voc";
import { VI_VN } from "@/locales/vi-VN";
import { CHANNEL_LABEL, label } from "@/lib/labels";

export const THEME_LABELS: Record<string, string> = {
  response_time: "Thời gian phản hồi",
  quotation_clarity: "Độ rõ ràng báo giá",
  delivery_communication: "Trao đổi giao hàng & tiến độ",
  product_documentation: "Tài liệu kỹ thuật sản phẩm",
  service_coordination: "Điều phối dịch vụ & kỹ thuật",
  reported_product_concern: "Phản ánh về sản phẩm / thiết bị",
  spam: "Tin rác / không liên quan",
};

export function displayOrUnknown(val?: string | null): string {
  const s = String(val || "").trim();
  if (!s || s.toLowerCase() === "unknown") return "Chưa rõ";
  return s;
}

export const CHANNEL_LABELS_VI: Record<string, string> = CHANNEL_LABEL;

export function channelLabelVi(ch?: string | null): string {
  const s = String(ch || "").trim();
  if (!s || s.toLowerCase() === "unknown") return "Chưa rõ";
  return label(CHANNEL_LABEL, s);
}

export const QUARANTINE_REASON_VI: Record<string, string> = {
  oversized_text: "Văn bản vượt giới hạn ký tự",
  empty_text_no_rating: "Thiếu nội dung và điểm đánh giá",
  missing_required_field: "Thiếu trường dữ liệu bắt buộc",
  invalid_schema: "Sai cấu trúc cột",
  duplicate_record: "Bản ghi trùng lặp",
};

export function quarantineReasonVi(code?: string | null): string {
  const s = String(code || "").trim();
  if (!s) return "Không hợp lệ";
  return QUARANTINE_REASON_VI[s] || s;
}

export const AUDIT_ACTION_VI: Record<string, string> = {
  "auth.login": "Đăng nhập thành công",
  "auth.demo_login": "Đăng nhập nhanh (tài khoản mẫu)",
  "auth.login_failed": "Đăng nhập thất bại",
  "auth.demo_login_failed": "Đăng nhập mẫu thất bại",
  "auth.logout": "Đăng xuất",
  "auth.revoke_user": "Thu hồi tài khoản",
  "auth.reactivate_user": "Kích hoạt lại tài khoản",
  "auth.create_user": "Tạo tài khoản",
  "copilot.ask": "Hỏi trợ lý AI",
  "copilot.query": "Truy vấn trợ lý AI",
  "review.decision": "Kiểm duyệt nhãn",
  "review.approve": "Phê duyệt nhãn",
  "review.edit": "Điều chỉnh nhãn",
  "review.reject": "Từ chối nhãn",
  "report.generate": "Tạo báo cáo",
  "report.status": "Cập nhật trạng thái báo cáo",
  "report.transition": "Chuyển trạng thái báo cáo",
  "report.export": "Xuất tệp báo cáo",
  "intake.csv": "Nhập tệp CSV",
  "intake.ingest": "Nhập dữ liệu",
  "intake.single": "Nhập phản hồi lẻ",
  "sim.inject": "Tạo dữ liệu giả",
  "sim.delete": "Xóa dữ liệu giả",
  "sim.generate_bank": "AI viết câu cho dữ liệu giả",
  "action.create": "Tạo đề xuất hành động",
  "action.update": "Cập nhật hành động",
  "action.status": "Cập nhật hành động",
  "report.create": "Tạo báo cáo",
  "intake.google_sheet": "Nhập từ Google Sheet",
  "intake.load_sample": "Nạp dữ liệu mẫu",
  "intake.public_single": "Nhập phản hồi lẻ",
  "intake.webhook": "Nhận dữ liệu tự động",
  "data.tombstone": "Xóa dữ liệu theo yêu cầu",
  "ai.config_save": "Đổi cấu hình AI",
  "ai.local_model_toggle": "Bật hoặc tắt mô hình AI",
  "ai.local_model_retrain": "Huấn luyện lại mô hình AI",
};

export function auditActionVi(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "—";
  const parts = s.split(/\s+/);
  const code = parts[0];
  let actionLabel = AUDIT_ACTION_VI[code];
  if (!actionLabel) {
    if (code.startsWith("auth.")) actionLabel = "Thao tác tài khoản";
    else if (code.startsWith("review.")) actionLabel = "Kiểm duyệt nhãn";
    else if (code.startsWith("report.")) actionLabel = "Thao tác báo cáo";
    else if (code.startsWith("copilot.")) actionLabel = "Hỏi trợ lý AI";
    else if (code.startsWith("intake.")) actionLabel = "Nhập dữ liệu";
    else if (code.startsWith("action.")) actionLabel = "Cập nhật hành động";
    else actionLabel = "Thao tác hệ thống";
  }
  if (parts.length > 1) {
    const rest = parts.slice(1).join(" ");
    if (rest.includes("'approved'") || rest.includes("approved")) return `${actionLabel} (Đã duyệt)`;
    if (rest.includes("'under_review'") || rest.includes("under_review")) return `${actionLabel} (Đang kiểm duyệt)`;
    if (rest.includes("'rejected'") || rest.includes("rejected")) return `${actionLabel} (Đã từ chối)`;
    return actionLabel;
  }
  return actionLabel;
}

export function formatDateTimeVn(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "—";
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return s;
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("day")}/${get("month")}/${get("year")} · ${get("hour")}:${get("minute")}`;
}

export const VIEW_TITLES: Record<ViewType, string> = {
  ...VI_VN.nav,
};

export function formatKw(
  kw: Array<string | { keyword?: string; rule_id?: string; group?: string }> | string | undefined
): string {
  if (Array.isArray(kw)) {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of kw) {
      const val = typeof item === "string" ? item.trim() : String(item?.keyword || "").trim();
      if (val && !seen.has(val)) {
        seen.add(val);
        out.push(val);
      }
    }
    return out.join(", ");
  }
  return String(kw || "").trim();
}

export function sentVariant(s: string): "positive" | "negative" | "mixed" | "neutral" {
  if (s === "positive" || s === "negative" || s === "mixed") return s;
  return "neutral";
}

const tokenCache: Partial<Record<RoleType, string>> = {};
const tokenPending: Partial<Record<RoleType, Promise<string | null>>> = {};
const SESSION_KEY = "songnhat_voc_session";

export interface VocSession {
  role: RoleType;
  username: string;
  display_name?: string;
  token?: string;
}

export type SessionRestoreResult =
  | { status: "authenticated"; session: VocSession }
  | { status: "unauthenticated"; expired: boolean }
  | { status: "network_error"; message: string };

export function getSessionAuth(): VocSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VocSession;
    return parsed && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

export function setSessionAuth(session: VocSession): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearSessionAuth(): void {
  for (const key of Object.keys(tokenCache) as RoleType[]) {
    delete tokenCache[key];
  }
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export async function restoreSession(): Promise<SessionRestoreResult> {
  const stored = getSessionAuth();
  const headers: Record<string, string> = {};
  if (stored?.token) {
    headers["Authorization"] = `Bearer ${stored.token}`;
  }
  try {
    const res = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
      headers,
    });
    if (res.status === 401) {
      clearSessionAuth();
      return { status: "unauthenticated", expired: Boolean(stored) };
    }
    if (!res.ok) {
      return {
        status: "network_error",
        message: "Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra kết nối và thử lại.",
      };
    }
    const data = await res.json().catch(() => null);
    if (!data || typeof data.role !== "string" || typeof data.username !== "string") {
      clearSessionAuth();
      return { status: "unauthenticated", expired: Boolean(stored) };
    }
    const session: VocSession = {
      role: data.role as RoleType,
      username: String(data.username),
      display_name: typeof data.display_name === "string" ? data.display_name : undefined,
      token: stored?.token,
    };
    if (session.token) {
      tokenCache[session.role] = session.token;
    }
    setSessionAuth(session);
    return { status: "authenticated", session };
  } catch {
    return {
      status: "network_error",
      message: "Không thể kết nối máy chủ xác thực. Vui lòng kiểm tra kết nối và thử lại.",
    };
  }
}

export async function logoutSession(): Promise<void> {
  const stored = getSessionAuth();
  const headers: Record<string, string> = {};
  if (stored?.token) {
    headers["Authorization"] = `Bearer ${stored.token}`;
  }
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers,
    });
  } catch {
    // clear local session even if server is unreachable
  } finally {
    clearSessionAuth();
  }
}

export async function fetchDemoAccountsEnabled(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/demo-accounts", {
      method: "GET",
      credentials: "include",
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data?.enabled);
  } catch {
    return false;
  }
}

export async function loginWithCredentials(username: string, password: string): Promise<VocSession> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 || res.status === 502 || res.status === 503) {
    throw new Error("Dịch vụ xác thực (/api/auth/login) chưa sẵn sàng trên máy chủ hiện tại.");
  }
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || "Tên đăng nhập hoặc mật khẩu không hợp lệ.");
  }
  if (typeof data.token !== "string" || !data.token || typeof data.role !== "string") {
    throw new Error("Phản hồi xác thực từ máy chủ không hợp lệ.");
  }
  const session: VocSession = {
    role: data.role as RoleType,
    username: String(data.username || username.trim()),
    display_name: typeof data.display_name === "string" ? data.display_name : undefined,
    token: data.token,
  };
  tokenCache[session.role] = session.token;
  setSessionAuth(session);
  return session;
}

export async function loginWithDemoAccount(username: string): Promise<VocSession> {
  const res = await fetch("/api/auth/demo-login", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: username.trim() }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404) {
    throw new Error("Đăng nhập nhanh (Demo) không khả dụng trong môi trường hiện tại.");
  }
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || "Không thể đăng nhập bằng tài khoản demo.");
  }
  if (typeof data.token !== "string" || !data.token || typeof data.role !== "string") {
    throw new Error("Phản hồi xác thực từ máy chủ không hợp lệ.");
  }
  const session: VocSession = {
    role: data.role as RoleType,
    username: String(data.username || username.trim()),
    display_name: typeof data.display_name === "string" ? data.display_name : undefined,
    token: data.token,
  };
  tokenCache[session.role] = session.token;
  setSessionAuth(session);
  return session;
}

export async function ensureAuthToken(role: RoleType): Promise<string | null> {
  const sess = getSessionAuth();
  if (sess?.token && sess.role === role) return sess.token;
  if (tokenCache[role]) return tokenCache[role]!;
  return null;
}

export async function apiRequest<T = any>(
  url: string,
  role: RoleType,
  opts: RequestInit = {}
): Promise<T> {
  const token = await ensureAuthToken(role);
  const headers: Record<string, string> = {
    ...(opts.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(url, { credentials: "include", ...opts, headers });
  if (res.status === 401) {
    clearSessionAuth();
    window.dispatchEvent(new CustomEvent("voc:session-expired"));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
  }
  return data as T;
}

export async function downloadAuthorizedFile(
  url: string,
  role: RoleType,
  fallbackFilename: string
): Promise<void> {
  const token = await ensureAuthToken(role);
  const headers: Record<string, string> = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(url, { credentials: "include", headers });
  if (!res.ok) {
    throw new Error(`Không thể tải xuống (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}
