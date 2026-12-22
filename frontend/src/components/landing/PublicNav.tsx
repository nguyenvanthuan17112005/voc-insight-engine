import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { VoCIcon } from "@/components/landing/VoCIcon";
import { PUB_EASE } from "./GridShell";

export type PublicRoute = "landing" | "about";

export type GuideNavTarget = "top" | "roles" | "questions" | "help";

interface PublicNavProps {
  active: PublicRoute;
  dark?: boolean;
  isAuthenticated?: boolean;
  onToggleDark?: () => void;
  onNavigate: (route: PublicRoute) => void;
  onScrollSection?: (section: GuideNavTarget) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}

const GUIDE_LINKS: { id: GuideNavTarget; label: string }[] = [
  { id: "roles", label: "Vai trò" },
  { id: "questions", label: "Trợ lý AI" },
  { id: "help", label: "Hỗ trợ" },
];

export function PublicHeader({
  active,
  dark = false,
  isAuthenticated = false,
  onToggleDark,
  onNavigate,
  onScrollSection,
  onOpenLogin,
  onEnterWorkspace,
}: PublicNavProps) {
  const [mobileMenu, setMobileMenu] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const reduced = Boolean(useReducedMotion());

  const primaryLabel = isAuthenticated ? "Vào không gian làm việc" : "Đăng nhập";
  const primaryAction = isAuthenticated ? onEnterWorkspace : onOpenLogin;

  useEffect(() => {
    if (!mobileMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenu(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenu]);

  // Highlight the guide section the reader is in. The last section whose top
  // has passed 40% of the viewport wins; at the page bottom it is the last one.
  const [current, setCurrent] = useState<GuideNavTarget | null>(null);
  // While the dark hero band is under the header, the header takes its colours.
  const [onDark, setOnDark] = useState(() => Boolean(onScrollSection) && dark && typeof window !== "undefined" && window.scrollY < 300);
  useEffect(() => {
    if (!onScrollSection) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      let next: GuideNavTarget | null = null;
      for (const { id } of GUIDE_LINKS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) next = id;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom && next) next = GUIDE_LINKS[GUIDE_LINKS.length - 1].id;
      setCurrent(next);
      const band = document.querySelector("[data-hero-dark]");
      const head = (document.querySelector("header[data-ondark]") as HTMLElement | null)?.offsetHeight ?? 64;
      setOnDark(Boolean(band && band.getBoundingClientRect().bottom > head + 40));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [onScrollSection, dark]);

  const themeLabel = dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";

  return (
    <>
      <header data-ondark={onDark ? "true" : "false"} className="sticky top-0 z-50 border-b border-[var(--pub-border)] bg-[var(--pub-bg)]/95 backdrop-blur-sm">
        <div className="relative mx-auto flex max-w-[1200px] items-center justify-between gap-2 px-3.5 py-2.5 sm:gap-4 sm:px-8 sm:py-3">
          <button
            type="button"
            onClick={() => onNavigate("landing")}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0"
          >
            <SongNhatMark size={24} variant="emerald" />
            <span className="font-display text-base font-semibold tracking-tight text-[var(--pub-text)]">
              Song Nhật
            </span>
          </button>

          <nav
            aria-label="Điều hướng hướng dẫn nội bộ"
            className="hidden items-center gap-1 rounded-full border lg:absolute lg:left-1/2 lg:-translate-x-1/2 border-[var(--pub-border)] bg-[var(--pub-surface)] p-1 shadow-[var(--pub-shadow-sm)] lg:flex"
          >
            {onScrollSection &&
              GUIDE_LINKS.map((item) => {
                const on = current === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={on ? "location" : undefined}
                    onClick={() => {
                      setCurrent(item.id);
                      onScrollSection(item.id);
                    }}
                    className={`relative cursor-pointer whitespace-nowrap rounded-full px-[18px] py-[7px] text-[14.5px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] ${
                      on
                        ? "font-semibold text-[var(--pub-accent)]"
                        : "font-normal text-[var(--pub-text-secondary)] hover:bg-[var(--pub-surface-2)] hover:text-[var(--pub-text)]"
                    }`}
                  >
                    {on && (
                      <motion.span
                        layoutId="pub-nav-current"
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-[var(--pub-accent-soft)]"
                        transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }}
                      />
                    )}
                    <span className="relative">{item.label}</span>
                  </button>
                );
              })}
          </nav>

          <div className="flex items-center gap-2.5">
            {onToggleDark && (
              <button
                type="button"
                onClick={onToggleDark}
                aria-label={themeLabel}
                aria-pressed={Boolean(dark)}
                title={themeLabel}
                className="hidden h-11 w-11 sm:inline-flex cursor-pointer items-center justify-center rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] text-[var(--pub-text-secondary)] transition-[background-color,color,border-color] duration-300 hover:text-[var(--pub-text)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:h-10 md:w-10"
              >
                {/* Keyed so the new icon turns in once (pub-theme-icon in index.css). */}
                <VoCIcon
                  key={dark ? "sun" : "moon"}
                  name={dark ? "sun" : "moon"}
                  size={19}
                  variant="regular"
                  className="pub-theme-icon"
                />
              </button>
            )}

            <button
              type="button"
              onClick={primaryAction}
              className="inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-lg bg-[var(--pub-accent)] px-4 py-2 text-sm font-semibold text-[var(--pub-accent-ink)] transition-[background-color,color] duration-300 hover:bg-[var(--pub-accent-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--pub-bg)] sm:px-4 sm:text-sm md:min-h-0"
            >
              {primaryLabel}
            </button>

            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenu}
              className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] px-3 text-sm text-[var(--pub-text)] transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] lg:hidden"
            >
              {mobileMenu ? (
                <VoCIcon name="x" size={16} variant="regular" />
              ) : (
                <VoCIcon name="list" size={16} variant="regular" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenu && (
            <motion.div
              initial={reduced ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduced ? undefined : { height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: PUB_EASE }}
              className="overflow-hidden border-t border-[var(--pub-border)] bg-[var(--pub-surface)] px-5 py-4 text-sm lg:hidden"
            >
              <div className="flex flex-col gap-2">
                {onScrollSection &&
                  GUIDE_LINKS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={current === item.id ? "location" : undefined}
                      onClick={() => {
                        setMobileMenu(false);
                        setCurrent(item.id);
                        onScrollSection(item.id);
                      }}
                      className={`min-h-11 cursor-pointer rounded-lg px-3 py-2.5 text-left font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] ${
                        current === item.id
                          ? "bg-[var(--pub-accent-soft)] text-[var(--pub-accent)]"
                          : "text-[var(--pub-text)] hover:bg-[var(--pub-surface-2)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                {onToggleDark && (
                  <button
                    type="button"
                    onClick={onToggleDark}
                    aria-pressed={Boolean(dark)}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left font-medium text-[var(--pub-text)] transition-colors hover:bg-[var(--pub-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] sm:hidden"
                  >
                    <VoCIcon name={dark ? "sun" : "moon"} size={16} variant="regular" />
                    {dark ? "Giao diện sáng" : "Giao diện tối"}
                  </button>
                )}
                <div className="mt-2 border-t border-[var(--pub-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenu(false);
                      primaryAction();
                    }}
                    className="min-h-11 w-full cursor-pointer rounded-lg bg-[var(--pub-accent)] px-3 py-2.5 text-center font-medium text-[var(--pub-accent-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--pub-surface)]"
                  >
                    {primaryLabel}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}

// Compact footer: unit name and access help only. The header already holds
// navigation and the single login button.
export function PublicFooter({ onNavigate, onScrollSection }: PublicNavProps) {
  return (
    <footer className="border-t border-[var(--pub-border)] bg-[var(--pub-bg)]">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-5 text-[14px] text-[var(--pub-text-secondary)] sm:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            onClick={() => (onScrollSection ? onScrollSection("top") : onNavigate("landing"))}
            className="flex min-h-11 cursor-pointer items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)]"
          >
            <SongNhatMark size={20} variant="emerald" />
            <span className="font-display font-semibold text-[var(--pub-text)]">Song Nhật</span>
          </button>
          <span>Phân tích phản hồi khách hàng · Công cụ nội bộ</span>
        </div>
        <button
          type="button"
          onClick={() => (onScrollSection ? onScrollSection("help") : onNavigate("about"))}
          className="inline-flex min-h-11 cursor-pointer items-center transition-colors hover:text-[var(--pub-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)]"
        >
          Hỗ trợ truy cập
        </button>
      </div>
    </footer>
  );
}
