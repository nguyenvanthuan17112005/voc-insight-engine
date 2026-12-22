import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { VoCIcon, type VoCIconName } from "@/components/landing/VoCIcon";
import { LoginIllustration } from "@/components/songnhat/LoginIllustration";
import { PasswordHelp } from "@/components/songnhat/PasswordHelp";
import { fetchDemoAccountsEnabled, loginWithCredentials, loginWithDemoAccount } from "@/lib/api";
import type { GuideRoleId } from "@/lib/portalRouting";
import type { RoleType } from "@/types/voc";
import "./LoginPage.css";

interface LoginPageProps {
  dark?: boolean;
  onToggleDark?: () => void;
  sessionNotice?: string;
  onSuccess: (role: RoleType, username: string) => void;
  onBackToSite: () => void;
  onOpenHelp?: () => void;
  onOpenGuideRole?: (role: GuideRoleId) => void;
  onPrefetch?: () => void;
  enteredFromHome?: boolean;
}

const QUICK_ROLES: readonly {
  account: string;
  label: string;
  hint: string;
  iconName: VoCIconName;
}[] = [
  {
    account: "administrator",
    label: "Quản trị viên",
    hint: "Toàn quyền",
    iconName: "user-gear",
  },
  {
    account: "reviewer",
    label: "Kiểm duyệt viên",
    hint: "Duyệt nhãn",
    iconName: "list-checks",
  },
  {
    account: "analyst",
    label: "Phân tích viên",
    hint: "Phân tích",
    iconName: "chart-bar",
  },
];

function mapLoginErrorMessage(err: unknown): string {
  if (err instanceof TypeError) {
    return "Không thể kết nối đến máy chủ. Vui lòng thử lại.";
  }
  const msg = err instanceof Error ? err.message : String(err || "");
  if (/failed to fetch|networkerror|load failed|network|kết nối/i.test(msg)) {
    return "Không thể kết nối đến máy chủ. Vui lòng thử lại.";
  }
  if (/hết hạn|expired/i.test(msg)) {
    return "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.";
  }
  if (/chưa sẵn sàng|502|503|500|không khả dụng|internal/i.test(msg)) {
    return "Hệ thống tạm thời không khả dụng. Vui lòng thử lại sau.";
  }
  return "Tên đăng nhập hoặc mật khẩu chưa đúng.";
}

export function LoginPage({
  dark = false,
  onToggleDark,
  sessionNotice,
  onSuccess,
  onBackToSite,
  onPrefetch,
  enteredFromHome = false,
}: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [quickLoading, setQuickLoading] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [formInteracted, setFormInteracted] = useState(false);

  const usernameRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const loginReqIdRef = useRef(0);
  const reducedMotion = Boolean(useReducedMotion());
  const pauseDecorativeMotion = formInteracted || username.length > 0 || password.length > 0;

  // Quick demo login shows only when the build turns it on (VITE_DEMO_LOGIN=true) AND the server
  // confirms demo accounts are enabled. Until both are known it stays hidden, so it never flashes.
  const [demoAllowed, setDemoAllowed] = useState(false);
  useEffect(() => {
    if (import.meta.env.VITE_DEMO_LOGIN !== "true") return;
    let alive = true;
    fetchDemoAccountsEnabled().then((ok) => {
      if (alive) setDemoAllowed(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  const completeLogin = async (account: string, secret: string, isQuick = false) => {
    if (loading || quickLoading || success) return;

    const reqId = ++loginReqIdRef.current;
    if (isQuick) {
      setQuickLoading(account);
    } else {
      setLoading(true);
    }
    setSubmitError("");

    try {
      const session = isQuick
        ? await loginWithDemoAccount(account.trim())
        : await loginWithCredentials(account.trim(), secret);
      if (reqId !== loginReqIdRef.current) return;
      setSuccess(true);
      onSuccess(session.role, session.username);
    } catch (err: unknown) {
      if (reqId !== loginReqIdRef.current) return;
      setSubmitError(mapLoginErrorMessage(err));
    } finally {
      if (reqId === loginReqIdRef.current) {
        setLoading(false);
        setQuickLoading(null);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || quickLoading || success) return;

    const nextUserErr = !username.trim() ? "Vui lòng nhập tên đăng nhập." : "";
    const nextPassErr = !password ? "Vui lòng nhập mật khẩu." : "";
    setUsernameError(nextUserErr);
    setPasswordError(nextPassErr);
    setSubmitError("");

    if (nextUserErr) {
      usernameRef.current?.focus();
      return;
    }
    if (nextPassErr) {
      passwordRef.current?.focus();
      return;
    }
    await completeLogin(username, password, false);
  };

  const handleTogglePasswordVisibility = () => {
    const input = passwordRef.current;
    const wasActive = typeof document !== "undefined" && document.activeElement === input;
    const start = input?.selectionStart ?? null;
    const end = input?.selectionEnd ?? null;

    setShowPassword((prev) => !prev);

    if (wasActive && input) {
      window.requestAnimationFrame(() => {
        input.focus();
        if (start !== null && end !== null) {
          try {
            input.setSelectionRange(start, end);
          } catch {
            // ignore if input type transition temporarily rejects selectionRange
          }
        }
      });
    }
  };

  const handlePasswordModifierCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(Boolean(e.getModifierState("CapsLock")));
    }
  };

  const themeAriaLabel = dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";

  return (
    <div className={`pub-theme-root vocGate${dark ? " night" : ""}`}>
      <div className="vocShell">
        <LoginIllustration
          inputFocused={pauseDecorativeMotion}
          brand={
            <div className="vocBrand">
              <SongNhatMark size={42} variant="obsidian" />
              <div>
                <b>Song Nhật</b>
                <small>Phân tích phản hồi khách hàng</small>
              </div>
            </div>
          }
        />

        <main>
          <div className="tools">
            <button type="button" id="back" onClick={onBackToSite}>
              <VoCIcon name="arrow-left" size={18} variant="regular" className="vocBackIcon" />
              Quay lại trang chủ
            </button>

            {onToggleDark && (
              <button
                type="button"
                id="theme"
                onClick={onToggleDark}
                aria-label={themeAriaLabel}
                aria-pressed={Boolean(dark)}
                title={themeAriaLabel}
              >
                <VoCIcon
                  key={dark ? "sun" : "moon"}
                  name={dark ? "sun" : "moon"}
                  size={19}
                  variant="regular"
                  className="vocThemeIcon pub-theme-icon"
                />
                <span>{dark ? "Sáng" : "Tối"}</span>
              </button>
            )}
          </div>
          <div className="vocMobileBrand">
            <SongNhatMark size={30} variant="emerald" />
            <span>Song Nhật</span>
          </div>

          <motion.section
            initial={
              enteredFromHome && !reducedMotion ? { opacity: 0, y: 12 } : false
            }
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: enteredFromHome && !reducedMotion ? 0.38 : 0,
              delay: enteredFromHome && !reducedMotion ? 0.18 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <h1>Đăng nhập</h1>
            <p>Sử dụng tài khoản nội bộ Song Nhật để đăng nhập.</p>

            {sessionNotice && (
              <div role="status">
                <AlertCircle className="vocNoticeIcon" aria-hidden="true" />
                <span>{sessionNotice}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="on" noValidate>
              <div>
                <label htmlFor="login-username">Tên đăng nhập</label>
                <input
                  ref={usernameRef}
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-invalid={Boolean(usernameError)}
                  aria-describedby={usernameError ? "login-username-error" : undefined}
                  value={username}
                  onFocus={() => {
                    setFormInteracted(true);
                    onPrefetch?.();
                  }}
                  onChange={(e) => {
                    setFormInteracted(true);
                    setUsername(e.target.value);
                    if (usernameError) setUsernameError("");
                    if (submitError) setSubmitError("");
                  }}
                  placeholder="Nhập tài khoản nội bộ"
                />
                {usernameError && (
                  <p id="login-username-error" className="vocFieldError" role="status">
                    {usernameError}
                  </p>
                )}
              </div>

              <div>
                <div className="vocPasswordRow">
                  <label htmlFor="login-password">Mật khẩu</label>
                  <PasswordHelp />
                </div>
                <div>
                  <input
                    ref={passwordRef}
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby={
                      [
                        passwordError ? "login-password-error" : "",
                        capsLockOn ? "login-capslock-hint" : "",
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                    value={password}
                    onFocus={() => setFormInteracted(true)}
                    onBlur={() => setCapsLockOn(false)}
                    onKeyDown={handlePasswordModifierCheck}
                    onKeyUp={handlePasswordModifierCheck}
                    onChange={(e) => {
                      setFormInteracted(true);
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError("");
                      if (submitError) setSubmitError("");
                    }}
                    placeholder="Nhập mật khẩu"
                  />
                  <button
                    type="button"
                    id="show"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={handleTogglePasswordVisibility}
                  >
                    <VoCIcon
                      name={showPassword ? "eye-slash" : "eye"}
                      size={19}
                      variant="regular"
                    />
                  </button>
                </div>
                {passwordError && (
                  <p id="login-password-error" className="vocFieldError" role="status">
                    {passwordError}
                  </p>
                )}
                {capsLockOn && (
                  <p id="login-capslock-hint" className="vocCapsHint" role="status" aria-live="polite">
                    Caps Lock đang bật
                  </p>
                )}
              </div>

              {submitError && (
                <div role="alert">
                  <AlertCircle className="vocNoticeIcon" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <button
                type="submit"
                aria-busy={loading}
                disabled={loading || Boolean(quickLoading) || success}
              >
                {loading ? (
                  <>
                    <Loader2 className="vocSpin" aria-hidden="true" />
                    Đang đăng nhập…
                  </>
                ) : success ? (
                  <>
                    <CheckCircle2 aria-hidden="true" />
                    Đăng nhập thành công
                  </>
                ) : (
                  <>
                    Đăng nhập{" "}
                    <VoCIcon name="sign-in" size={19} variant="regular" className="vocSubmitIcon" />
                  </>
                )}
              </button>
            </form>

            {demoAllowed && (
              <div className="roleBox">
                <div>
                  <span>Đăng nhập nhanh (Demo)</span>
                </div>
                <div>
                  {QUICK_ROLES.map((item) => {
                    const busy = quickLoading === item.account;
                    return (
                      <button
                        key={item.account}
                        type="button"
                        disabled={loading || Boolean(quickLoading) || success}
                        onMouseEnter={() => onPrefetch?.()}
                        onClick={() => completeLogin(item.account, "", true)}
                      >
                        {busy ? (
                          <Loader2 className="vocSpin vocRoleIcon" aria-hidden="true" />
                        ) : (
                          <VoCIcon
                            name={item.iconName}
                            size={25}
                            variant="duotone"
                            className="vocRoleIcon"
                          />
                        )}
                        <span>{item.label}</span>
                        <span>{item.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.section>
        </main>
      </div>
    </div>
  );
}
