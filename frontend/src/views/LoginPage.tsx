import React, { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
} from "lucide-react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { loginWithCredentials, loginWithDemoAccount } from "@/lib/api";
import type { RoleType } from "@/types/voc";

interface LoginPageProps {
  dark?: boolean;
  onToggleDark?: () => void;
  sessionNotice?: string;
  onSuccess: (role: RoleType, username: string) => void;
  onBackToSite: () => void;
  onPrefetch?: () => void;
}

const QUICK_ROLES = [
  {
    account: "administrator",
    label: "Quản trị viên",
    hint: "Toàn quyền",
    icon: ShieldCheck,
  },
  {
    account: "reviewer",
    label: "Kiểm duyệt viên",
    hint: "Duyệt nhãn & báo cáo",
    icon: UserCheck,
  },
  {
    account: "analyst",
    label: "Phân tích viên",
    hint: "Phân tích & đề xuất",
    icon: ShieldCheck,
  },
] as const;

export function LoginPage({
  dark = false,
  onToggleDark,
  sessionNotice,
  onSuccess,
  onBackToSite,
  onPrefetch,
}: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [quickLoading, setQuickLoading] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const isDemoEnv =
    Boolean((import.meta as any).env?.DEV) ||
    (typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"));

  const completeLogin = async (account: string, secret: string, isQuick = false) => {
    if (loading || quickLoading || success) return;

    if (isQuick) {
      setQuickLoading(account);
    } else {
      setLoading(true);
    }
    setError("");

    try {
      const session = isQuick
        ? await loginWithDemoAccount(account.trim())
        : await loginWithCredentials(account.trim(), secret);
      setSuccess(true);
      onSuccess(session.role, session.username);
    } catch (err: any) {
      setError(err?.message || "Tên đăng nhập hoặc mật khẩu không chính xác.");
    } finally {
      setLoading(false);
      setQuickLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError("Vui lòng nhập tên đăng nhập.");
      return;
    }
    if (!password) {
      setError("Vui lòng nhập mật khẩu.");
      return;
    }
    await completeLogin(username, password, false);
  };

  const themeLabel = dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";

  return (
    <div className="pub-theme-root min-h-screen bg-[var(--pub-bg)] text-[var(--pub-text)]">
      <div className="mx-auto flex min-h-screen max-w-[1200px] flex-col justify-between">
        {/* Top Bar */}
        <header className="flex items-center justify-between border-b border-[var(--pub-border)] bg-[var(--pub-surface)] px-5 py-4 sm:px-8">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-[var(--pub-text-secondary)] transition-colors hover:text-[var(--pub-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại trang chủ
          </button>

          <div className="flex items-center gap-3">
            {onToggleDark && (
              <button
                type="button"
                onClick={onToggleDark}
                aria-label={themeLabel}
                aria-pressed={Boolean(dark)}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] text-[var(--pub-text-secondary)] transition duration-150 hover:text-[var(--pub-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:h-9 md:w-9"
              >
                {dark ? <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
              </button>
            )}
            <div className="flex items-center gap-2">
              <SongNhatMark size={22} variant="emerald" />
              <span className="font-display text-base font-semibold text-[var(--pub-text)]">
                Song Nhật
              </span>
            </div>
          </div>
        </header>

        {/* Centered Login Card */}
        <main className="mx-auto flex w-full max-w-[460px] flex-1 items-center px-5 py-10">
          <div className="w-full rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)] p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--pub-text)] sm:text-3xl">
                Đăng nhập
              </h1>
              <p className="mt-1.5 text-base text-[var(--pub-text-secondary)]">
                Không gian phân tích phản hồi khách hàng Song Nhật
              </p>
            </div>

            {sessionNotice && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-sm font-medium text-[var(--pub-text)]"
                >
                  Tên đăng nhập
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onFocus={() => onPrefetch?.()}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nhập tài khoản nội bộ"
                  className="h-11 w-full rounded-lg border border-[var(--pub-border)] bg-[var(--pub-bg)] px-3.5 text-[15px] text-[var(--pub-text)] outline-none transition placeholder:text-[var(--pub-text-secondary)] focus:border-[var(--pub-accent)] focus:ring-2 focus:ring-[var(--pub-accent)]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-sm font-medium text-[var(--pub-text)]"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="h-11 w-full rounded-lg border border-[var(--pub-border)] bg-[var(--pub-bg)] pr-11 pl-3.5 text-[15px] text-[var(--pub-text)] outline-none transition placeholder:text-[var(--pub-text-secondary)] focus:border-[var(--pub-accent)] focus:ring-2 focus:ring-[var(--pub-accent)]/20"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[var(--pub-text-secondary)] transition hover:text-[var(--pub-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:right-2 md:h-9 md:w-9"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || Boolean(quickLoading) || success}
                className="mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--pub-accent)] px-5 text-sm font-medium text-[var(--pub-accent-ink)] transition duration-150 hover:bg-[var(--pub-accent-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang xác thực...
                  </>
                ) : success ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Đăng nhập thành công
                  </>
                ) : (
                  <>
                    Đăng nhập
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {isDemoEnv && (
              <div className="mt-6 border-t border-[var(--pub-border)] pt-5">
                <div className="mb-3 flex items-center justify-between text-[13px] text-[var(--pub-text-secondary)]">
                  <span>Đăng nhập nhanh theo vai trò</span>
                  <span>Xác thực máy chủ</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {QUICK_ROLES.map((item) => {
                    const Icon = item.icon;
                    const busy = quickLoading === item.account;
                    return (
                      <button
                        key={item.account}
                        type="button"
                        disabled={loading || Boolean(quickLoading) || success}
                        onMouseEnter={() => onPrefetch?.()}
                        onClick={() => completeLogin(item.account, "", true)}
                        className="flex min-h-11 cursor-pointer flex-col items-start rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface-2)] p-3 text-left transition duration-150 hover:border-[var(--pub-accent)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <div className="flex w-full items-center justify-between">
                          <Icon className="h-4 w-4 text-[var(--pub-text)]" strokeWidth={1.75} aria-hidden="true" />
                          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--pub-accent)]" />}
                        </div>
                        <span className="mt-2 text-[13px] font-semibold text-[var(--pub-text)]">
                          {item.label}
                        </span>
                        <span className="mt-0.5 text-[13px] text-[var(--pub-text-secondary)]">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </main>

        <footer className="border-t border-[var(--pub-border)] py-4 text-center text-[13px] text-[var(--pub-text-secondary)]">
          Song Nhật · Phân tích phản hồi khách hàng
        </footer>
      </div>
    </div>
  );
}
