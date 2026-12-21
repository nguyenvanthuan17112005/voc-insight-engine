import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  CopilotSkeleton,
  ListDetailSkeleton,
  OverviewSkeleton,
  RouteTransition,
  TableSkeleton,
  VoiceWaveLoader,
  WorkspaceProgressBar,
  useDelayedLoading,
} from "@/components/loading";
import type { FilterState } from "@/components/layout/FilterBar";
import type { DensityMode } from "@/components/layout/Topbar";
import { Card } from "@/components/ui/card";

const EvidenceDrawer = lazy(() =>
  import("@/components/EvidenceDrawer").then((m) => ({ default: m.EvidenceDrawer })),
);
const FilterBar = lazy(() =>
  import("@/components/layout/FilterBar").then((m) => ({ default: m.FilterBar })),
);
const Sidebar = lazy(() =>
  import("@/components/layout/Sidebar").then((m) => ({ default: m.Sidebar })),
);
const Topbar = lazy(() =>
  import("@/components/layout/Topbar").then((m) => ({ default: m.Topbar })),
);
import {
  apiRequest,
  getSessionAuth,
  logoutSession,
  restoreSession,
  type VocSession,
} from "@/lib/api";
import {
  isViewAllowedForRole,
  normalizeFrontendRole,
  parsePortalLocation,
  resolvePostAuthDestination,
  type GuideRoleId,
  type GuideSectionId,
} from "@/lib/portalRouting";
import { ROLE_LABEL, label } from "@/lib/labels";
import { cancelActiveSurfaceTransition, runSurfaceTransition } from "@/lib/surfaceTransition";
import { VI_VN } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { AIProviderInfo, FeedbackItem, OverviewData, RoleType, ViewType } from "@/types/voc";
import { LandingPage } from "@/views/LandingPage";
import { LoginPage } from "@/views/LoginPage";
import type { PublicRoute } from "@/components/landing/PublicNav";

const OverviewView = lazy(() => import("@/views/OverviewView").then((m) => ({ default: m.OverviewView })));
const ExplorerView = lazy(() => import("@/views/ExplorerView").then((m) => ({ default: m.ExplorerView })));
const ThemesView = lazy(() => import("@/views/ThemesView").then((m) => ({ default: m.ThemesView })));
const ReviewView = lazy(() => import("@/views/ReviewView").then((m) => ({ default: m.ReviewView })));
const IntakeView = lazy(() => import("@/views/IntakeView").then((m) => ({ default: m.IntakeView })));
const ReportsView = lazy(() => import("@/views/ReportsView").then((m) => ({ default: m.ReportsView })));
const GovernanceView = lazy(() => import("@/views/GovernanceView").then((m) => ({ default: m.GovernanceView })));
const CopilotView = lazy(() => import("@/views/CopilotView").then((m) => ({ default: m.CopilotView })));

const prefetchWorkspace = () => {
  void import("@/views/OverviewView");
};

const PUBLIC_ROUTE_LABELS: Record<PublicRoute, string> = {
  landing: "Tổng quan",
  about: "Giới thiệu",
};

const WS_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function ViewSkeleton({ view }: { view: ViewType }) {
  if (view === "explorer" || view === "priority" || view === "review") {
    return <ListDetailSkeleton />;
  }
  if (view === "reports" || view === "governance" || view === "intake") {
    return <TableSkeleton />;
  }
  if (view === "copilot") {
    return <CopilotSkeleton />;
  }
  return <OverviewSkeleton />;
}

function DelayedPublicFallback({ label }: { label: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setShow(true), 150);
    return () => window.clearTimeout(t);
  }, []);
  if (!show) return <div className="min-h-screen bg-[var(--pub-bg)]" />;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--pub-bg)]">
      <VoiceWaveLoader size="lg" label={label} className="text-base font-medium text-[var(--pub-text)]" />
      <span className="text-sm text-[var(--pub-text-secondary)]">Đang mở…</span>
    </div>
  );
}

const DEFAULT_FILTERS: FilterState = {
  period: "all",
  site: "all",
  channel: "all",
  product_id: "all",
  theme_id: "all",
  sentiment: "all",
  q: "",
  page: 1,
  hide_spam: true,
};

function MinimalSessionCheck() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div
      data-testid="session-checking"
      className="pub-theme-root flex min-h-screen items-center justify-center bg-[var(--pub-bg)] text-[var(--pub-text)]"
    >
      {visible && (
        <span className="text-sm font-medium text-[var(--pub-text-secondary)]">
          Đang kiểm tra phiên làm việc
        </span>
      )}
    </div>
  );
}

type SurfaceMode = PublicRoute | "login" | "workspace" | "unauthorized";
type AuthStatus = "checking" | "authenticated" | "unauthenticated" | "unauthorized";

export default function App() {
  const initialParsed = parsePortalLocation(
    typeof window !== "undefined" ? window.location.hash : "",
  );
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() => {
    const hasHint =
      Boolean(getSessionAuth()) ||
      (typeof document !== "undefined" && document.cookie.includes("voc_session"));
    if (initialParsed.kind === "guide") {
      return getSessionAuth() ? "authenticated" : "unauthenticated";
    }
    if (!hasHint && initialParsed.kind !== "workspace") {
      return "unauthenticated";
    }
    return "checking";
  });
  const [sessionUser, setSessionUser] = useState<VocSession | null>(() => getSessionAuth());
  const [surfaceMode, setSurfaceMode] = useState<SurfaceMode>(() => {
    if (initialParsed.kind === "guide") return "landing";
    return "login";
  });
  const [loginEnteredFromHome, setLoginEnteredFromHome] = useState(false);
  const suppressHashSyncRef = useRef(false);
  const [guideRole, setGuideRole] = useState<GuideRoleId>(() =>
    initialParsed.kind === "guide" && initialParsed.guideRole ? initialParsed.guideRole : "admin",
  );
  const [guideScrollTarget, setGuideScrollTarget] = useState<GuideSectionId | null>(() =>
    initialParsed.kind === "guide" ? initialParsed.section : null,
  );
  const pendingViewRef = useRef<ViewType | null>(
    initialParsed.kind === "workspace" ? initialParsed.view : null,
  );
  const [view, setView] = useState<ViewType>("overview");
  const [role, setRole] = useState<RoleType>(() => {
    return normalizeFrontendRole(getSessionAuth()?.role) || "analyst";
  });
  const [sessionNotice, setSessionNotice] = useState<string>("");
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem("voc-theme");
    if (saved === "dark" || saved === "light") return saved === "dark";
    return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  });
  const [density, setDensity] = useState<DensityMode>(
    () => (localStorage.getItem("voc_density") === "compact" ? "compact" : "comfortable")
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    const saved = localStorage.getItem("voc_sidebar_collapsed");
    if (saved !== null) return saved === "true";
    return typeof window !== "undefined" && window.innerWidth >= 768 && window.innerWidth < 1280;
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [reviewHideSpam, setReviewHideSpam] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [toasts, setToasts] = useState<Array<{ id: number; msg: string }>>([]);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const delayedContentDim = useDelayedLoading(loading && Boolean(overview), 150, 300);
  const [explorerData, setExplorerData] = useState<{ total: number; items: FeedbackItem[] }>({ total: 0, items: [] });
  const [reviewQueue, setReviewQueue] = useState<{ total_matching: number; priority_total?: number; items: FeedbackItem[] }>({
    total_matching: 0,
    items: [],
  });
  const [intakeData, setIntakeData] = useState<any>(null);
  const [reportsData, setReportsData] = useState<any>(null);
  const [actionsList, setActionsList] = useState<any[]>([]);
  const [govData, setGovData] = useState<any>(null);
  const [providers, setProviders] = useState<AIProviderInfo[]>([]);
  const [evalSummary, setEvalSummary] = useState<any>(null);
  const [intelData, setIntelData] = useState<any>(null);
  const [drawerItem, setDrawerItem] = useState<FeedbackItem | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("voc-theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    localStorage.setItem("voc_density", density);
  }, [density]);

  useEffect(() => {
    localStorage.setItem("voc_sidebar_collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (surfaceMode !== "workspace") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "[") {
        setSidebarCollapsed((c) => !c);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [surfaceMode]);

  const clearWorkspaceData = useCallback(() => {
    setOverview(null);
    setExplorerData({ total: 0, items: [] });
    setReviewQueue({ total_matching: 0, items: [] });
    setIntakeData(null);
    setReportsData(null);
    setActionsList([]);
    setGovData(null);
    setProviders([]);
    setEvalSummary(null);
    setIntelData(null);
    setDrawerItem(null);
    setErrorMsg("");
  }, []);

  // Initial session restoration on mount (avoids flashing Login when a valid session exists)
  useEffect(() => {
    let cancelled = false;
    const parsed = parsePortalLocation(window.location.hash);
    const hasSessionHint =
      Boolean(getSessionAuth()) ||
      (typeof document !== "undefined" && document.cookie.includes("voc_session"));

    if (!hasSessionHint && parsed.kind !== "workspace") {
      setSessionUser(null);
      setAuthStatus("unauthenticated");
      if (parsed.kind === "root" || parsed.kind === "login") {
        window.history.replaceState(null, "", "#login");
        setSurfaceMode("login");
      }
      return;
    }

    restoreSession().then((res) => {
      if (cancelled) return;
      if (res.status === "authenticated") {
        const canonicalRole = normalizeFrontendRole(res.session.role);
        setSessionUser(res.session);
        if (!canonicalRole) {
          setAuthStatus("unauthorized");
          if (parsed.kind === "root" || parsed.kind === "login" || parsed.kind === "workspace") {
            setSurfaceMode("unauthorized");
          }
          return;
        }
        setRole(canonicalRole);
        setAuthStatus("authenticated");
        if (parsed.kind === "root" || parsed.kind === "login" || parsed.kind === "workspace") {
          const requested = parsed.kind === "workspace" ? parsed.view : pendingViewRef.current;
          const dest = resolvePostAuthDestination(canonicalRole, requested);
          pendingViewRef.current = null;
          setView(dest.view);
          window.history.replaceState(null, "", `#workspace/${dest.view}`);
          setSurfaceMode("workspace");
          if (dest.deniedRequested) {
            showToast("Bạn không có quyền truy cập mục vừa chọn. Đã chuyển về trang mặc định.");
          }
        }
        return;
      }

      setSessionUser(null);
      setAuthStatus("unauthenticated");

      if (res.status === "unauthenticated") {
        if (res.expired) {
          setSessionNotice("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.");
        } else if (parsed.kind === "workspace") {
          setSessionNotice("Vui lòng đăng nhập để truy cập không gian làm việc.");
        }
      } else if (res.status === "network_error") {
        setSessionNotice(res.message);
      }

      if (parsed.kind === "root" || parsed.kind === "login" || parsed.kind === "workspace") {
        if (parsed.kind === "workspace") {
          pendingViewRef.current = parsed.view;
        }
        window.history.replaceState(null, "", "#login");
        setSurfaceMode("login");
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const syncFromHash = () => {
      if (suppressHashSyncRef.current) {
        suppressHashSyncRef.current = false;
        return;
      }
      cancelActiveSurfaceTransition();
      setLoginEnteredFromHome(false);
      const parsed = parsePortalLocation(window.location.hash);
      const hasSession = authStatus === "authenticated" && Boolean(getSessionAuth());

      if (parsed.kind === "workspace") {
        if (authStatus === "unauthorized") {
          setSurfaceMode("unauthorized");
          return;
        }
        if (hasSession) {
          const dest = resolvePostAuthDestination(role, parsed.view);
          setView(dest.view);
          setSurfaceMode("workspace");
          if (dest.deniedRequested) {
            window.history.replaceState(null, "", `#workspace/${dest.view}`);
            showToast("Bạn không có quyền truy cập mục này.");
          }
        } else {
          pendingViewRef.current = parsed.view;
          setSessionNotice("Vui lòng đăng nhập để truy cập không gian làm việc.");
          window.history.replaceState(null, "", "#login");
          setSurfaceMode("login");
        }
        return;
      }

      if (parsed.kind === "root") {
        if (authStatus === "unauthorized") {
          setSurfaceMode("unauthorized");
        } else if (hasSession) {
          const dest = resolvePostAuthDestination(role, null);
          setView(dest.view);
          window.history.replaceState(null, "", `#workspace/${dest.view}`);
          setSurfaceMode("workspace");
        } else {
          window.history.replaceState(null, "", "#login");
          setSurfaceMode("login");
        }
        return;
      }

      if (parsed.kind === "login") {
        if (authStatus === "unauthorized") {
          setSurfaceMode("unauthorized");
        } else if (hasSession) {
          const dest = resolvePostAuthDestination(role, pendingViewRef.current);
          pendingViewRef.current = null;
          setView(dest.view);
          window.history.replaceState(null, "", `#workspace/${dest.view}`);
          setSurfaceMode("workspace");
        } else {
          setSurfaceMode("login");
        }
        return;
      }

      if (parsed.kind === "guide") {
        if (parsed.guideRole) {
          setGuideRole(parsed.guideRole);
        }
        setGuideScrollTarget(parsed.section);
        setSurfaceMode("landing");
        return;
      }
    };
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [authStatus, role]);

  const showToast = (msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, msg }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  const toggleDarkTheme = () => {
    const nextDark = !dark;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const startVT = (document as any).startViewTransition?.bind(document);
    if (startVT && !prefersReduced) {
      startVT(() => {
        setDark(nextDark);
      });
    } else {
      setDark(nextDark);
    }
  };

  const loadView = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const ovQ = new URLSearchParams({
        period: filters.period,
        site: filters.site,
        channel: filters.channel,
        product_id: filters.product_id,
      });
      if (view === "overview") {
        setOverview(await apiRequest<OverviewData>(`/api/overview?${ovQ}`, role));
      } else if (view === "explorer" || view === "priority") {
        if (!overview) setOverview(await apiRequest<OverviewData>(`/api/overview?${ovQ}`, role));
        const eq = new URLSearchParams({
          period: filters.period,
          site: filters.site,
          channel: filters.channel,
          product_id: filters.product_id,
          theme_id: filters.theme_id,
          sentiment: filters.sentiment,
          priority_only: view === "priority" ? "true" : "false",
          hide_spam: filters.hide_spam ? "true" : "false",
          q: filters.q,
          page: String(filters.page),
          page_size: "20",
        });
        setExplorerData(await apiRequest(`/api/explorer?${eq}`, role));
      } else if (view === "themes") {
        const [ov, pv, ev] = await Promise.all([
          apiRequest<OverviewData>(`/api/overview?${ovQ}`, role),
          apiRequest<{ providers: AIProviderInfo[] }>("/api/ai/providers", role),
          apiRequest<any>("/api/ai/evaluation", role).catch(() => null),
        ]);
        setOverview(ov);
        setProviders(pv.providers || []);
        setEvalSummary(ev);
      } else if (view === "review") {
        setReviewQueue(
          await apiRequest(`/api/review/queue?mode=needs_review&limit=25&hide_spam=${reviewHideSpam ? "true" : "false"}`, role),
        );
      } else if (view === "intake") {
        setIntakeData(await apiRequest("/api/intake", role));
      } else if (view === "reports") {
        const [rep, act] = await Promise.all([
          apiRequest("/api/reports", role),
          apiRequest("/api/actions", role),
        ]);
        setReportsData(rep);
        setActionsList(act.actions || []);
      } else if (view === "governance") {
        setGovData(await apiRequest("/api/governance", role));
      } else if (view === "copilot") {
        setIntelData(await apiRequest("/api/intelligence/summary", role));
      }
    } catch (e: any) {
      setErrorMsg(e.message);
    } finally {
      setLoading(false);
    }
  }, [filters, overview, reviewHideSpam, role, view]);

  useEffect(() => {
    if (surfaceMode !== "workspace") return;
    loadView();
  }, [surfaceMode, view, role, filters.period, filters.site, filters.channel, filters.product_id, filters.theme_id, filters.sentiment, filters.page, filters.hide_spam, reviewHideSpam]);

  const openItemDrawer = async (recordId: string) => {
    try {
      setDrawerItem(await apiRequest<FeedbackItem>(`/api/item/${encodeURIComponent(recordId)}`, role));
    } catch (e: any) {
      showToast(`Lỗi: ${e.message}`);
    }
  };

  useEffect(() => {
    const onExpired = () => {
      clearWorkspaceData();
      setAuthStatus("unauthenticated");
      setSessionUser(null);
      setSessionNotice("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.");
      window.history.replaceState(null, "", "#login");
      setSurfaceMode("login");
    };
    window.addEventListener("voc:session-expired", onExpired);
    return () => window.removeEventListener("voc:session-expired", onExpired);
  }, [clearWorkspaceData]);

  const enterWorkspaceOrLogin = () => {
    if (authStatus === "unauthorized") {
      setSurfaceMode("unauthorized");
      return;
    }
    if (authStatus === "authenticated" && getSessionAuth()) {
      const dest = resolvePostAuthDestination(role, pendingViewRef.current);
      pendingViewRef.current = null;
      setView(dest.view);
      window.location.hash = `workspace/${dest.view}`;
      setSurfaceMode("workspace");
    } else {
      setSessionNotice("Vui lòng đăng nhập để truy cập không gian làm việc.");
      window.location.hash = "login";
      setSurfaceMode("login");
    }
  };

  const openGuideSection = (section: GuideSectionId, roleTab?: GuideRoleId) => {
    if (roleTab) {
      setGuideRole(roleTab);
    }
    setGuideScrollTarget(section);
    if (roleTab) {
      window.location.hash = `guide/${roleTab}`;
    } else if (section === "help") {
      window.location.hash = "help";
    } else if (section === "questions") {
      window.location.hash = "questions";
    } else if (section === "roles") {
      window.location.hash = "roles";
    } else {
      window.location.hash = "about";
    }
    setSurfaceMode("landing");
  };

  const navigatePublic = (_route: PublicRoute) => {
    openGuideSection("top");
  };

  const openLogin = () => {
    if (authStatus === "authenticated" && getSessionAuth()) {
      enterWorkspaceOrLogin();
      return;
    }
    if (surfaceMode === "landing") {
      runSurfaceTransition("to-login", () => {
        suppressHashSyncRef.current = true;
        window.location.hash = "login";
        setLoginEnteredFromHome(true);
        setSurfaceMode("login");
      });
      return;
    }
    window.location.hash = "login";
    setLoginEnteredFromHome(false);
    setSurfaceMode("login");
  };

  const handleSelectView = (nextView: ViewType) => {
    if (!isViewAllowedForRole(role, nextView)) {
      showToast("Bạn không có quyền truy cập mục này.");
      return;
    }
    setView(nextView);
    window.location.hash = `workspace/${nextView}`;
  };

  const handleSignOut = async () => {
    await logoutSession();
    clearWorkspaceData();
    pendingViewRef.current = null;
    setAuthStatus("unauthenticated");
    setSessionUser(null);
    setSessionNotice("Bạn đã đăng xuất phiên làm việc.");
    window.history.replaceState(null, "", "#login");
    setSurfaceMode("login");
    showToast("Đã đăng xuất phiên làm việc");
  };

  if (authStatus === "checking") {
    return (
      <MotionConfig reducedMotion="user">
        <MinimalSessionCheck />
      </MotionConfig>
    );
  }

  if (surfaceMode === "unauthorized" || authStatus === "unauthorized") {
    return (
      <MotionConfig reducedMotion="user">
        <div
          data-testid="unauthorized-state"
          className="pub-theme-root flex min-h-screen items-center justify-center bg-[var(--pub-bg)] px-5 py-12 text-[var(--pub-text)]"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--pub-border)] bg-[var(--pub-surface)] p-7 shadow-sm">
            <h1 className="font-display text-2xl font-semibold text-[var(--pub-text)]">
              Tài khoản chưa được cấp quyền hợp lệ
            </h1>
            <p className="mt-3 text-[15px] leading-[1.6] text-[var(--pub-text-secondary)]">
              Tài khoản{" "}
              <span className="font-medium text-[var(--pub-text)]">
                {sessionUser?.username || "hiện tại"}
              </span>{" "}
              chưa có vai trò phù hợp để truy cập không gian làm việc. Vui lòng liên hệ quản trị viên phụ trách hệ thống tại Song Nhật để kiểm tra quyền.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-11 cursor-pointer rounded-lg bg-[var(--pub-accent)] px-4 py-2.5 text-sm font-medium text-[var(--pub-accent-ink)] transition hover:bg-[var(--pub-accent-hover)]"
              >
                Đăng xuất
              </button>
              <button
                type="button"
                onClick={() => openGuideSection("top")}
                className="min-h-11 cursor-pointer rounded-lg border border-[var(--pub-border)] bg-[var(--pub-bg)] px-4 py-2.5 text-sm font-medium text-[var(--pub-text)] transition hover:bg-[var(--pub-surface-2)]"
              >
                Hướng dẫn sử dụng
              </button>
            </div>
          </div>
        </div>
      </MotionConfig>
    );
  }

  if (surfaceMode === "landing" || surfaceMode === "about") {
    return (
      <MotionConfig reducedMotion="user">
        <RouteTransition routeKey={surfaceMode} targetLabel={PUBLIC_ROUTE_LABELS[surfaceMode]}>
          <Suspense fallback={<DelayedPublicFallback label={PUBLIC_ROUTE_LABELS[surfaceMode]} />}>
            <LandingPage
              dark={dark}
              onToggleDark={toggleDarkTheme}
              onNavigate={navigatePublic}
              onOpenLogin={openLogin}
              onEnterWorkspace={enterWorkspaceOrLogin}
              isAuthenticated={authStatus === "authenticated"}
              activeGuideRole={guideRole}
              onSelectGuideRole={setGuideRole}
              scrollTarget={guideScrollTarget}
              onClearScrollTarget={() => setGuideScrollTarget(null)}
            />
          </Suspense>
        </RouteTransition>
      </MotionConfig>
    );
  }

  if (surfaceMode === "login") {
    return (
      <MotionConfig reducedMotion="user">
        <LoginPage
          dark={dark}
          enteredFromHome={loginEnteredFromHome}
          onToggleDark={toggleDarkTheme}
          sessionNotice={sessionNotice}
          onPrefetch={() => {
            prefetchWorkspace();
          }}
          onBackToSite={() => {
            runSurfaceTransition("to-home", () => {
              suppressHashSyncRef.current = true;
              setSessionNotice("");
              setLoginEnteredFromHome(false);
              openGuideSection("top");
            });
          }}
          onOpenHelp={() => {
            runSurfaceTransition("to-home", () => {
              suppressHashSyncRef.current = true;
              setSessionNotice("");
              setLoginEnteredFromHome(false);
              openGuideSection("help");
            });
          }}
          onOpenGuideRole={(guideRoleId) => {
            runSurfaceTransition("to-home", () => {
              suppressHashSyncRef.current = true;
              setSessionNotice("");
              setLoginEnteredFromHome(false);
              openGuideSection("roles", guideRoleId);
            });
          }}
          onSuccess={(chosenRole, username) => {
            const canonicalRole = normalizeFrontendRole(chosenRole);
            setSessionNotice("");
            setSessionUser({ role: chosenRole, username });
            if (!canonicalRole) {
              setAuthStatus("unauthorized");
              setSurfaceMode("unauthorized");
              return;
            }
            const dest = resolvePostAuthDestination(canonicalRole, pendingViewRef.current);
            pendingViewRef.current = null;
            setRole(canonicalRole);
            setAuthStatus("authenticated");
            setView(dest.view);
            window.history.replaceState(null, "", `#workspace/${dest.view}`);
            setSurfaceMode("workspace");
            if (dest.deniedRequested) {
              showToast("Bạn không có quyền truy cập mục vừa chọn. Đã chuyển về trang mặc định.");
            } else {
              showToast(`Đã đăng nhập với vai trò ${label(ROLE_LABEL, canonicalRole)}`);
            }
          }}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div
      data-density={density}
      className={`flex ${
        view === "copilot" ? "h-dvh overflow-hidden" : "min-h-screen"
      } bg-[#FAF9F6] text-slate-900 transition-colors dark:bg-[#111318] dark:text-zinc-100`}
    >
      <div>
        <Suspense fallback={null}>
          <Sidebar
            view={view}
            role={role}
            overview={overview}
            mobileOpen={mobileOpen}
            collapsed={sidebarCollapsed}
            loadingView={delayedContentDim ? view : null}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onCloseMobile={() => setMobileOpen(false)}
            onSelectView={handleSelectView}
            onBackToSite={() => {
              openGuideSection("top");
            }}
            onSignOut={handleSignOut}
          />
        </Suspense>
      </div>

      <div className={`flex min-w-0 flex-1 flex-col ${view === "copilot" ? "min-h-0 overflow-hidden" : ""}`}>
        <Suspense fallback={null}>
          <Topbar
            view={view}
            overview={overview}
            dark={dark}
            density={density}
            loading={loading}
            onToggleDark={toggleDarkTheme}
            onToggleDensity={() => setDensity((d) => (d === "comfortable" ? "compact" : "comfortable"))}
            onOpenMobile={() => setMobileOpen(true)}
            onRefresh={loadView}
            onGoReports={() => setView("reports")}
            onGoExplorer={() => setView("explorer")}
          />
        </Suspense>
        <WorkspaceProgressBar loading={loading} />

        <main
          aria-busy={loading}
          className={
            view === "copilot"
              ? "ws-readable flex min-h-0 w-full flex-1 flex-col overflow-hidden"
              : "ws-readable w-full px-4 py-5 lg:px-7"
          }
        >
          <div role="status" aria-live="polite" className="sr-only">
            {loading ? `Đang tải ${VI_VN.nav[view]}…` : ""}
          </div>

          {(view === "overview" || view === "explorer") && (
            <Suspense fallback={null}>
              <FilterBar
                filters={filters}
                overview={overview}
                onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
                onRefresh={loadView}
                onReset={() => setFilters(DEFAULT_FILTERS)}
              />
            </Suspense>
          )}

          {errorMsg && (
            <Card className="mb-4 border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              Lỗi tải dữ liệu: {errorMsg}
            </Card>
          )}

          {view === "overview" && !overview && <OverviewSkeleton />}

          <div
            className={`${
              view === "copilot" ? "flex min-h-0 flex-1 flex-col " : ""
            }${delayedContentDim ? "opacity-60 transition-opacity duration-150" : "transition-opacity duration-150"}`}
          >
          <Suspense fallback={<ViewSkeleton view={view} />}>
            {view === "overview" && overview && (
              <OverviewView
                overview={overview}
                dark={dark}
                onSelectTheme={(tid) => {
                  setFilters((f) => ({ ...f, theme_id: tid, page: 1 }));
                  setView("explorer");
                }}
                onGoExplorer={() => setView("explorer")}
                onGoReview={() => setView("review")}
                onGoPriority={() => setView("priority")}
                onGoReports={() => setView("reports")}
              />
            )}

          {(view === "explorer" || view === "priority") && (
            <ExplorerView
              priorityOnly={view === "priority"}
              role={role}
              filters={filters}
              data={explorerData}
              loading={loading}
              error={errorMsg}
              onChangeFilter={(patch) => setFilters((f) => ({ ...f, ...patch }))}
              onSearch={loadView}
              onInspect={openItemDrawer}
            />
          )}

          {view === "themes" && (overview ? (
            <ThemesView
              role={role}
              overview={overview}
              providers={providers}
              evalSummary={evalSummary}
              onDrillTheme={(tid) => {
                setFilters((f) => ({ ...f, theme_id: tid, page: 1 }));
                setView("explorer");
              }}
              onError={(m) => showToast(`Lỗi: ${m}`)}
            />
          ) : (
            <OverviewSkeleton />
          ))}

          {view === "review" && (
            <ReviewView
              role={role}
              queue={reviewQueue}
              hideSpam={reviewHideSpam}
              onToggleHideSpam={setReviewHideSpam}
              onReload={loadView}
              onToast={showToast}
            />
          )}

          {view === "intake" && (intakeData ? (
            <IntakeView
              role={role}
              data={intakeData}
              onToast={showToast}
              onRefresh={async () => {
                const ovQ = new URLSearchParams({
                  period: filters.period,
                  site: filters.site,
                  channel: filters.channel,
                  product_id: filters.product_id,
                });
                const [nextIntake, nextOverview] = await Promise.all([
                  apiRequest("/api/intake", role),
                  apiRequest<OverviewData>(`/api/overview?${ovQ}`, role),
                ]);
                setIntakeData(nextIntake);
                setOverview(nextOverview);
              }}
            />
          ) : (
            <TableSkeleton />
          ))}

          {view === "reports" && (
            <ReportsView
              role={role}
              reportsData={reportsData}
              actionsList={actionsList}
              loading={loading}
              error={errorMsg}
              onInspectRecord={openItemDrawer}
              onReload={loadView}
              onToast={showToast}
            />
          )}

          {view === "governance" && (govData ? (
            <GovernanceView data={govData} role={role} onToast={showToast} />
          ) : (
            <TableSkeleton />
          ))}

          {view === "copilot" && (
            <CopilotView
              role={role}
              intelData={intelData}
              onInspectRecord={openItemDrawer}
              onToast={showToast}
            />
          )}
          </Suspense>
          </div>
        </main>
      </div>

      <Suspense fallback={null}>
        <EvidenceDrawer
          item={drawerItem}
          onClose={() => setDrawerItem(null)}
          onCopyId={(id) => {
            navigator.clipboard?.writeText(id);
            showToast(VI_WORKSPACE.app.copiedRecordId(id));
          }}
        />
      </Suspense>

      {/* Bottom corner, away from the top bar and the filter bar's Apply/Reset buttons. The live region
          is the container, so it exists before a message arrives and screen readers announce it. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: WS_EASE }}
              className="pointer-events-auto rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-lg dark:border-emerald-500/35 dark:bg-[#1B1F27] dark:text-emerald-300"
            >
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
    </MotionConfig>
  );
}
