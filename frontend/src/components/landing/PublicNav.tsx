import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { PUB_EASE } from "./GridShell";

export type PublicRoute = "landing" | "platform" | "features" | "technology" | "about";

interface PublicNavProps {
  active: PublicRoute;
  dark?: boolean;
  onToggleDark?: () => void;
  onNavigate: (route: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}

const NAV_ITEMS: { id: PublicRoute; label: string }[] = [
  { id: "platform", label: "Nền tảng" },
  { id: "features", label: "Tính năng" },
  { id: "technology", label: "Công nghệ" },
  { id: "about", label: "Giới thiệu" },
];

export function PublicHeader({
  active,
  dark = false,
  onToggleDark,
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: PublicNavProps) {
  const [mobileMenu, setMobileMenu] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);
  const reduced = Boolean(useReducedMotion());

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

  const themeLabel = dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--pub-border)] bg-[var(--pub-surface)]/95 backdrop-blur-md">
      {/* 1. Top announcement bar */}
      <div className="border-b border-[var(--pub-border)] bg-[var(--pub-surface-2)] px-4 py-2 text-center text-[13px] font-medium text-[var(--pub-text-secondary)]">
        Hệ thống nội bộ — dự án Học kỳ doanh nghiệp tại Song Nhật
      </div>

      {/* 2. Sticky header */}
      <div>
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          {/* Left: Brand */}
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

          {/* Center: 4 Page Links */}
          <nav aria-label="Điều hướng công khai" className="hidden items-center gap-7 lg:flex">
            {NAV_ITEMS.map((item) => {
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`cursor-pointer whitespace-nowrap text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] ${
                    isActive
                      ? "text-[var(--pub-accent)]"
                      : "text-[var(--pub-text-secondary)] hover:text-[var(--pub-text)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Theme Toggle + Login */}
          <div className="flex items-center gap-2.5">
            {onToggleDark && (
              <button
                type="button"
                onClick={onToggleDark}
                aria-label={themeLabel}
                aria-pressed={Boolean(dark)}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] text-[var(--pub-text-secondary)] transition duration-150 hover:text-[var(--pub-text)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:h-9 md:w-9"
              >
                {dark ? <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenLogin}
              className="hidden min-h-11 cursor-pointer items-center rounded-lg bg-[var(--pub-accent)] px-4 py-2 text-sm font-medium text-[var(--pub-accent-ink)] transition duration-150 hover:bg-[var(--pub-accent-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] focus-visible:ring-offset-2 sm:inline-flex md:min-h-0"
            >
              Đăng nhập
            </button>

            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenu}
              className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] px-3 text-sm text-[var(--pub-text)] transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] lg:hidden"
            >
              {mobileMenu ? "✕" : "☰"}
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
              <div className="flex flex-col gap-1.5">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileMenu(false);
                      onNavigate(item.id);
                    }}
                    className={`min-h-11 cursor-pointer rounded-lg px-3 py-2.5 text-left font-medium transition-colors ${
                      active === item.id
                        ? "bg-[var(--pub-accent-soft)] text-[var(--pub-accent)]"
                        : "text-[var(--pub-text)] hover:bg-[var(--pub-surface-2)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <div className="mt-2 border-t border-[var(--pub-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenu(false);
                      onOpenLogin();
                    }}
                    className="min-h-11 w-full cursor-pointer rounded-lg bg-[var(--pub-accent)] px-3 py-2.5 text-center font-medium text-[var(--pub-accent-ink)]"
                  >
                    Đăng nhập
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}

export function PublicFooter({
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: PublicNavProps) {
  return (
    <footer className="border-t border-[var(--pub-border)] bg-[var(--pub-surface)]">
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <button
              type="button"
              onClick={() => onNavigate("landing")}
              className="flex min-h-11 cursor-pointer items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0"
            >
              <SongNhatMark size={22} variant="emerald" />
              <span className="font-display text-base font-semibold text-[var(--pub-text)]">
                Song Nhật
              </span>
            </button>
            <p className="mt-3 text-sm leading-relaxed text-[var(--pub-text-secondary)]">
              Hệ thống phân tích phản hồi khách hàng nội bộ — minh bạch dữ liệu, giữ nguyên bằng chứng gốc.
            </p>
          </div>

          <div>
            <div className="font-display text-sm font-semibold text-[var(--pub-text)]">
              Sản phẩm
            </div>
            <ul className="mt-3 space-y-1 text-sm text-[var(--pub-text-secondary)]">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="inline-flex min-h-11 cursor-pointer items-center transition-colors hover:text-[var(--pub-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0 md:py-1"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="font-display text-sm font-semibold text-[var(--pub-text)]">
              Hệ thống
            </div>
            <ul className="mt-3 space-y-1 text-sm text-[var(--pub-text-secondary)]">
              <li>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex min-h-11 cursor-pointer items-center transition-colors hover:text-[var(--pub-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0 md:py-1"
                >
                  Đăng nhập
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="inline-flex min-h-11 cursor-pointer items-center transition-colors hover:text-[var(--pub-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0 md:py-1"
                >
                  Vào hệ thống
                </button>
              </li>
            </ul>
          </div>

          <div>
            <div className="font-display text-sm font-semibold text-[var(--pub-text)]">
              Dự án
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--pub-text-secondary)]">
              Học kỳ doanh nghiệp tại Song Nhật · Vận hành nội bộ, dữ liệu được che thông tin cá nhân trước khi phân tích.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--pub-border)] pt-6 text-[13px] text-[var(--pub-text-secondary)]">
          <span>Song Nhật · Phân tích phản hồi khách hàng</span>
          <span>Xử lý trên máy chủ nội bộ · Kiểm duyệt con người</span>
        </div>
      </div>
    </footer>
  );
}
