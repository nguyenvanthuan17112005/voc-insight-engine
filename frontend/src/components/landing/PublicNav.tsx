import { useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { MagneticButton, SPRING_UI } from "./MotionPrimitives";

export type PublicRoute = "landing" | "platform" | "features" | "technology" | "about";

interface PublicNavProps {
  active: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}

const NAV_ITEMS: { id: PublicRoute; label: string }[] = [
  { id: "landing", label: "Tổng quan" },
  { id: "platform", label: "Nền tảng" },
  { id: "features", label: "Tính năng" },
  { id: "technology", label: "Công nghệ" },
  { id: "about", label: "Giới thiệu" },
];

export function PublicHeader({
  active,
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: PublicNavProps) {
  const [mobileMenu, setMobileMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 24;
    if (next !== scrolled) setScrolled(next);
  });

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "border-b border-white/10 bg-[#040605]/85 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl"
          : "border-b border-white/[0.06] bg-[#040605]/65 backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate("landing")}
          className="group flex cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <SongNhatMark
            size={28}
            variant="minimal"
            className="text-white transition-transform duration-300 group-hover:scale-105"
          />
          <span className="font-display text-sm font-semibold tracking-tight text-white transition-colors group-hover:text-emerald-300">
            Song Nhật
          </span>
          <span className="hidden rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300 sm:inline-block">
            VoC
          </span>
        </button>

        {/* Desktop Pill Navigation with shared layoutId */}
        <nav
          aria-label="Điều hướng công khai"
          className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1 lg:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative cursor-pointer rounded-full px-3.5 py-1.5 font-mono text-xs transition-colors ${
                  isActive ? "text-emerald-300" : "text-zinc-400 hover:text-white"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="public-nav-pill"
                    transition={SPRING_UI}
                    className="absolute inset-0 rounded-full border border-emerald-400/35 bg-emerald-500/15"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenLogin}
            className="hidden cursor-pointer rounded-lg border border-white/15 px-3.5 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-white/40 hover:text-white sm:inline-flex"
          >
            Đăng nhập
          </button>
          <MagneticButton
            onClick={onEnterWorkspace}
            className="rounded-lg px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider"
          >
            Mở Console →
          </MagneticButton>
          <button
            type="button"
            onClick={() => setMobileMenu((v) => !v)}
            aria-label="Mở menu điều hướng"
            aria-expanded={mobileMenu}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-white/15 px-2.5 py-1.5 font-mono text-xs text-zinc-200 lg:hidden"
          >
            {mobileMenu ? "✕" : "☰"}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileMenu && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden border-t border-white/10 bg-[#050807] px-4 py-3 font-mono text-xs text-zinc-200 lg:hidden"
          >
            <div className="flex flex-col gap-2">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileMenu(false);
                    onNavigate(item.id);
                  }}
                  className={`rounded-lg px-3 py-2 text-left transition ${
                    active === item.id
                      ? "border border-emerald-400/30 bg-emerald-500/10 font-semibold text-emerald-300"
                      : "hover:bg-white/5"
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenu(false);
                  onOpenLogin();
                }}
                className="mt-1 rounded-lg border border-white/20 px-3 py-2 text-left text-emerald-300"
              >
                → Đăng nhập hệ thống
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export function PublicFooter({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: {
  onNavigate: (route: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}) {
  return (
    <footer className="border-t border-white/10 bg-[#030504] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-[1320px]">
        <div className="flex flex-wrap items-center justify-between gap-6 border-b border-white/10 pb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <SongNhatMark size={24} variant="minimal" className="text-white" />
              <span className="font-display text-sm font-semibold tracking-tight text-white">
                Song Nhật
              </span>
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-zinc-400">
              Voice of Customer Intelligence · Dữ liệu nội bộ · Tuân thủ kiểm toán
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs text-zinc-400">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="cursor-pointer transition hover:text-emerald-400"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenLogin}
              className="cursor-pointer rounded-lg border border-white/20 px-4 py-2 font-mono text-xs text-zinc-200 transition hover:border-white hover:text-white"
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="cursor-pointer rounded-lg border border-emerald-400 bg-emerald-500 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-zinc-950 transition hover:bg-emerald-400"
            >
              Mở Console →
            </button>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-widest text-zinc-500">
          <span>RUST AXUM · POSTGRESQL 16 · PYTHON AI CORE</span>
          <span>ASCII-MAGIC-ART · MOTION · LENIS</span>
        </div>
      </div>
    </footer>
  );
}
