import { PublicPageFrame, SectionPill } from "@/components/landing/GridShell";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";
import { StickyArchitectureSection } from "@/components/landing/StickyArchitectureSection";

const PLATFORM_HIGHLIGHTS = [
  {
    title: "Khối lượng rõ ràng",
    desc: "Không gộp nhầm đơn vị đếm giữa Phản hồi, Vụ việc và Khách hàng.",
  },
  {
    title: "Ẩn danh trước khi đọc",
    desc: "Số điện thoại và email được thay thế bằng [PHONE] và [EMAIL] trước khi AI xử lý.",
  },
  {
    title: "Truy vết nguyên văn",
    desc: "Mỗi kết luận và báo cáo đều gắn kèm mã bản ghi gốc để kiểm duyệt viên đối chiếu.",
  },
];

export function PlatformPage({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: {
  onNavigate: (r: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}) {
  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#1C1D1F]">
      <PublicHeader
        active="platform"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        <section className="bg-white">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-20">
            <SectionPill>Nền tảng · Kiến trúc 5 tầng xác định</SectionPill>
            <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-[-0.02em] sm:text-5xl sm:leading-[1.1]">
              <span className="text-[#1C1D1F]">Tách biệt AI ngữ nghĩa </span>
              <span className="text-[#6E717A]">khỏi lớp đếm số liệu</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#5A5D65] sm:text-lg">
              Nền tảng Song Nhật được thiết kế để AI chỉ làm nhiệm vụ đọc hiểu tiếng Việt và gợi ý minh chứng, còn toàn bộ thống kê vận hành đều được tính xác định từ cơ sở dữ liệu.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onEnterWorkspace}
                className="cursor-pointer rounded-lg bg-[#1C1D1F] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#323438]"
              >
                Vào hệ thống →
              </button>
              <button
                type="button"
                onClick={() => onNavigate("features")}
                className="cursor-pointer rounded-lg border border-[#E8E8EA] bg-white px-5 py-2.5 text-sm font-medium text-[#1C1D1F] transition hover:bg-[#FAFAFA]"
              >
                Xem Tính năng chi tiết
              </button>
            </div>
          </PublicPageFrame>
        </section>

        <StickyArchitectureSection onOpenTechnology={() => onNavigate("technology")} />

        <section className="border-t border-[#E8E8EA] bg-[#FAFAFA]">
          <PublicPageFrame className="px-5 py-14 sm:px-8">
            <div className="grid grid-cols-1 divide-y divide-[#E8E8EA] overflow-hidden rounded-xl border border-[#E8E8EA] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
              {PLATFORM_HIGHLIGHTS.map((item) => (
                <div key={item.title} className="p-6">
                  <h2 className="text-base font-semibold text-[#1C1D1F]">{item.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#5A5D65]">{item.desc}</p>
                </div>
              ))}
            </div>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="platform"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
