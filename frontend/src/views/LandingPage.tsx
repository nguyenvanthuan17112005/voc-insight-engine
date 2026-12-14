import { useEffect } from "react";
import Lenis from "lenis";
import { useReducedMotion } from "motion/react";
import { ClipboardList, Mail, Wrench } from "lucide-react";
import { DarkPrinciplesBand } from "@/components/landing/DarkPrinciplesBand";
import { PublicPageFrame, RevealSection, SectionPill } from "@/components/landing/GridShell";
import { ProblemScatterStage } from "@/components/landing/ProblemScatterStage";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";
import { StickyArchitectureSection } from "@/components/landing/StickyArchitectureSection";
import { VocStoryStage } from "@/components/landing/VocStoryStage";
import { TOPIC_BASE_COUNTS } from "@/data/landingSample";

const THREE_SOURCES = [
  {
    icon: Mail,
    title: "Email",
    desc: "Thư trao đổi kỹ thuật, báo giá và phản hồi sau bán hàng.",
  },
  {
    icon: ClipboardList,
    title: "Khảo sát NPS/CSAT",
    desc: "Khảo sát hài lòng sau nghiệm thu và bảo trì định kỳ.",
  },
  {
    icon: Wrench,
    title: "Phiếu dịch vụ",
    desc: "Ghi nhận hiện trường khi lắp đặt và xử lý sự cố thiết bị.",
  },
];

const TECH_CELLS = [
  {
    title: "Chạy nội bộ",
    desc: "Máy chủ Python chuẩn (stdlib) chạy trực tiếp trong hạ tầng nội bộ.",
  },
  {
    title: "AI cục bộ",
    desc: "Mô hình cục bộ đọc hiểu tiếng Việt, không gửi dữ liệu ra API ngoài.",
  },
  {
    title: "SQLite xác định",
    desc: "Mọi số liệu đều tính trực tiếp bằng truy vấn cơ sở dữ liệu.",
  },
  {
    title: "3 vai trò phân quyền",
    desc: "Quản trị viên, Kiểm duyệt viên và Phân tích viên tách quyền rõ ràng.",
  },
  {
    title: "Nhật ký kiểm toán",
    desc: "Lưu vết người thực hiện, thời điểm và lý do cho từng lần duyệt.",
  },
];

export function LandingPage({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: {
  onNavigate: (r: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}) {
  const reduced = Boolean(useReducedMotion());

  useEffect(() => {
    if (reduced || typeof window === "undefined") return;
    const lenis = new Lenis({ duration: 0.9, smoothWheel: true });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);
    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [reduced]);

  const scrollToPipeline = () => {
    document.getElementById("pipeline-section")?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#1C1D1F] selection:bg-[#EEF2FF] selection:text-[#3B5BDB]">
      <PublicHeader
        active="landing"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        {/* 3. HERO — Centered pill, two-tone h1, description, 2 buttons, VocStoryStage window */}
        <section className="bg-white">
          <PublicPageFrame className="px-5 pt-16 pb-16 sm:px-8 sm:pt-20 sm:pb-24">
            <div className="mx-auto max-w-3xl text-center">
              <SectionPill>Song Nhật · Phân tích phản hồi khách hàng</SectionPill>

              <h1 className="mt-5 text-4xl font-semibold tracking-[-0.02em] sm:text-5xl lg:text-[60px] lg:leading-[1.06]">
                <span className="text-[#1C1D1F]">Tiếng nói khách hàng. </span>
                <span className="text-[#6E717A]">Sự thật có kiểm chứng.</span>
              </h1>

              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#5A5D65] sm:text-lg">
                Chuyển hóa phản hồi đa kênh từ khảo sát, email và phiếu hỗ trợ thành chủ đề, cảm xúc, cảnh báo ưu tiên và bằng chứng nguyên văn.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="cursor-pointer rounded-lg bg-[#1C1D1F] px-5 py-2.5 text-sm font-medium text-white transition duration-150 hover:bg-[#323438] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] focus-visible:ring-offset-2"
                >
                  Vào hệ thống →
                </button>
                <button
                  type="button"
                  onClick={scrollToPipeline}
                  className="cursor-pointer rounded-lg border border-[#E8E8EA] bg-white px-5 py-2.5 text-sm font-medium text-[#1C1D1F] transition duration-150 hover:bg-[#FAFAFA] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                >
                  Xem kiến trúc 5 tầng
                </button>
              </div>
            </div>

            <div className="mt-12 sm:mt-14">
              <VocStoryStage />
            </div>
          </PublicPageFrame>
        </section>

        {/* 4. 2-ROW FINE GRID: Row 1 (3 sources), Row 2 (6 fixed themes) */}
        <section className="border-t border-[#E8E8EA] bg-[#FAFAFA]">
          <PublicPageFrame>
            {/* Row 1: 3 Sources */}
            <div className="grid grid-cols-1 divide-y divide-[#E8E8EA] md:grid-cols-3 md:divide-x md:divide-y-0">
              {THREE_SOURCES.map((src) => {
                const Icon = src.icon;
                return (
                  <div key={src.title} className="p-6 sm:p-7">
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-[#3B5BDB]" />
                      <h2 className="text-base font-semibold text-[#1C1D1F]">
                        {src.title}
                      </h2>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#5A5D65]">
                      {src.desc}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Row 2: 6 Fixed Themes */}
            <div className="grid grid-cols-2 divide-x divide-y divide-[#E8E8EA] border-t border-[#E8E8EA] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
              {TOPIC_BASE_COUNTS.map((topic, idx) => (
                <div key={topic.id} className="bg-white p-4 sm:p-5">
                  <div className="text-[12px] font-medium text-[#5A5D65]">
                    Chủ đề 0{idx + 1}
                  </div>
                  <div className="mt-1 text-sm font-medium text-[#1C1D1F]">
                    {topic.label}
                  </div>
                </div>
              ))}
            </div>
          </PublicPageFrame>
        </section>

        {/* 5. PROBLEM SECTION */}
        <section className="border-t border-[#E8E8EA] bg-white">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-24">
            <RevealSection>
              <div className="max-w-3xl">
                <SectionPill>Vấn đề</SectionPill>
                <h2 className="mt-4 text-3xl font-semibold tracking-[-0.02em] sm:text-[42px] sm:leading-[1.12]">
                  <span className="text-[#1C1D1F]">Tín hiệu rủi ro không biến mất. </span>
                  <span className="text-[#6E717A]">Chúng chỉ nằm rải rác.</span>
                </h2>
                <p className="mt-4 text-base leading-relaxed text-[#5A5D65]">
                  Khi phản hồi nằm rời rạc giữa Email, Khảo sát và Phiếu hỗ trợ, sự cố lặp lại rất dễ bị bỏ sót cho tới khi ảnh hưởng đến khách hàng lớn.
                </p>
              </div>

              <ProblemScatterStage />
            </RevealSection>
          </PublicPageFrame>
        </section>

        {/* 6. STICKY 5-LAYER ARCHITECTURE SECTION */}
        <StickyArchitectureSection onOpenTechnology={() => onNavigate("technology")} />

        {/* 7. DARK BAND WITH GRADIENT SVG ARC */}
        <DarkPrinciplesBand />

        {/* 8. COMPACT TECHNOLOGY GRID SECTION */}
        <section className="border-t border-[#E8E8EA] bg-[#FAFAFA]">
          <PublicPageFrame className="px-5 py-16 sm:px-8 sm:py-24">
            <RevealSection>
              <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <SectionPill tone="neutral">Công nghệ</SectionPill>
                  <h2 className="mt-4 text-3xl font-semibold tracking-[-0.02em] sm:text-[40px] sm:leading-[1.12]">
                    <span className="text-[#1C1D1F]">Hạ tầng tách lớp ổn định. </span>
                    <span className="text-[#6E717A]">Vận hành hoàn toàn nội bộ.</span>
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("technology")}
                  className="cursor-pointer self-start rounded-lg border border-[#E8E8EA] bg-white px-4 py-2 text-sm font-medium text-[#1C1D1F] transition duration-150 hover:bg-[#FAFAFA]"
                >
                  Tìm hiểu kiến trúc →
                </button>
              </div>

              <div className="grid grid-cols-1 divide-y divide-[#E8E8EA] overflow-hidden rounded-xl border border-[#E8E8EA] bg-white sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
                {TECH_CELLS.map((cell) => (
                  <div key={cell.title} className="p-5 sm:p-6">
                    <h3 className="text-base font-semibold text-[#1C1D1F]">
                      {cell.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#5A5D65]">
                      {cell.desc}
                    </p>
                  </div>
                ))}
              </div>
            </RevealSection>
          </PublicPageFrame>
        </section>

        {/* 9. CENTERED FINAL CTA */}
        <section className="border-t border-[#E8E8EA] bg-white">
          <PublicPageFrame className="px-5 py-20 text-center sm:px-8 sm:py-28">
            <RevealSection>
              <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-[-0.02em] sm:text-[44px] sm:leading-[1.12]">
                <span className="text-[#1C1D1F]">Bắt đầu lắng nghe </span>
                <span className="text-[#6E717A]">chính xác hơn.</span>
              </h2>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="cursor-pointer rounded-lg bg-[#1C1D1F] px-6 py-3 text-sm font-medium text-white transition duration-150 hover:bg-[#323438] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                >
                  Vào hệ thống →
                </button>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="cursor-pointer rounded-lg border border-[#E8E8EA] bg-white px-6 py-3 text-sm font-medium text-[#1C1D1F] transition duration-150 hover:bg-[#FAFAFA] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                >
                  Đăng nhập
                </button>
              </div>
            </RevealSection>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="landing"
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
