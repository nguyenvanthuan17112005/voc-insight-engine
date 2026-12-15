import { PublicPageFrame } from "@/components/landing/GridShell";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const BOUNDARIES = [
  "Không xử lý âm thanh hoặc cuộc gọi trực tiếp ngoài các tệp CSV đã kiểm định.",
  "Không tự động gửi tin nhắn hoặc phản hồi ra bên ngoài tới khách hàng.",
  "Không tự động ghi ngược vào hệ thống bán hàng; chỉ quản lý Sổ theo dõi hành động khắc phục nội bộ.",
  "Chỉ ghi nhận chủ đề và phản ánh được nêu, không tự kết luận nguyên nhân gốc.",
  "Không đưa ra tư vấn kỹ thuật thiết bị tự động thay kỹ sư.",
  "Không dùng cảm xúc phản hồi để chấm điểm KPI cá nhân nhân viên.",
];

export function AboutPage({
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
        active="about"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        <section className="bg-[var(--pub-bg)]">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-20">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-12">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--pub-text)] [text-wrap:balance] sm:text-5xl sm:leading-[1.1]">
                  Hệ thống phân tích phản&nbsp;hồi khách hàng của Song Nhật
                </h1>
              </div>

              <div className="space-y-4 text-base leading-relaxed text-[var(--pub-text-secondary)]">
                <p>
                  Công cụ phân tích phản&nbsp;hồi khách hàng Song Nhật (AI-12) được xây dựng để giải quyết bài toán thực tế của doanh nghiệp: phản&nbsp;hồi nằm rải rác ở nhiều kênh văn bản (phiếu dịch vụ, thư trao đổi, khảo sát sau dịch vụ, ghi chú hiện trường) và cần được tổng hợp trung thực.
                </p>
                <p>
                  Thay vì để AI tự tạo báo cáo thiếu căn cứ, hệ thống đặt nhân viên duyệt ở trung tâm, giữ nguyên dữ liệu gốc và đảm bảo mọi chỉ số đều kiểm chứng được.
                </p>
              </div>
            </div>
          </PublicPageFrame>
        </section>

        <section className="border-t border-[var(--pub-border)] bg-[var(--pub-surface-2)]">
          <PublicPageFrame className="px-5 py-14 sm:px-8 sm:py-20">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--pub-text)]">
              Nguyên tắc tuân thủ &amp; giới hạn phạm vi
            </h2>

            <ol className="mt-6 grid grid-cols-1 gap-x-12 md:grid-cols-2">
              {BOUNDARIES.map((text, idx) => (
                <li
                  key={text}
                  className="flex items-start gap-3.5 border-b border-[var(--pub-border)] py-5"
                >
                  <span className="mt-0.5 font-mono text-[13px] font-semibold text-[var(--pub-accent)]">
                    0{idx + 1}
                  </span>
                  <p className="text-base leading-relaxed text-[var(--pub-text-secondary)]">
                    {text}
                  </p>
                </li>
              ))}
            </ol>

            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--pub-border)] pt-8">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--pub-text)]">
                  Bắt đầu làm việc trên Hệ thống Song Nhật
                </h2>
                <p className="mt-1 text-base text-[var(--pub-text-secondary)]">
                  Đăng nhập để xem Tổng quan, kiểm duyệt hàng đợi nhân sự hoặc thử nghiệm Trợ lý AI.
                </p>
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
        active="about"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
