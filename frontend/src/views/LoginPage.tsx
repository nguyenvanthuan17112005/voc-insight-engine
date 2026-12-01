import React, { useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { LoginHumanVoiceCanvas } from "@/components/landing/LoginHumanVoiceCanvas";
import { loginWithCredentials } from "@/lib/api";
import type { RoleType } from "@/types/voc";

interface LoginPageProps {
  sessionNotice?: string;
  onSuccess: (role: RoleType, username: string) => void;
  onBackToSite: () => void;
}

export function LoginPage({ sessionNotice, onSuccess, onBackToSite }: LoginPageProps) {
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resetSent, setResetSent] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError("Vui lòng nhập tên tài khoản (ví dụ: admin, reviewer hoặc viewer).");
      return;
    }
    if (!password) {
      setError("Vui lòng nhập mật khẩu để xác thực.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const session = await loginWithCredentials(username, password);
      onSuccess(session.role, session.username);
    } catch (err: any) {
      setError(err?.message || "Xác thực thất bại. Vui lòng kiểm tra lại thông tin.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !username.includes("@")) {
      setError("Vui lòng nhập đúng địa chỉ email doanh nghiệp để yêu cầu cấp lại quyền.");
      return;
    }
    setError("");
    setResetSent(true);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#040406] text-zinc-100 selection:bg-emerald-400 selection:text-black">
      {/* Minimal Header */}
      <header className="border-b border-white/10 bg-[#040406]/95 px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex cursor-pointer items-center gap-2 font-mono text-xs text-zinc-300 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại SongNhat.VoC
          </button>
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-zinc-400">
            <Lock className="h-3 w-3 text-emerald-400" /> Xác thực phiên làm việc
          </div>
        </div>
      </header>

      <main className="mx-auto grid min-h-[calc(100vh-53px)] max-w-[1320px] grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANEL: Human Voice ASCII Typography & Data Particles */}
        <aside className="relative flex flex-col justify-between border-b border-white/10 bg-[#050608] p-6 sm:p-10 lg:col-span-6 lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
            <span className="text-emerald-400">SONGNHAṬ · VOICE OF CUSTOMER</span>
            <span>BẢO MẬT RBAC</span>
          </div>

          <div className="my-6 flex flex-1 items-center justify-center">
            <div className="w-full max-w-[520px]">
              <LoginHumanVoiceCanvas />
            </div>
          </div>

          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">
              Chuyển hóa phản hồi thành minh chứng
            </div>
            <p className="text-xs leading-relaxed text-zinc-300">
              Quyền truy cập của bạn (Admin, Staff Reviewer hoặc Viewer) được máy chủ xác định trực tiếp từ tài khoản
              đăng nhập — đảm bảo phân tách dữ liệu khách hàng B2B và lịch sử kiểm duyệt.
            </p>
          </div>
        </aside>

        {/* RIGHT PANEL: Minimalist Dark Editorial Sign-In Form */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:col-span-6"
        >
          <div className="mx-auto w-full max-w-md">
            <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-400">
              {mode === "login" ? "Đăng nhập hệ thống" : "Khôi phục quyền truy cập"}
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white">
              {mode === "login" ? "Truy cập SongNhat Console" : "Đặt lại mật khẩu"}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">
              {mode === "login"
                ? "Nhập tài khoản nội bộ được cấp để vào Intelligence Workspace. Hệ thống không cho phép tự nâng quyền."
                : "Nhập email công ty đã đăng ký để gửi yêu cầu cấp lại phiên làm việc tới quản trị viên."}
            </p>

            {sessionNotice && !error && (
              <div
                role="status"
                className="mt-5 border border-amber-500/40 bg-amber-950/35 px-3.5 py-2.5 font-mono text-xs text-amber-200"
              >
                {sessionNotice}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 border border-red-500/50 bg-red-950/45 px-3.5 py-2.5 text-xs text-red-200"
              >
                {error}
              </div>
            )}

            {mode === "login" ? (
              <form key="login-form" onSubmit={handleLogin} noValidate className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-300"
                  >
                    Tài khoản / Email nội bộ
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin / reviewer / viewer"
                    className="w-full border border-white/20 bg-[#09090D] px-3.5 py-2.5 font-mono text-xs text-white outline-none transition focus:border-emerald-400"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="font-mono text-[11px] uppercase tracking-wider text-zinc-300"
                    >
                      Mật khẩu
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setResetSent(false);
                        setMode("forgot");
                      }}
                      className="cursor-pointer font-mono text-[11px] text-emerald-400 hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu"
                      className="w-full border border-white/20 bg-[#09090D] py-2.5 pr-10 pl-3.5 font-mono text-xs text-white outline-none transition focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer p-1 text-zinc-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 border border-white bg-white px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-black transition hover:border-emerald-400 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {loading ? "Đang xác thực..." : "Đăng nhập Workspace"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form key="forgot-form" onSubmit={handleForgot} noValidate className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-300"
                  >
                    Email công ty đã đăng ký
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="name@songnhat.vn"
                    className="w-full border border-white/20 bg-[#09090D] px-3.5 py-2.5 font-mono text-xs text-white outline-none transition focus:border-emerald-400"
                  />
                </div>

                {resetSent && (
                  <div
                    role="status"
                    className="border border-emerald-500/40 bg-emerald-950/40 px-3.5 py-3 text-xs text-emerald-200"
                  >
                    <div className="font-mono font-bold">ĐÃ GHI NHẬN YÊU CẦU</div>
                    <p className="mt-1 text-zinc-300">
                      Vui lòng liên hệ VoC Lead / Quản trị hệ thống để cấp lại quyền truy cập cho{" "}
                      <span className="font-mono text-white">{username}</span>.
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  className="flex w-full cursor-pointer items-center justify-center gap-2 border border-white bg-white px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-black transition hover:border-emerald-400 hover:bg-emerald-400"
                >
                  <KeyRound className="h-4 w-4" /> Gửi yêu cầu đặt lại
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setMode("login");
                  }}
                  className="w-full cursor-pointer border border-white/20 py-2.5 font-mono text-xs text-zinc-200 transition hover:border-white hover:text-white"
                >
                  ← Quay lại đăng nhập
                </button>
              </form>
            )}

            <div className="mt-6 border border-white/10 bg-[#07070A] p-3.5 font-mono text-[11px]">
              <div className="mb-2 flex items-center justify-between text-zinc-400">
                <span className="uppercase tracking-wider text-emerald-400">Tài khoản Demo (Rust Backend)</span>
                <span>Mật khẩu: bất kỳ</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["admin", "VoC Lead"],
                    ["reviewer", "Reviewer"],
                    ["viewer", "Viewer"],
                  ] as const
                ).map(([acc, lbl]) => (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError("");
                      setUsername(acc);
                      setPassword("songnhat-demo");
                    }}
                    className="cursor-pointer border border-white/15 bg-[#040406] px-2 py-1.5 text-left transition hover:border-emerald-400/70"
                  >
                    <div className="font-semibold text-white">{acc}</div>
                    <div className="text-[10px] text-zinc-400">{lbl}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[10.5px] text-zinc-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> XÁC THỰC PHÍA MÁY CHỦ
              </span>
              <span>KHÔNG GIẢ LẬP QUYỀN</span>
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
