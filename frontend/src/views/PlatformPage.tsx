import { PublicPageFrame } from "@/components/landing/GridShell";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";
import { StickyArchitectureSection } from "@/components/landing/StickyArchitectureSection";

const PLATFORM_HIGHLIGHTS = [
  {
    title: "Khối lượng rõ ràng",
    desc: "Không gộp nhầm đơn vị đếm giữa Phản hồi, Vụ việc và Khách hàng.",
  },
  {
    title: "Ẩn danh trước khi đọc",
    desc: "Số điện thoại, email và tên chữ ký được thay thế bằng [PHONE], [EMAIL] và [NAME] trước khi AI xử lý.",
  },
  {
    title: "Truy vết nguyên văn",
    desc: "Mỗi kết luận và báo cáo đều gắn kèm mã bản ghi gốc để kiểm duyệt viên đối chiếu.",
  },
];

export function PlatformPage({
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
        active="platform"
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
                AI gắn nhãn, con số do hệ thống đếm
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--pub-text-secondary)] sm:text-lg">
                Nền tảng Song Nhật tách riêng phần đọc hiểu tiếng&nbsp;Việt của AI khỏi lớp thống kê: AI chỉ gợi ý nhãn và minh chứng, còn toàn bộ con số vận hành đều đếm trực tiếp từ cơ sở dữ liệu.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="min-h-11 cursor-pointer rounded-lg bg-[var(--pub-accent)] px-5 py-2.5 text-sm font-medium text-[var(--pub-accent-ink)] transition hover:bg-[var(--pub-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] focus-visible:ring-offset-2 md:min-h-0"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("features")}
                  className="min-h-11 cursor-pointer rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] px-5 py-2.5 text-sm font-medium text-[var(--pub-text)] transition hover:bg-[var(--pub-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0"
                >
                  Xem Tính năng chi tiết
                </button>
              </div>
            </div>
          </PublicPageFrame>
        </section>

        <StickyArchitectureSection onOpenTechnology={() => onNavigate("technology")} />

        <section className="border-t border-[var(--pub-border)] bg-[var(--pub-surface-2)]">
          <PublicPageFrame className="px-5 py-14 sm:px-8">
            <div className="grid grid-cols-1 divide-y divide-[var(--pub-border)] overflow-hidden rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)] md:grid-cols-3 md:divide-x md:divide-y-0">
              {PLATFORM_HIGHLIGHTS.map((item) => (
                <div key={item.title} className="p-6">
                  <h2 className="font-display text-base font-semibold text-[var(--pub-text)]">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--pub-text-secondary)]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="platform"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
