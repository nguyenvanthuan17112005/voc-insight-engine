import {
  Calculator,
  ClipboardList,
  EyeOff,
  ListChecks,
  MessageSquareText,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { PublicPageFrame } from "@/components/landing/GridShell";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const MODULES = [
  {
    icon: Calculator,
    title: "Tổng quan & Đo lường",
    desc: "Theo dõi số phản hồi hợp lệ, số vụ việc và khách hàng định danh trên các biểu đồ phân tách rõ theo chủ đề và cảm xúc.",
    detail: "6 chủ đề vận hành cố định · Tính theo kỳ & phân bổ cảm xúc",
  },
  {
    icon: UserCheck,
    title: "Kiểm duyệt AI (nhân viên duyệt)",
    desc: "Mỗi gợi ý phân loại của AI đều kèm bằng chứng từ câu gốc. Kiểm duyệt viên chấp nhận, chỉnh sửa nhãn hoặc từ chối kèm lý do.",
    detail: "Lưu lịch sử sửa nhãn & nhật ký · Đặt cờ ưu tiên cho sự cố thiết bị",
  },
  {
    icon: MessageSquareText,
    title: "Trợ lý phân tích AI có kiểm chứng",
    desc: "Hỏi đáp bằng tiếng Việt tự nhiên ngay trên dữ liệu phản hồi. Mọi con số trả về đều qua kiểm tra khớp với cơ sở dữ liệu.",
    detail: "Gắn kèm mã trích dẫn bản ghi gốc · Hoạt động cục bộ, không gọi API ngoài",
  },
  {
    icon: ClipboardList,
    title: "Tiếp nhận CSV & Khu cách ly lỗi",
    desc: "Kiểm tra cấu trúc, mã bản ghi và ngày phát sinh khi nhập tệp mới. Bản ghi thiếu trường được cách ly để xử lý riêng.",
    detail: "Phát hiện trùng lặp & thiếu trường · Không làm sai lệch thống kê tổng",
  },
  {
    icon: ListChecks,
    title: "Báo cáo điều hành & Sổ hành động",
    desc: "Tổng hợp báo cáo định kỳ phân tách sự kiện quan sát, phản ánh khách hàng và giả thuyết nội bộ; quản lý đầu việc khắc phục.",
    detail: "Quy trình duyệt báo cáo rõ ràng · Tự đánh dấu báo cáo cũ khi dữ liệu đổi",
  },
  {
    icon: EyeOff,
    title: "Phân quyền & Che thông tin cá nhân",
    desc: "Tự động che số điện thoại, email trước khi đưa vào phân tích. Phân quyền theo 3 vai trò ngay tại máy chủ.",
    detail: "Ẩn số liệu nhóm dưới 5 khách hàng · Quản trị viên, Kiểm duyệt viên, Phân tích viên",
  },
];

export function FeaturesPage({
  dark,
  onToggleDark,
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: {
  dark?: boolean;
  onToggleDark?: () => void;
  onNavigate: (r: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}) {
  return (
    <div className="pub-theme-root min-h-screen overflow-x-clip bg-[var(--pub-bg)] text-[var(--pub-text)]">
      <PublicHeader
        active="features"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        <section className="bg-[var(--pub-bg)]">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-20">
            <div className="mx-auto max-w-3xl text-center">
              <h1 className="font-display mx-auto max-w-3xl text-3xl font-semibold tracking-[-0.02em] text-[var(--pub-text)] [text-wrap:balance] sm:text-5xl sm:leading-[1.1]">
                Các màn hình nhân viên dùng để phân tích và kiểm duyệt
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--pub-text-secondary)] sm:text-lg">
                Mỗi tính năng được thiết kế xoay quanh thao tác thực tế của đội ngũ CSKH, Kỹ thuật và Quản lý chất lượng — đọc nhanh, lọc chuẩn, đối chiếu minh chứng và ra quyết định nội bộ.
              </p>
            </div>
          </PublicPageFrame>
        </section>

        <section className="border-t border-[var(--pub-border)] bg-[var(--pub-surface-2)]">
          <PublicPageFrame className="px-5 py-14 sm:px-8 sm:py-20">
            <div className="grid grid-cols-1 gap-x-12 md:grid-cols-2">
              {MODULES.map((m) => {
                const Icon = m.icon;
                return (
                  <article
                    key={m.title}
                    className="border-b border-[var(--pub-border)] py-6"
                  >
                    <div className="flex items-start gap-3.5">
                      <Icon
                        className="mt-0.5 h-5 w-5 shrink-0 text-[var(--pub-text)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <div>
                        <h2 className="font-display text-lg font-semibold text-[var(--pub-text)]">
                          {m.title}
                        </h2>
                        <p className="mt-2 text-base leading-relaxed text-[var(--pub-text-secondary)]">
                          {m.desc}
                        </p>
                        <p className="mt-2 text-[13px] text-[var(--pub-text-secondary)]">
                          {m.detail}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-[var(--pub-border)] pt-8 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--pub-text)]" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-base font-medium text-[var(--pub-text)]">
                  Phân quyền 3 vai trò: Quản trị viên · Kiểm duyệt viên · Phân tích viên
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenLogin}
                className="min-h-11 cursor-pointer rounded-lg bg-[var(--pub-accent)] px-5 py-2.5 text-sm font-medium text-[var(--pub-accent-ink)] transition hover:bg-[var(--pub-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] focus-visible:ring-offset-2 md:min-h-0"
              >
                Đăng nhập
              </button>
            </div>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="features"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
