import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { PUB_EASE } from "./GridShell";

export type PublicRoute = "landing" | "platform" | "features" | "technology" | "about";

interface PublicNavProps {
  active: PublicRoute;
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

  return (
    <header className="sticky top-0 z-50 border-b border-[#E8E8EA] bg-white/95 backdrop-blur-md">
      {/* 1. Top announcement bar */}
      <div className="bg-[#0F0F10] px-4 py-2 text-center text-[13px] font-medium text-[#E4E4E7]">
        Hệ thống nội bộ — dự án Học kỳ doanh nghiệp tại Song Nhật
      </div>

      {/* 2. Sticky white header */}
      <div>
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 border-x border-[#E8E8EA] px-5 py-3.5 sm:px-8">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => onNavigate("landing")}
            className="flex cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
          >
            <SongNhatMark size={24} variant="emerald" />
            <span className="text-base font-semibold tracking-tight text-[#1C1D1F]">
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
                  className={`cursor-pointer text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] ${
                    isActive
                      ? "text-[#3B5BDB]"
                      : "text-[#5A5D65] hover:text-[#1C1D1F]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Login (text) + Enter Workspace (dark #1C1D1F button) */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenLogin}
              className="hidden cursor-pointer px-2.5 py-1.5 text-sm font-medium text-[#1C1D1F] transition-colors duration-150 hover:text-[#3B5BDB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] sm:inline-flex"
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="hidden cursor-pointer rounded-lg bg-[#1C1D1F] px-4 py-2 text-sm font-medium text-white transition duration-150 hover:bg-[#323438] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] focus-visible:ring-offset-2 sm:inline-flex"
            >
              Vào hệ thống
            </button>

            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setMobileMenu((v) => !v)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenu}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#E8E8EA] bg-white px-3 py-1.5 text-sm text-[#1C1D1F] transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] lg:hidden"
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
              className="overflow-hidden border-t border-[#E8E8EA] bg-white px-5 py-4 text-sm lg:hidden"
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
                    className={`cursor-pointer rounded-lg px-3 py-2.5 text-left font-medium transition-colors ${
                      active === item.id
                        ? "bg-[#EEF2FF] text-[#3B5BDB]"
                        : "text-[#1C1D1F] hover:bg-[#FAFAFA]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#E8E8EA] pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenu(false);
                      onOpenLogin();
                    }}
                    className="cursor-pointer rounded-lg border border-[#E8E8EA] bg-white px-3 py-2 text-center font-medium text-[#1C1D1F]"
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenu(false);
                      onEnterWorkspace();
                    }}
                    className="cursor-pointer rounded-lg bg-[#1C1D1F] px-3 py-2 text-center font-medium text-white"
                  >
                    Vào hệ thống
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
    <footer className="border-t border-[#E8E8EA] bg-white">
      <div className="mx-auto max-w-[1200px] border-x border-[#E8E8EA] px-5 py-12 sm:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Col 1: Brand */}
          <div>
            <button
              type="button"
              onClick={() => onNavigate("landing")}
              className="flex cursor-pointer items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
            >
              <SongNhatMark size={22} variant="emerald" />
              <span className="text-base font-semibold text-[#1C1D1F]">Song Nhật</span>
            </button>
            <p className="mt-3 text-sm leading-relaxed text-[#5A5D65]">
              Hệ thống phân tích phản hồi khách hàng nội bộ — minh bạch dữ liệu, giữ nguyên bằng chứng gốc.
            </p>
          </div>

          {/* Col 2: Sản phẩm */}
          <div>
            <div className="text-sm font-semibold text-[#1C1D1F]">Sản phẩm</div>
            <ul className="mt-3 space-y-2 text-sm text-[#5A5D65]">
              {NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="cursor-pointer transition-colors hover:text-[#3B5BDB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Hệ thống */}
          <div>
            <div className="text-sm font-semibold text-[#1C1D1F]">Hệ thống</div>
            <ul className="mt-3 space-y-2 text-sm text-[#5A5D65]">
              <li>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="cursor-pointer transition-colors hover:text-[#3B5BDB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                >
                  Đăng nhập
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="cursor-pointer transition-colors hover:text-[#3B5BDB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                >
                  Vào hệ thống
                </button>
              </li>
            </ul>
          </div>

          {/* Col 4: Dự án */}
          <div>
            <div className="text-sm font-semibold text-[#1C1D1F]">Dự án</div>
            <p className="mt-3 text-sm leading-relaxed text-[#5A5D65]">
              Học kỳ doanh nghiệp tại Song Nhật · Vận hành nội bộ, dữ liệu được che thông tin cá nhân trước khi phân tích.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E8EA] pt-6 text-[13px] text-[#5A5D65]">
          <span>Song Nhật · Phân tích phản hồi khách hàng</span>
          <span>Xử lý trên máy chủ nội bộ · Kiểm duyệt con người</span>
        </div>
      </div>
    </footer>
  );
}
