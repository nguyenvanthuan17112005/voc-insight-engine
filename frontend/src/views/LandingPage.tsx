import { Suspense, lazy, useEffect } from "react";
import Lenis from "lenis";
import { useReducedMotion } from "motion/react";
import { PublicPageFrame, RevealSection } from "@/components/landing/GridShell";
import { HeroFeedbackBubbles } from "@/components/landing/HeroFeedbackBubbles";
import { PublicFooter, PublicHeader, type PublicRoute } from "@/components/landing/PublicNav";

const SceneStickyFlow = lazy(() =>
  import("@/components/landing/scenes/SceneStickyFlow").then((m) => ({
    default: m.SceneStickyFlow,
  })),
);
const ScenePiiCompare = lazy(() =>
  import("@/components/landing/scenes/ScenePiiCompare").then((m) => ({
    default: m.ScenePiiCompare,
  })),
);
const SceneWorkspaceLaptop = lazy(() =>
  import("@/components/landing/scenes/SceneWorkspaceLaptop").then((m) => ({
    default: m.SceneWorkspaceLaptop,
  })),
);
const SceneLocalServerCopilot = lazy(() =>
  import("@/components/landing/scenes/SceneLocalServerCopilot").then((m) => ({
    default: m.SceneLocalServerCopilot,
  })),
);
const SceneFaqBubbles = lazy(() =>
  import("@/components/landing/scenes/SceneFaqBubbles").then((m) => ({
    default: m.SceneFaqBubbles,
  })),
);

export function LandingPage({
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

  const handleExplore = () => {
    const target = document.getElementById("scene-flow");
    if (target) {
      target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
    }
  };

  return (
    <div className="pub-theme-root min-h-screen overflow-x-clip bg-[var(--pub-bg)] text-[var(--pub-text)] selection:bg-[var(--pub-accent-soft)] selection:text-[var(--pub-accent)]">
      <PublicHeader
        active="landing"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />

      <main>
        {/* 0. HERO — 3D Speech Bubble Breakdown */}
        <section id="scene-hero" className="bg-[var(--pub-bg)]">
          <PublicPageFrame className="w-full">
            <HeroFeedbackBubbles dark={dark} onExplore={handleExplore} />
          </PublicPageFrame>
        </section>

        {/* 1. COMPACT 3-STEP BAND — Thu. Lọc. Hiểu. */}
        <Suspense fallback={<div id="scene-flow" className="min-h-[240px] bg-[#0B0F0E]" />}>
          <SceneStickyFlow />
        </Suspense>

        {/* 2. Che thông tin */}
        <Suspense fallback={<div id="scene-pii" className="min-h-[320px] bg-[#111318]" />}>
          <ScenePiiCompare />
        </Suspense>

        {/* 3. Không gian làm việc */}
        <Suspense fallback={<div id="scene-workspace" className="min-h-[320px] bg-[var(--pub-bg)]" />}>
          <SceneWorkspaceLaptop dark={dark} />
        </Suspense>

        {/* 4. Trợ lý AI nội bộ */}
        <Suspense fallback={<div id="scene-copilot" className="min-h-[320px] bg-emerald-700" />}>
          <SceneLocalServerCopilot />
        </Suspense>

        {/* 5. Câu hỏi */}
        <Suspense fallback={<div id="scene-faq" className="min-h-[320px] bg-[var(--pub-bg)]" />}>
          <SceneFaqBubbles />
        </Suspense>

        {/* 6. CTA KẾT */}
        <section
          id="scene-cta"
          className="border-t border-[var(--pub-border)] bg-[var(--pub-surface-2)]"
        >
          <PublicPageFrame className="w-full px-5 py-20 text-center sm:px-8 lg:py-24">
            <RevealSection>
              <h2 className="font-display mx-auto max-w-2xl text-3xl font-semibold tracking-[-0.025em] text-[var(--pub-text)] [text-wrap:balance] sm:text-5xl lg:text-[50px] lg:leading-[1.1]">
                Đăng nhập để xem phản&nbsp;hồi của khách hàng
              </h2>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="min-h-11 cursor-pointer rounded-lg bg-[var(--pub-accent)] px-6 py-3 text-base font-medium text-[var(--pub-accent-ink)] transition duration-150 hover:bg-[var(--pub-accent-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)]"
                >
                  Đăng nhập hệ thống
                </button>
              </div>
            </RevealSection>
          </PublicPageFrame>
        </section>
      </main>

      <PublicFooter
        active="landing"
        dark={dark}
        onToggleDark={onToggleDark}
        onNavigate={onNavigate}
        onOpenLogin={onOpenLogin}
        onEnterWorkspace={onEnterWorkspace}
      />
    </div>
  );
}
