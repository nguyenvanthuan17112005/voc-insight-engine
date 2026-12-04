import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import * as networkTopology from "ascii-magic-art/pieces/network-topology.js";
import { AsciiMagicPlayer } from "@/components/landing/AsciiMagicPlayer";
import { IsometricArchitectureVisual } from "@/components/landing/IsometricArchitectureVisual";
import {
  ClipRevealLine,
  MagneticButton,
  SIGNATURE_EASE,
  SPRING_SCROLL,
  SPRING_UI,
  SpotlightCard,
} from "@/components/landing/MotionPrimitives";
import {
  PublicFooter,
  PublicHeader,
  type PublicRoute,
} from "@/components/landing/PublicNav";
import { VocParticleField } from "@/components/landing/VocParticleField";

interface LandingPageProps {
  onNavigate: (route: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}

const SHOWCASE_TABS = [
  {
    id: "overview",
    label: "Tổng quan",
    image: "/showcase/overview-dark.png",
    route: "/console/overview",
  },
  {
    id: "explorer",
    label: "Tra cứu",
    image: "/showcase/explorer-dark.png",
    route: "/console/explorer",
  },
  {
    id: "copilot",
    label: "AI Copilot",
    image: "/showcase/copilot-dark.png",
    route: "/console/copilot",
  },
  {
    id: "reports",
    label: "Báo cáo",
    image: "/showcase/reports-dark.png",
    route: "/console/reports",
  },
] as const;

const CHAPTERS = [
  { id: "hero-section", code: "01", label: "Tổng quan" },
  { id: "problem-section", code: "02", label: "Bài toán" },
  { id: "showcase-section", code: "03", label: "Sản phẩm" },
  { id: "pipeline-section", code: "04", label: "Kiến trúc" },
  { id: "pillars-section", code: "05", label: "Chuẩn mực" },
  { id: "finale-section", code: "06", label: "Bắt đầu" },
] as const;

const SECTION_IDS = CHAPTERS.map((c) => c.id);

export function LandingPage({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: LandingPageProps) {
  const reducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] =
    useState<(typeof SHOWCASE_TABS)[number]["id"]>("overview");
  const [activeChapter, setActiveChapter] = useState<string>("hero-section");

  const pageRef = useRef<HTMLDivElement | null>(null);
  const showcaseRef = useRef<HTMLDivElement | null>(null);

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

  const { scrollYProgress: showcaseProgress } = useScroll({
    target: showcaseRef,
    offset: ["start end", "center center"],
  });
  const smoothShowcaseProgress = useSpring(showcaseProgress, SPRING_SCROLL);
  const showcaseRotateX = useTransform(smoothShowcaseProgress, [0, 1], [8, 0]);
  const showcaseScale = useTransform(smoothShowcaseProgress, [0, 1], [0.95, 1]);
  const showcaseOpacity = useTransform(
    smoothShowcaseProgress,
    [0, 0.35, 1],
    [0.72, 0.94, 1]
  );

  const currentShowcase =
    SHOWCASE_TABS.find((t) => t.id === activeTab) ?? SHOWCASE_TABS[0];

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
      {/* Persistent 3D Scroll-Morphing VoC Particle Field synced 1:1 to DOM sections */}
      <VocParticleField sectionIds={SECTION_IDS} />

      <div className="relative z-10">
        <PublicHeader
          active="landing"
          onNavigate={onNavigate}
          onOpenLogin={onOpenLogin}
          onEnterWorkspace={onEnterWorkspace}
        />

        {/* Subtle Desktop Right-Edge Chapter Rail */}
        <aside
          aria-label="Mục lục cuộn trang"
          className="fixed top-1/2 right-5 z-40 hidden -translate-y-1/2 flex-col items-end gap-3 xl:flex"
        >
          {CHAPTERS.map((ch) => {
            const isActive = activeChapter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => scrollToSection(ch.id)}
                className="group flex cursor-pointer items-center gap-2.5 text-right focus-visible:outline-none"
              >
                <span
                  className={`font-mono text-[10px] tracking-wider uppercase transition-all ${
                    isActive
                      ? "text-emerald-300 opacity-100"
                      : "text-zinc-500 opacity-0 group-hover:opacity-100"
                  }`}
                >
                  {ch.label}
                </span>
                <span
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    isActive
                      ? "w-6 bg-emerald-400"
                      : "w-2 bg-zinc-700 group-hover:w-4 group-hover:bg-zinc-400"
                  }`}
                />
              </button>
            );
          })}
        </aside>

        <main className="relative overflow-x-clip">
          {/* =====================================================
              1. HERO — Editorial Split Framing Live 3D Voice Sphere
             ===================================================== */}
          <section
            id="hero-section"
            className="relative mx-auto flex min-h-[calc(100vh-64px)] max-w-[1320px] items-center px-4 py-16 sm:px-6 lg:py-20"
          >
            <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <motion.div
                  initial={reducedMotion ? undefined : { opacity: 0, y: 10 }}
                  animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: SIGNATURE_EASE }}
                  className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3.5 py-1.5 font-mono text-xs text-emerald-300"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Song Nhật · Voice of Customer Intelligence
                </motion.div>

                <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl lg:text-[66px] lg:leading-[1.06]">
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
                  className="mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg"
                >
                  Chuyển hóa phản hồi đa kênh từ khảo sát, email và kênh hỗ trợ thành chủ đề ABSA, cảnh báo ưu tiên và bằng chứng nguyên văn.
                </motion.p>

                <motion.div
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                  transition={{ duration: 0.52, delay: 0.36, ease: SIGNATURE_EASE }}
                  className="mt-8 flex flex-wrap items-center gap-3.5"
                >
                  <MagneticButton
                    onClick={onEnterWorkspace}
                    className="rounded-xl px-6 py-3 text-sm font-semibold"
                  >
                    Mở Console →
                  </MagneticButton>
                  <MagneticButton
                    variant="secondary"
                    onClick={() => scrollToSection("pipeline-section")}
                    className="rounded-xl px-6 py-3 text-sm"
                  >
                    Xem kiến trúc 5 tầng
                  </MagneticButton>
                </motion.div>

                {/* Verified Telemetry Strip */}
                <motion.div
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.48, ease: SIGNATURE_EASE }}
                  className="mt-12 grid max-w-lg grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-6"
                >
                  <div className="pr-4">
                    <div className="font-mono text-xl font-semibold text-white">891</div>
                    <div className="mt-1 text-xs text-zinc-400">Phản hồi hợp lệ</div>
                  </div>
                  <div className="px-4">
                    <div className="font-mono text-xl font-semibold text-emerald-400">2.186</div>
                    <div className="mt-1 text-xs text-zinc-400">Nhãn cảm xúc ABSA</div>
                  </div>
                  <div className="pl-4">
                    <div className="font-mono text-xl font-semibold text-white">100%</div>
                    <div className="mt-1 text-xs text-zinc-400">Gắn trích dẫn gốc</div>
                  </div>
                </motion.div>
              </div>

              {/* Right 5 cols left open for the live 3D Voice Signal Sphere */}
              <div className="hidden h-[460px] lg:col-span-5 lg:block" aria-hidden="true" />
            </div>
          </section>

          {/* =====================================================
              2. PROBLEM BEAT — Scattered Signals vs. Structured Truth
             ===================================================== */}
          <section
            id="problem-section"
            className="relative mx-auto max-w-[1320px] px-4 py-24 sm:px-6 lg:py-32"
          >
            <div className="mx-auto max-w-3xl text-center">
              <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase">
                Bài toán vận hành
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                Tín hiệu rủi ro không biến mất. Chúng chỉ nằm rải rác.
              </h2>
              <p className="mt-4 text-base text-zinc-400">
                Khi phản hồi nằm rời rạc giữa email, khảo sát NPS và ticket kỹ thuật, những sự cố lặp lại rất dễ bị bỏ sót cho tới khi ảnh hưởng đến khách hàng doanh nghiệp.
              </p>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-[#070B09]/80 p-6 backdrop-blur-md">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-emerald-300">ABB-ACH580</span>
                  <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-rose-300">
                    11 cờ kỹ thuật
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  Biến tần báo lỗi quá dòng lặp lại khi vận hành tải cao tại nhà máy.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#070B09]/80 p-6 backdrop-blur-md">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-emerald-300">BALDOR-NEMA</span>
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-amber-300">
                    10 cờ giao hàng
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  Chậm bàn giao phụ kiện thay thế và thiếu chứng từ đối soát tại kho.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#070B09]/80 p-6 backdrop-blur-md">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-emerald-300">REC_SC_00009</span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
                    96 ưu tiên
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  Mỗi phản hồi nóng được gắn tự động vào vụ việc để đội ngũ xử lý kịp thời.
                </p>
              </div>
            </div>
          </section>

          {/* =====================================================
              3. 3D PRODUCT SHOWCASE — Large Real Docker UI, Minimal Chrome
             ===================================================== */}
          <section
            id="showcase-section"
            ref={showcaseRef}
            className="relative mx-auto max-w-[1320px] px-4 py-24 sm:px-6 lg:py-32"
          >
            <div className="mb-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
              <div>
                <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                  Toàn cảnh vận hành.
                </h2>
                <p className="mt-3 text-sm text-zinc-400 sm:text-base">
                  Một không gian thống nhất từ KPI tổng quan đến từng trích đoạn gốc.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Phân hệ sản phẩm"
                className="flex flex-wrap gap-1 rounded-full border border-white/10 bg-[#070B09]/80 p-1 backdrop-blur-md"
              >
                {SHOWCASE_TABS.map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative cursor-pointer rounded-full px-4 py-1.5 font-mono text-xs transition-colors ${
                        selected ? "text-emerald-300" : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="showcase-tab-pill"
                          transition={SPRING_UI}
                          className="absolute inset-0 rounded-full border border-emerald-400/35 bg-emerald-500/15"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ perspective: "1400px" }}>
              <motion.div
                style={
                  reducedMotion
                    ? undefined
                    : {
                        rotateX: showcaseRotateX,
                        scale: showcaseScale,
                        opacity: showcaseOpacity,
                        transformStyle: "preserve-3d",
                      }
                }
                className="overflow-hidden rounded-2xl border border-white/15 bg-[#070B09] shadow-[0_40px_100px_rgba(0,0,0,0.8)]"
              >
                <div className="flex items-center justify-between border-b border-white/10 bg-[#0A0F0D] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
                  </div>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {currentShowcase.route}
                  </span>
                  <span className="w-10" />
                </div>

                <div className="relative bg-[#040706]">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={currentShowcase.id}
                      src={currentShowcase.image}
                      alt={currentShowcase.label}
                      initial={reducedMotion ? undefined : { opacity: 0 }}
                      animate={reducedMotion ? undefined : { opacity: 1 }}
                      exit={reducedMotion ? undefined : { opacity: 0 }}
                      transition={{ duration: 0.24 }}
                      className="block w-full object-cover object-top"
                      loading="lazy"
                    />
                  </AnimatePresence>
                </div>
              </motion.div>
            </div>
          </section>

          {/* =====================================================
              4. ISOMETRIC 3D 5-LAYER ARCHITECTURE SCULPTURE
             ===================================================== */}
          <IsometricArchitectureVisual onNavigate={onNavigate} />

          {/* =====================================================
              5. VISUAL-FIRST BENTO — 3 Minimalist Pillars
             ===================================================== */}
          <section
            id="pillars-section"
            className="relative mx-auto max-w-[1320px] px-4 py-24 sm:px-6 lg:py-32"
          >
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              Chuẩn mực doanh nghiệp.
            </h2>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {/* Pillar 1: Evidence Highlight Visual */}
              <SpotlightCard className="bg-[#070B09]/80 p-8 backdrop-blur-md" delay={0.05}>
                <div className="flex h-full flex-col justify-between gap-10">
                  <div>
                    <h3 className="text-xl font-medium text-white">
                      Truy vết nguyên văn
                    </h3>
                    <p className="mt-2 text-sm text-zinc-400">
                      Mọi kết luận đều mở được câu gốc.
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#040706] p-4 text-sm leading-relaxed text-zinc-300 ring-1 ring-white/10">
                    “Thiết bị vận hành ổn định nhưng{" "}
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                      giao phụ tùng chậm 2 ngày
                    </span>
                    .”
                  </div>
                </div>
              </SpotlightCard>

              {/* Pillar 2: Giant Typographic Visual */}
              <SpotlightCard className="bg-[#070B09]/80 p-8 backdrop-blur-md" delay={0.1}>
                <div className="flex h-full flex-col justify-between gap-10">
                  <div>
                    <h3 className="text-xl font-medium text-white">
                      Đếm xác định SQL
                    </h3>
                    <p className="mt-2 text-sm text-zinc-400">
                      AI không bao giờ tự cộng trừ KPI.
                    </p>
                  </div>

                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-6xl font-semibold tracking-tight text-emerald-400">
                      0%
                    </span>
                    <span className="text-sm text-zinc-400">ảo giác số liệu</span>
                  </div>
                </div>
              </SpotlightCard>

              {/* Pillar 3: ASCII Magic Local-First Visual */}
              <SpotlightCard className="bg-[#070B09]/80 p-8 backdrop-blur-md" delay={0.15}>
                <div className="flex h-full flex-col justify-between gap-6">
                  <div>
                    <h3 className="text-xl font-medium text-white">
                      Bảo mật nội bộ
                    </h3>
                    <p className="mt-2 text-sm text-zinc-400">
                      Local-First · Tự động che PII.
                    </p>
                  </div>

                  <div className="overflow-hidden rounded-xl bg-[#040706] ring-1 ring-white/10">
                    <AsciiMagicPlayer
                      piece={networkTopology}
                      look="ascii"
                      fontSize={8}
                      className="h-[130px] p-2 text-emerald-400"
                    />
                  </div>
                </div>
              </SpotlightCard>
            </div>
          </section>

          {/* =====================================================
              6. OPEN CINEMATIC FINALE
             ===================================================== */}
          <section
            id="finale-section"
            className="relative mx-auto max-w-[1320px] px-4 py-28 text-center sm:px-6 lg:py-36"
          >
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              Bắt đầu lắng nghe chính xác hơn.
            </h2>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <MagneticButton
                onClick={onEnterWorkspace}
                className="rounded-xl px-7 py-3.5 text-sm font-semibold"
              >
                Mở Console →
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
