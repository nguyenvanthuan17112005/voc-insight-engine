import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import { motion, useReducedMotion } from "motion/react";
import { FinaleWaveLine } from "@/components/landing/FinaleWaveLine";
import { IsometricArchitectureVisual } from "@/components/landing/IsometricArchitectureVisual";
import {
  ClipRevealLine,
  MagneticButton,
  SIGNATURE_EASE,
} from "@/components/landing/MotionPrimitives";
import { PillarsDemoSection } from "@/components/landing/PillarsDemoSection";
import { ProblemScatterStage } from "@/components/landing/ProblemScatterStage";
import { ProductGuidedShowcase } from "@/components/landing/ProductGuidedShowcase";
import {
  PublicFooter,
  PublicHeader,
  type PublicRoute,
} from "@/components/landing/PublicNav";
import { VocParticleField } from "@/components/landing/VocParticleField";
import { VocStoryStage } from "@/components/landing/VocStoryStage";

interface LandingPageProps {
  onNavigate: (route: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}

const CHAPTERS = [
  { id: "hero-section", code: "01", label: "Tổng quan" },
  { id: "problem-section", code: "02", label: "Bài toán" },
  { id: "showcase-section", code: "03", label: "Sản phẩm" },
  { id: "pipeline-section", code: "04", label: "Kiến trúc" },
  { id: "pillars-section", code: "05", label: "Chuẩn mực" },
  { id: "finale-section", code: "06", label: "Bắt đầu" },
] as const;

export function LandingPage({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: LandingPageProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const [activeChapter, setActiveChapter] = useState<string>("hero-section");
  const pageRef = useRef<HTMLDivElement | null>(null);

  // Lenis smooth scroll strictly scoped to LandingPage
  useEffect(() => {
    if (reducedMotion) return;
    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
    });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [reducedMotion]);

  useEffect(() => {
    const updateActive = () => {
      const viewCenter = window.scrollY + window.innerHeight * 0.45;
      let current: string = CHAPTERS[0].id;
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top + window.scrollY;
        if (viewCenter >= top) {
          current = ch.id;
        }
      }
      setActiveChapter(current);
    };
    updateActive();
    window.addEventListener("scroll", updateActive, { passive: true });
    return () => window.removeEventListener("scroll", updateActive);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    }
  };

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen bg-[#030504] text-zinc-100 selection:bg-emerald-500/30 selection:text-emerald-200"
    >
      <div className="relative z-10">
        <PublicHeader
          active="landing"
          onNavigate={onNavigate}
          onOpenLogin={onOpenLogin}
          onEnterWorkspace={onEnterWorkspace}
        />

        {/* Desktop Right-Edge Chapter Rail (labels >= 12px) */}
        <aside
          aria-label="Mục lục cuộn trang"
          className="fixed top-1/2 right-4 z-40 hidden -translate-y-1/2 flex-col items-end gap-3 xl:flex"
        >
          {CHAPTERS.map((ch) => {
            const isActive = activeChapter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => scrollToSection(ch.id)}
                aria-current={isActive ? "true" : undefined}
                className="group flex cursor-pointer items-center gap-2.5 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <span
                  className={`font-mono text-xs uppercase tracking-wider transition-all ${
                    isActive
                      ? "font-bold text-emerald-300 opacity-100"
                      : "text-zinc-400 opacity-60 group-hover:text-zinc-100 group-hover:opacity-100"
                  }`}
                >
                  {ch.label}
                </span>
                <span
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    isActive
                      ? "w-7 bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.6)]"
                      : "w-2.5 bg-zinc-600 group-hover:w-4 group-hover:bg-zinc-300"
                  }`}
                />
              </button>
            );
          })}
        </aside>

        <main className="relative overflow-x-clip xl:pr-32 2xl:pr-6">
          {/* =====================================================
              1. HERO — "Tiếng nói khách hàng. Sự thật có kiểm chứng."
             ===================================================== */}
          <section
            id="hero-section"
            className="relative mx-auto flex min-h-[calc(100vh-64px)] max-w-[1320px] items-center overflow-hidden px-4 py-12 sm:px-6 lg:py-16"
          >
            {/* Ambient wave particles strictly inside Hero background (opacity <= 0.25) */}
            <VocParticleField />

            <div className="relative z-10 grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <motion.div
                  initial={reducedMotion ? undefined : { opacity: 0, y: 10 }}
                  animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: SIGNATURE_EASE }}
                  className="mb-5 inline-flex items-center gap-2.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-1.5 font-mono text-xs text-emerald-300"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Song Nhật · Voice of Customer Intelligence
                </motion.div>

                <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
                  <ClipRevealLine delay={0.06}>
                    Tiếng nói khách hàng.
                  </ClipRevealLine>
                  <ClipRevealLine delay={0.16} className="text-emerald-400">
                    Sự thật có kiểm chứng.
                  </ClipRevealLine>
                </h1>

                <motion.p
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.28, ease: SIGNATURE_EASE }}
                  className="mt-5 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg"
                >
                  Chuyển hóa phản hồi đa kênh từ khảo sát, email và phiếu hỗ trợ thành chủ đề, cảm xúc, cảnh báo ưu tiên và bằng chứng nguyên văn.
                </motion.p>

                <motion.div
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.36, ease: SIGNATURE_EASE }}
                  className="mt-7 flex flex-wrap items-center gap-3.5"
                >
                  <MagneticButton
                    onClick={onEnterWorkspace}
                    className="rounded-xl px-6 py-3 font-sans text-sm font-semibold normal-case tracking-normal"
                  >
                    Vào hệ thống →
                  </MagneticButton>
                  <MagneticButton
                    variant="secondary"
                    onClick={() => scrollToSection("pipeline-section")}
                    className="rounded-xl px-6 py-3 text-sm"
                  >
                    Xem kiến trúc 5 tầng
                  </MagneticButton>
                </motion.div>

                <div className="mt-9 grid max-w-md grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-5">
                  <div className="pr-3">
                    <div className="whitespace-nowrap font-sans text-base font-semibold text-white">
                      5 tầng
                    </div>
                    <div className="mt-1 text-xs text-zinc-400">Xử lý tách bạch</div>
                  </div>
                  <div className="px-3">
                    <div className="whitespace-nowrap font-sans text-base font-semibold text-emerald-400">
                      3 vai trò
                    </div>
                    <div className="mt-1 text-xs text-zinc-400">Phân quyền rõ</div>
                  </div>
                  <div className="pl-3">
                    <div className="whitespace-nowrap font-sans text-base font-semibold text-white">
                      Trích dẫn gốc
                    </div>
                    <div className="mt-1 text-xs text-zinc-400">Đối soát từng câu</div>
                  </div>
                </div>
              </div>

              {/* Right >= 55% desktop width: Live 5-step story stage */}
              <div className="lg:col-span-7">
                <VocStoryStage />
              </div>
            </div>
          </section>

          {/* =====================================================
              2. PROBLEM — "Tín hiệu rủi ro không biến mất. Chúng chỉ nằm rải rác."
             ===================================================== */}
          <section
            id="problem-section"
            className="relative mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:py-20"
          >
            <div className="mx-auto max-w-3xl text-center">
              <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
                Bài toán vận hành
              </p>
              <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                Tín hiệu rủi ro không biến mất. Chúng chỉ nằm rải rác.
              </h2>
              <p className="mt-4 text-base text-zinc-300">
                Khi phản hồi nằm rời rạc giữa Email, Khảo sát và Phiếu hỗ trợ, sự cố lặp lại rất dễ bị bỏ sót cho tới khi ảnh hưởng đến khách hàng lớn.
              </p>
            </div>

            <ProblemScatterStage />
          </section>

          {/* =====================================================
              3. PRODUCT — "Toàn cảnh vận hành."
             ===================================================== */}
          <section
            id="showcase-section"
            className="relative mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:py-20"
          >
            <ProductGuidedShowcase />
          </section>

          {/* =====================================================
              4. ARCHITECTURE — "Năm tầng xử lý minh bạch."
             ===================================================== */}
          <IsometricArchitectureVisual onNavigate={onNavigate} />

          {/* =====================================================
              5. STANDARDS — "Chuẩn mực doanh nghiệp."
             ===================================================== */}
          <PillarsDemoSection />

          {/* =====================================================
              6. FINALE — "Bắt đầu lắng nghe chính xác hơn."
             ===================================================== */}
          <section
            id="finale-section"
            className="relative mx-auto max-w-[1320px] px-4 py-16 text-center sm:px-6 lg:py-24"
          >
            <FinaleWaveLine />

            <h2 className="mx-auto max-w-3xl text-balance text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              Bắt đầu lắng nghe chính xác hơn.
            </h2>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <MagneticButton
                onClick={onEnterWorkspace}
                className="rounded-xl px-7 py-3.5 font-sans text-sm font-semibold normal-case tracking-normal"
              >
                Vào hệ thống →
              </MagneticButton>
              <MagneticButton
                variant="secondary"
                onClick={onOpenLogin}
                className="rounded-xl px-6 py-3.5 text-sm"
              >
                Đăng nhập
              </MagneticButton>
            </div>
          </section>
        </main>

        <PublicFooter
          onNavigate={onNavigate}
          onOpenLogin={onOpenLogin}
          onEnterWorkspace={onEnterWorkspace}
        />
      </div>
    </div>
  );
}
