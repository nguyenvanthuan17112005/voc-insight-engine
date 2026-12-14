import React, { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { loginWithCredentials, loginWithDemoAccount } from "@/lib/api";
import type { RoleType } from "@/types/voc";

interface LoginPageProps {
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
    icon: Users,
  },
] as const;

export function LoginPage({ sessionNotice, onSuccess, onBackToSite, onPrefetch }: LoginPageProps) {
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

  return (
    <div className="min-h-screen bg-white text-[#1C1D1F]">
      <div className="mx-auto flex min-h-screen max-w-[1200px] flex-col justify-between border-x border-[#E8E8EA]">
        {/* Top Bar */}
        <header className="flex items-center justify-between border-b border-[#E8E8EA] px-5 py-4 sm:px-8">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#5A5D65] transition-colors hover:text-[#1C1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại trang chủ
          </button>

          <div className="flex items-center gap-2">
            <SongNhatMark size={22} variant="emerald" />
            <span className="text-base font-semibold text-[#1C1D1F]">Song Nhật</span>
          </div>
        </header>

        {/* Centered Login Card */}
        <main className="mx-auto flex w-full max-w-[460px] flex-1 items-center px-5 py-10">
          <div className="w-full rounded-xl border border-[#E8E8EA] bg-white p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#1C1D1F] sm:text-3xl">
                Đăng nhập
              </h1>
              <p className="mt-1.5 text-base text-[#5A5D65]">
                Không gian phân tích phản hồi khách hàng Song Nhật
              </p>
            </div>

            {sessionNotice && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-sm font-medium text-[#1C1D1F]"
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
                  className="h-11 w-full rounded-lg border border-[#E8E8EA] bg-white px-3.5 text-[15px] text-[#1C1D1F] outline-none transition placeholder:text-[#8A8D94] focus:border-[#3B5BDB] focus:ring-2 focus:ring-[#3B5BDB]/15"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-sm font-medium text-[#1C1D1F]"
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
                    className="h-11 w-full rounded-lg border border-[#E8E8EA] bg-white pr-11 pl-3.5 text-[15px] text-[#1C1D1F] outline-none transition placeholder:text-[#8A8D94] focus:border-[#3B5BDB] focus:ring-2 focus:ring-[#3B5BDB]/15"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-[#5A5D65] transition hover:text-[#1C1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || Boolean(quickLoading) || success}
                className="mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1C1D1F] px-5 text-sm font-medium text-white transition duration-150 hover:bg-[#323438] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65"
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
              <div className="mt-6 border-t border-[#E8E8EA] pt-5">
                <div className="mb-3 flex items-center justify-between text-[13px] text-[#5A5D65]">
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
                        className="flex cursor-pointer flex-col items-start rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] p-3 text-left transition duration-150 hover:border-[#3B5BDB]/50 hover:bg-[#EEF2FF]/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <div className="flex w-full items-center justify-between">
                          <Icon className="h-4 w-4 text-[#3B5BDB]" />
                          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3B5BDB]" />}
                        </div>
                        <span className="mt-2 text-[13px] font-semibold text-[#1C1D1F]">
                          {item.label}
                        </span>
                        <span className="mt-0.5 text-[13px] text-[#5A5D65]">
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

        <footer className="border-t border-[#E8E8EA] py-4 text-center text-[13px] text-[#5A5D65]">
          Song Nhật · Phân tích phản hồi khách hàng
        </footer>
      </div>
    </div>
  );
}
