import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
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
import { DEFAULT_REVIEW_QUERY, type ReviewQueueData, type ReviewQueueQuery } from "@/lib/reviewQueue";

const OverviewView = lazy(() => import("@/views/OverviewView").then((m) => ({ default: m.OverviewView })));
const ExplorerView = lazy(() => import("@/views/ExplorerView").then((m) => ({ default: m.ExplorerView })));
const ThemesView = lazy(() => import("@/views/ThemesView").then((m) => ({ default: m.ThemesView })));
const ReviewView = lazy(() => import("@/views/ReviewView").then((m) => ({ default: m.ReviewView })));
const IntakeView = lazy(() => import("@/views/IntakeView").then((m) => ({ default: m.IntakeView })));
const ReportsView = lazy(() => import("@/views/ReportsView").then((m) => ({ default: m.ReportsView })));
const GovernanceView = lazy(() => import("@/views/GovernanceView").then((m) => ({ default: m.GovernanceView })));
const CopilotView = lazy(() => import("@/views/CopilotView").then((m) => ({ default: m.CopilotView })));
const LiveView = lazy(() => import("@/views/LiveView").then((m) => ({ default: m.LiveView })));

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
  handling: "all",
};

/** Search, theme and sentiment belong to one list. They start fresh on every view change. */
const LIST_FILTER_RESET: Partial<FilterState> = { theme_id: "all", sentiment: "all", q: "", page: 1, handling: "all" };

/** Views whose numbers follow the period/site/channel/product filters, so the filter bar must be visible. */
const FILTERED_VIEWS: ViewType[] = ["overview", "explorer", "priority", "themes"];

const REVIEW_PAGE_SIZE = 20;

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
  const [reportsTab, setReportsTab] = useState<"reports" | "actions">("reports");
  const viewRef = useRef<ViewType>(view);
  viewRef.current = view;
  const [role, setRole] = useState<RoleType>(() => {
    return normalizeFrontendRole(getSessionAuth()?.role) || "analyst";
  });
  const [sessionNotice, setSessionNotice] = useState<string>("");
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem("voc-theme");
    // The saved choice wins; with none, follow the system setting. index.html applies the same rule before first paint.
    if (saved === "dark" || saved === "light") return saved === "dark";
    return Boolean(window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);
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
  const [reviewQuery, setReviewQuery] = useState<ReviewQueueQuery>(DEFAULT_REVIEW_QUERY);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [toasts, setToasts] = useState<Array<{ id: number; msg: string }>>([]);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const delayedContentDim = useDelayedLoading(loading && Boolean(overview), 150, 300);
  const [explorerData, setExplorerData] = useState<{ total: number; items: FeedbackItem[] }>({ total: 0, items: [] });
  const [reviewQueue, setReviewQueue] = useState<ReviewQueueData>({ total_matching: 0, items: [] });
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
          if (dest.view !== viewRef.current) setFilters((f) => ({ ...f, ...LIST_FILTER_RESET }));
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
    // Saved only when the user chooses, so a first visit keeps following the system setting.
    localStorage.setItem("voc-theme", nextDark ? "dark" : "light");
    // Homepage and login change colour in place with CSS transitions (keeps animations, scroll and input);
    // the workspace keeps its page cross-fade.
    const onPublicPage = Boolean(document.querySelector(".pub-theme-root"));
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const startVT = (document as any).startViewTransition?.bind(document);
    if (startVT && !prefersReduced && !onPublicPage) {
      startVT(() => {
        setDark(nextDark);
      });
    } else {
      setDark(nextDark);
    }
  };

  const loadSeqRef = useRef(0);
  const loadView = useCallback(async () => {
    // Only the newest request may update the screen; a slower, older one is dropped.
    const seq = ++loadSeqRef.current;
    const isStale = () => seq !== loadSeqRef.current;
    setLoading(true);
    setErrorMsg("");
    try {
      const ovQ = new URLSearchParams({
        period: filters.period,
        site: filters.site,
        channel: filters.channel,
        product_id: filters.product_id,
      });
      // The top bar and menu counts come from the overview, also when a page is opened directly.
      if (!overview && !FILTERED_VIEWS.includes(view)) {
        apiRequest<OverviewData>(`/api/overview?${ovQ}`, role)
          .then((ov) => !isStale() && setOverview(ov))
          .catch(() => {});
      }
      if (view === "overview") {
        const ov = await apiRequest<OverviewData>(`/api/overview?${ovQ}`, role);
        if (isStale()) return;
        setOverview(ov);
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
          handling: view === "priority" ? filters.handling : "all",
          hide_spam: filters.hide_spam ? "true" : "false",
          q: filters.q,
          page: String(filters.page),
          page_size: "20",
        });
        const found = await apiRequest<{ total: number; items: FeedbackItem[] }>(`/api/explorer?${eq}`, role);
        if (isStale()) return;
        setExplorerData(found);
      } else if (view === "themes") {
        const [ov, pv, ev] = await Promise.all([
          apiRequest<OverviewData>(`/api/overview?${ovQ}`, role),
          apiRequest<{ providers: AIProviderInfo[] }>("/api/ai/providers", role),
          apiRequest<any>("/api/ai/evaluation", role).catch(() => null),
        ]);
        if (isStale()) return;
        setOverview(ov);
        setProviders(pv.providers || []);
        setEvalSummary(ev);
      } else if (view === "review") {
        const rq = new URLSearchParams({
          mode: "needs_review",
          limit: String(REVIEW_PAGE_SIZE),
          page: String(reviewQuery.page),
          q: reviewQuery.q,
          priority_only: String(reviewQuery.priorityOnly),
          hide_spam: String(reviewQuery.hideSpam),
          record: reviewQuery.record,
        });
        const queue = await apiRequest<ReviewQueueData>(`/api/review/queue?${rq}`, role);
        if (isStale()) return;
        setReviewQueue(queue);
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
      if (!isStale()) setErrorMsg(e.message);
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [filters, overview, reviewQuery, role, view]);
  const loadViewRef = useRef(loadView);
  loadViewRef.current = loadView;

  useEffect(() => {
    if (surfaceMode !== "workspace") return;
    loadView();
  }, [surfaceMode, view, role, filters.period, filters.site, filters.channel, filters.product_id, filters.theme_id, filters.sentiment, filters.q, filters.page, filters.hide_spam, filters.handling, reviewQuery]);

  /** After a feedback item got an owner: refresh the list, the open drawer and the counts in the menu. */
  const handleAssigned = async (recordId: string) => {
    showToast("Đã giao xử lý. Theo dõi tiếp ở sổ hành động trong màn Báo cáo.");
    if (drawerItem?.record_id === recordId) openItemDrawer(recordId);
    if (view === "explorer" || view === "priority" || view === "overview" || view === "reports") loadView();
    if (view !== "overview") {
      const ovQ = new URLSearchParams({
        period: filters.period,
        site: filters.site,
        channel: filters.channel,
        product_id: filters.product_id,
      });
      try {
        setOverview(await apiRequest<OverviewData>(`/api/overview?${ovQ}`, role));
      } catch {
        // The assignment is saved; the counts refresh on the next load.
      }
    }
  };

  // The open drawer has its own history entry, so the phone's Back button closes it instead of changing the page behind.
  const openItemDrawer = async (recordId: string) => {
    try {
      setDrawerItem(await apiRequest<FeedbackItem>(`/api/item/${encodeURIComponent(recordId)}`, role));
      if (!window.history.state?.vocDrawer) window.history.pushState({ vocDrawer: true }, "");
    } catch (e: any) {
      showToast(`Lỗi: ${e.message}`);
    }
  };

  const closeItemDrawer = () => {
    setDrawerItem(null);
    if (window.history.state?.vocDrawer) window.history.back();
  };

  useEffect(() => {
    // The browser keeps the entry's state over a reload, when no drawer is open any more.
    if (window.history.state?.vocDrawer) window.history.replaceState(null, "");
    const onBack = () => {
      if (!window.history.state?.vocDrawer) setDrawerItem(null);
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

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

  const openActions = () => {
    setReportsTab("actions");
    handleSelectView("reports");
  };
  useEffect(() => {
    if (view !== "reports") setReportsTab("reports");
  }, [view]);

  const handleSelectView = (nextView: ViewType, listFilters?: Partial<FilterState>) => {
    if (!isViewAllowedForRole(role, nextView)) {
      showToast("Bạn không có quyền truy cập mục này.");
      return;
    }
    if (listFilters || nextView !== view) {
      setFilters((f) => ({ ...f, ...LIST_FILTER_RESET, ...listFilters }));
    }
    setView(nextView);
    window.location.hash = `workspace/${nextView}`;
  };

  // Correct the labels of one feedback item, then return to the same list with its filters untouched.
  const labelReturnView = useRef<ViewType>("explorer");
  const switchKeepingFilters = (next: ViewType) => {
    setView(next);
    // pushState fires no hashchange, whose handler clears the list filters.
    const url = `#workspace/${next}`;
    if (window.history.state?.vocDrawer) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  };
  const canEditLabels = role !== "analyst" && isViewAllowedForRole(role, "review");
  const openLabelEditor = (recordId: string) => {
    if (view !== "review") labelReturnView.current = view;
    setDrawerItem(null);
    setReviewQuery({ ...DEFAULT_REVIEW_QUERY, record: recordId });
    switchKeepingFilters("review");
  };
  useEffect(() => {
    if (view !== "review") setReviewQuery((q) => (q.record ? DEFAULT_REVIEW_QUERY : q));
  }, [view]);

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
          <div className="w-full max-w-md rounded-2xl border border-[var(--pub-border)] bg-[var(--pub-surface)] p-6 shadow-sm">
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
                className="min-h-11 cursor-pointer rounded-full bg-[var(--pub-accent)] px-4 py-2.5 text-sm font-medium text-[var(--pub-accent-ink)] transition hover:bg-[var(--pub-accent-hover)]"
              >
                Đăng xuất
              </button>
              <button
                type="button"
                onClick={() => openGuideSection("top")}
                className="min-h-11 cursor-pointer rounded-full border border-[var(--pub-border)] bg-[var(--pub-bg)] px-4 py-2.5 text-sm font-medium text-[var(--pub-text)] transition hover:bg-[var(--pub-surface-2)]"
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
      } bg-[#FAF9F6] text-ink transition-colors dark:bg-[#111318]`}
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
            onSelectView={(next) => handleSelectView(next)}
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

          {FILTERED_VIEWS.includes(view) && (
            <Suspense fallback={null}>
              <FilterBar
                filters={filters}
                overview={overview}
                list={view === "explorer" || view === "priority" ? view : undefined}
                total={explorerData.total}
                onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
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
          <ErrorBoundary key={view}>
          <Suspense fallback={<ViewSkeleton view={view} />}>
            {view === "overview" && overview && (
              <OverviewView
                overview={overview}
                dark={dark}
                onSelectTheme={(tid) => handleSelectView("explorer", { theme_id: tid })}
                onGoExplorer={() => handleSelectView("explorer")}
                onGoReview={isViewAllowedForRole(role, "review") ? () => handleSelectView("review") : undefined}
                onGoPriority={() => handleSelectView("priority", { handling: "unassigned" })}
                onGoReports={openActions}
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
              onPage={(page) => setFilters((f) => ({ ...f, page }))}
              onInspect={openItemDrawer}
              onAssigned={handleAssigned}
              onGoReports={openActions}
              onEditLabels={canEditLabels ? openLabelEditor : undefined}
            />
          )}

          {view === "themes" && (overview ? (
            <ThemesView
              role={role}
              overview={overview}
              providers={providers}
              evalSummary={evalSummary}
              onDrillTheme={(tid) => handleSelectView("explorer", { theme_id: tid })}
              onError={(m) => showToast(`Lỗi: ${m}`)}
            />
          ) : (
            <OverviewSkeleton />
          ))}

          {view === "review" && (
            <ReviewView
              role={role}
              queue={reviewQueue}
              query={reviewQuery}
              onChangeQuery={(patch) => setReviewQuery((q) => ({ ...q, page: 1, ...patch }))}
              onReload={() => loadViewRef.current()}
              onExitRecord={() => switchKeepingFilters(labelReturnView.current)}
              onToast={showToast}
            />
          )}

          {view === "intake" && (intakeData ? (
            <IntakeView
              role={role}
              data={intakeData}
              onToast={showToast}
              onGoReview={() => handleSelectView("review")}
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
              tab={reportsTab}
              onTab={setReportsTab}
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

          {view === "live" && <LiveView role={role} onError={(m) => showToast(`Lỗi: ${m}`)} />}

          {view === "copilot" && (
            <CopilotView
              role={role}
              intelData={intelData}
              onOpenLink={(l) =>
                l.view === "reports"
                  ? openActions()
                  : handleSelectView(l.view, { period: "all", site: "all", channel: "all", product_id: "all", ...l.filters })
              }
              onInspectRecord={openItemDrawer}
              onToast={showToast}
            />
          )}
          </Suspense>
          </ErrorBoundary>
          </div>
        </main>
      </div>

      <Suspense fallback={null}>
        <EvidenceDrawer
          item={drawerItem}
          role={role}
          onAssigned={handleAssigned}
          onGoReports={() => {
            setDrawerItem(null);
            openActions();
          }}
          onEditLabels={canEditLabels ? openLabelEditor : undefined}
          onClose={closeItemDrawer}
          onCopyId={(id) => {
            navigator.clipboard?.writeText(id);
            showToast(VI_WORKSPACE.app.copiedRecordId(id));
          }}
        />
      </Suspense>

      {/* Bottom corner, away from the top bar and the filter bar's Apply/Reset buttons. On a phone the
          bottom holds the decision buttons, so it sits under the top bar; taps always pass through. The live region
          is the container, so it exists before a message arrives and screen readers announce it. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 top-16 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:top-auto sm:right-6 sm:bottom-6 sm:items-end"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: WS_EASE }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-lg dark:border-emerald-500/35 dark:bg-[#1B1F27] dark:text-emerald-300"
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
