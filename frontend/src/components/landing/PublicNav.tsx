import React, { useState } from "react";
import { Menu, X } from "lucide-react";

export type PublicRoute = "landing" | "platform" | "features" | "technology" | "about";

interface PublicNavProps {
  active: PublicRoute;
  onNavigate: (route: PublicRoute) => void;
  onOpenLogin: () => void;
  onEnterWorkspace: () => void;
}

const NAV_ITEMS: Array<{ id: PublicRoute; label: string }> = [
  { id: "landing", label: "Trang chủ" },
  { id: "platform", label: "Platform" },
  { id: "features", label: "Features" },
  { id: "technology", label: "Technology" },
  { id: "about", label: "About" },
];

export function PublicHeader({
  active,
  onNavigate,
  onOpenLogin,
  onEnterWorkspace,
}: PublicNavProps) {
  const [mobileMenu, setMobileMenu] = useState(false);

  return (
    <>
      <div className="border-b border-white/10 bg-[#08080C] px-4 py-2 text-center font-mono text-[11px] text-zinc-300">
        <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
        <strong className="font-semibold text-white">SONGNHAṬ AI-12</strong> — Hệ thống phân tích Voice of Customer
        cho doanh nghiệp Việt Nam{" "}
        <button
          type="button"
          onClick={onOpenLogin}
          className="ml-1.5 cursor-pointer text-emerald-400 underline-offset-4 hover:underline"
        >
          Đăng nhập Workspace →
        </button>
      </div>

      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#040406]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate("landing")}
            className="flex cursor-pointer items-center gap-2.5 text-left"
          >
            <span className="flex h-7 w-7 items-center justify-center border border-emerald-400/70 bg-[#0B0D10] font-mono text-[11px] font-bold text-emerald-400">
              SN
            </span>
            <span className="font-display text-sm font-bold uppercase tracking-widest text-white">
              SongNhat<span className="text-emerald-400">.VoC</span>
            </span>
          </button>

          <nav aria-label="Điều hướng chính" className="hidden items-center gap-6 font-mono text-xs lg:flex">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`cursor-pointer transition ${
                  active === item.id
                    ? "font-semibold text-emerald-400"
                    : "text-zinc-300 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenLogin}
              className="hidden cursor-pointer border border-white/20 px-3 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-white hover:text-white sm:inline-flex"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="inline-flex cursor-pointer items-center gap-2 border border-white bg-white px-3.5 py-1.5 font-mono text-xs font-semibold text-black transition hover:border-emerald-400 hover:bg-emerald-400"
            >
              <span className="border-r border-black/25 pr-2 font-mono text-[10px] opacity-60">||</span>
              Launch Console
            </button>
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenu((v) => !v)}
              className="border border-white/15 p-1.5 text-zinc-300 lg:hidden"
            >
              {mobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="border-t border-white/10 bg-[#07070A] px-4 py-3 font-mono text-xs text-zinc-200 lg:hidden">
            <div className="flex flex-col gap-2.5">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileMenu(false);
                    onNavigate(item.id);
                  }}
                  className={`text-left ${active === item.id ? "font-semibold text-emerald-400" : ""}`}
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
                className="border border-white/20 px-3 py-2 text-left text-emerald-400"
              >
                → Đăng nhập (Sign in)
              </button>
            </div>
          </div>
        )}
      </header>
    </>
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
    <footer className="border-t border-white/10 bg-[#030305] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-[1320px]">
        <div className="flex flex-wrap items-center justify-between gap-6 border-b border-white/10 pb-6">
          <div>
            <div className="font-mono text-xs font-bold tracking-widest text-white">
              SONGNHAṬ VOC // AI-12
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
              className="cursor-pointer border border-white/25 px-4 py-2 font-mono text-xs text-zinc-200 transition hover:border-white hover:text-white"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="cursor-pointer border border-white bg-white px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-black transition hover:border-emerald-400 hover:bg-emerald-400"
            >
              Launch Console →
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
