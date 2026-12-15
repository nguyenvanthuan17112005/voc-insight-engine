import { ArrowRight, Cpu, Database, EyeOff, Globe, History, Quote, Server, WifiOff } from "lucide-react";
import { PublicPageFrame } from "@/components/landing/GridShell";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const ARCHITECTURE_FLOW = [
  {
    icon: Globe,
    title: "Trình duyệt",
    sub: "Giao diện nội bộ",
    desc: "Phân quyền 3 vai trò, gửi truy vấn và nhận dữ liệu đã che thông tin cá nhân.",
  },
  {
    icon: Server,
    title: "Máy chủ nội bộ",
    sub: "Thư viện chuẩn Python",
    desc: "Xử lý xác thực, kiểm tra đầu vào, che [PHONE]/[EMAIL]/[NAME] và đối chiếu số liệu.",
  },
  {
    icon: Database,
    title: "SQLite",
    sub: "Nguồn sự thật duy nhất",
    desc: "Lưu phản hồi gốc, nhãn đã duyệt, nhật ký thao tác và đếm thống kê xác định.",
  },
];

const VERIFICATION_POINTS = [
  { icon: WifiOff, text: "Không gửi dữ liệu khách hàng ra dịch vụ đám mây bên ngoài." },
  { icon: History, text: "Không tự động huấn luyện lại mô hình từ thao tác sửa nhãn." },
  { icon: Quote, text: "Giữ nguyên văn bản gốc để kiểm duyệt viên mở đối chiếu bất cứ lúc nào." },
  { icon: EyeOff, text: "Ẩn số liệu các nhóm dưới 5 khách hàng đối với vai trò phân tích." },
];

export function TechnologyPage({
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
        active="technology"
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
                Chạy trên máy chủ nội bộ, AI cục bộ
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--pub-text-secondary)] sm:text-lg">
                Hệ thống kết hợp máy chủ HTTP dùng thư viện chuẩn Python, kho dữ liệu SQLite và mô hình AI cục bộ giúp vận hành gọn nhẹ, minh bạch và dễ kiểm toán.
              </p>
            </div>
          </PublicPageFrame>
        </section>

        <section className="border-t border-[var(--pub-border)] bg-[var(--pub-surface-2)]">
          <PublicPageFrame className="px-5 py-14 sm:px-8 sm:py-20">
            {/* Simple Horizontal Architecture Flow: Trình duyệt -> Máy chủ nội bộ -> SQLite + AI cục bộ (Ollama) branch */}
            <div className="rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)] p-6 sm:p-8">
              <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between md:gap-4">
                {ARCHITECTURE_FLOW.map((node, idx) => {
                  const Icon = node.icon;
                  return (
                    <div key={node.title} className="flex flex-1 flex-col md:flex-row md:items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2.5">
                          <Icon className="h-5 w-5 shrink-0 text-[var(--pub-text)]" strokeWidth={1.75} aria-hidden="true" />
                          <h2 className="font-display text-lg font-semibold text-[var(--pub-text)]">
                            {node.title}
                          </h2>
                        </div>
                        <div className="mt-1 text-[13px] font-medium text-[var(--pub-accent)]">
                          {node.sub}
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--pub-text-secondary)]">
                          {node.desc}
                        </p>
                      </div>
                      {idx < ARCHITECTURE_FLOW.length - 1 && (
                        <div className="my-2 flex items-center justify-center md:mx-3 md:my-0 md:pt-1" aria-hidden="true">
                          <ArrowRight className="h-4 w-4 rotate-90 text-[var(--pub-text-muted)] md:rotate-0" strokeWidth={1.75} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Branch: AI cục bộ (Ollama) */}
              <div className="mt-6 border-t border-[var(--pub-border)] pt-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <Cpu className="mt-0.5 h-5 w-5 shrink-0 text-[var(--pub-text)]" strokeWidth={1.75} aria-hidden="true" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-display text-base font-semibold text-[var(--pub-text)]">
                          Nhánh AI cục bộ (Ollama)
                        </h3>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--pub-border)] bg-[var(--pub-surface-2)] px-2.5 py-0.5 text-[13px] font-medium text-[var(--pub-text-secondary)]">
                          <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          không gửi dữ liệu ra ngoài
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--pub-text-secondary)]">
                        Kết nối nội bộ tại 127.0.0.1 để gợi ý nhãn và trả lời tiếng&nbsp;Việt kèm mã trích dẫn, luôn qua bước kiểm tra khớp số liệu từ SQLite.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-10 border-t border-[var(--pub-border)] pt-8">
              <h2 className="font-display text-lg font-semibold text-[var(--pub-text)]">
                Chu trình kiểm định &amp; lưu vết
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {VERIFICATION_POINTS.map((point) => {
                  const PIcon = point.icon;
                  return (
                    <div key={point.text} className="flex items-start gap-2.5 text-sm text-[var(--pub-text-secondary)]">
                      <PIcon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pub-text)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>{point.text}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--pub-border)] pt-8">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--pub-text)]">
                  Bắt đầu làm việc trên Hệ thống Song Nhật
                </h2>
                <p className="mt-1 text-base text-[var(--pub-text-secondary)]">
                  Đăng nhập để kiểm tra quy trình phân loại, che thông tin và Trợ lý AI cục bộ.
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
        active="technology"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
