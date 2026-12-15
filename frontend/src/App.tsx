import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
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
import { FilterBar, type FilterState } from "@/components/layout/FilterBar";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar, type DensityMode } from "@/components/layout/Topbar";
import { Card } from "@/components/ui/card";
import { apiRequest, clearSessionAuth, getSessionAuth, setSessionAuth } from "@/lib/api";
import { ROLE_LABEL, label } from "@/lib/labels";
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
const PlatformPage = lazy(() => import("@/views/PlatformPage").then((m) => ({ default: m.PlatformPage })));
const FeaturesPage = lazy(() => import("@/views/FeaturesPage").then((m) => ({ default: m.FeaturesPage })));
const TechnologyPage = lazy(() => import("@/views/TechnologyPage").then((m) => ({ default: m.TechnologyPage })));
const AboutPage = lazy(() => import("@/views/AboutPage").then((m) => ({ default: m.AboutPage })));

const prefetchWorkspace = () => {
  void import("@/views/OverviewView");
};

const PUBLIC_ROUTE_LABELS: Record<PublicRoute, string> = {
  landing: "Tổng quan",
  platform: "Nền tảng",
  features: "Tính năng",
  technology: "Công nghệ",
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
  if (!show) return <div className="min-h-screen bg-[#040605]" />;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#040605]">
      <VoiceWaveLoader size="lg" label={label} className="text-base font-medium text-zinc-100" />
      <span className="text-sm text-zinc-400">Đang mở…</span>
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
};

type SurfaceMode = PublicRoute | "login" | "workspace";

export default function App() {
  const [surfaceMode, setSurfaceMode] = useState<SurfaceMode>(() => {
    const sess = getSessionAuth();
    const h = window.location.hash;
    if (h === "#workspace") return sess ? "workspace" : "login";
    if (h === "#login") return "login";
    if (h === "#platform") return "platform";
    if (h === "#features") return "features";
    if (h === "#technology") return "technology";
    if (h === "#about") return "about";
    return "landing";
  });
  const [view, setView] = useState<ViewType>("overview");
  const [role, setRole] = useState<RoleType>(() => {
    const r = getSessionAuth()?.role as string | undefined;
    if (r === "admin") return "administrator";
    if (r === "reviewer" || r === "analyst" || r === "administrator") return r;
    return "administrator";
  });
  const [sessionNotice, setSessionNotice] = useState<string>(() =>
    window.location.hash === "#workspace" && !getSessionAuth()
      ? "Vui lòng đăng nhập để truy cập Intelligence Workspace."
      : ""
  );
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

  useEffect(() => {
    const syncFromHash = () => {
      const h = window.location.hash;
      const sess = getSessionAuth();
      if (h === "#workspace") {
        if (sess) {
          setSurfaceMode("workspace");
        } else {
          setSessionNotice("Vui lòng đăng nhập để truy cập Intelligence Workspace.");
          window.location.hash = "login";
          setSurfaceMode("login");
        }
      } else if (h === "#login") {
        setSurfaceMode("login");
      } else if (h === "#platform") {
        setSurfaceMode("platform");
      } else if (h === "#features") {
        setSurfaceMode("features");
      } else if (h === "#technology") {
        setSurfaceMode("technology");
      } else if (h === "#about") {
        setSurfaceMode("about");
      } else {
        setSurfaceMode("landing");
      }
    };
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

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
        setReviewQueue(await apiRequest("/api/review/queue?mode=needs_review&limit=25", role));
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
  }, [filters, overview, role, view]);

  useEffect(() => {
    if (surfaceMode !== "workspace") return;
    loadView();
  }, [surfaceMode, view, role, filters.period, filters.site, filters.channel, filters.product_id, filters.theme_id, filters.sentiment, filters.page]);

  const openItemDrawer = async (recordId: string) => {
    try {
      setDrawerItem(await apiRequest<FeedbackItem>(`/api/item/${encodeURIComponent(recordId)}`, role));
    } catch (e: any) {
      showToast(`Lỗi: ${e.message}`);
    }
  };

  useEffect(() => {
    const onExpired = () => {
      setSessionNotice("Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.");
      window.location.hash = "login";
      setSurfaceMode("login");
    };
    window.addEventListener("voc:session-expired", onExpired);
    return () => window.removeEventListener("voc:session-expired", onExpired);
  }, []);

  const enterWorkspaceOrLogin = () => {
    if (getSessionAuth()) {
      window.location.hash = "workspace";
      setSurfaceMode("workspace");
    } else {
      setSessionNotice("Vui lòng đăng nhập để truy cập Intelligence Workspace.");
      window.location.hash = "login";
      setSurfaceMode("login");
    }
  };

  const navigatePublic = (route: PublicRoute) => {
    window.location.hash = route === "landing" ? "" : route;
    window.scrollTo({ top: 0, behavior: "auto" });
    setSurfaceMode(route);
  };

  const openLogin = () => {
    window.location.hash = "login";
    setSurfaceMode("login");
  };

  if (
    surfaceMode === "landing" ||
    surfaceMode === "platform" ||
    surfaceMode === "features" ||
    surfaceMode === "technology" ||
    surfaceMode === "about"
  ) {
    return (
      <MotionConfig reducedMotion="user">
        <RouteTransition routeKey={surfaceMode} targetLabel={PUBLIC_ROUTE_LABELS[surfaceMode]}>
          <Suspense fallback={<DelayedPublicFallback label={PUBLIC_ROUTE_LABELS[surfaceMode]} />}>
            {surfaceMode === "landing" && (
              <LandingPage
                dark={dark}
                onToggleDark={toggleDarkTheme}
                onNavigate={navigatePublic}
                onOpenLogin={openLogin}
                onEnterWorkspace={enterWorkspaceOrLogin}
              />
            )}
            {surfaceMode === "platform" && (
              <PlatformPage
                dark={dark}
                onToggleDark={toggleDarkTheme}
                onNavigate={navigatePublic}
                onOpenLogin={openLogin}
                onEnterWorkspace={enterWorkspaceOrLogin}
              />
            )}
            {surfaceMode === "features" && (
              <FeaturesPage
                dark={dark}
                onToggleDark={toggleDarkTheme}
                onNavigate={navigatePublic}
                onOpenLogin={openLogin}
                onEnterWorkspace={enterWorkspaceOrLogin}
              />
            )}
            {surfaceMode === "technology" && (
              <TechnologyPage
                dark={dark}
                onToggleDark={toggleDarkTheme}
                onNavigate={navigatePublic}
                onOpenLogin={openLogin}
                onEnterWorkspace={enterWorkspaceOrLogin}
              />
            )}
            {surfaceMode === "about" && (
              <AboutPage
                dark={dark}
                onToggleDark={toggleDarkTheme}
                onNavigate={navigatePublic}
                onOpenLogin={openLogin}
                onEnterWorkspace={enterWorkspaceOrLogin}
              />
            )}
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
          onToggleDark={toggleDarkTheme}
          sessionNotice={sessionNotice}
          onPrefetch={() => {
            prefetchWorkspace();
            const sess = getSessionAuth();
            if (sess && !overview) {
              apiRequest<OverviewData>("/api/overview", sess.role)
                .then(setOverview)
                .catch(() => {});
            }
          }}
          onBackToSite={() => {
            setSessionNotice("");
            window.location.hash = "";
            setSurfaceMode("landing");
          }}
          onSuccess={(chosenRole, _username) => {
            setSessionNotice("");
            setRole(chosenRole);
            window.location.hash = "workspace";
            setSurfaceMode("workspace");
            showToast(`Đã đăng nhập với vai trò ${label(ROLE_LABEL, chosenRole)}`);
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
        <Sidebar
          view={view}
          role={role}
          overview={overview}
          mobileOpen={mobileOpen}
          collapsed={sidebarCollapsed}
          loadingView={delayedContentDim ? view : null}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onCloseMobile={() => setMobileOpen(false)}
          onSelectView={setView}
          onBackToSite={() => {
            window.location.hash = "";
            setSurfaceMode("landing");
          }}
          onSignOut={() => {
            clearSessionAuth();
            setSessionNotice("Bạn đã đăng xuất phiên làm việc.");
            window.location.hash = "login";
            setSurfaceMode("login");
            showToast("Đã đăng xuất phiên làm việc");
          }}
        />
      </div>

      <div className={`flex min-w-0 flex-1 flex-col ${view === "copilot" ? "min-h-0 overflow-hidden" : ""}`}>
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
            <FilterBar
              filters={filters}
              overview={overview}
              onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
              onRefresh={loadView}
              onReset={() => setFilters(DEFAULT_FILTERS)}
            />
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
            <ReviewView role={role} queue={reviewQueue} onReload={loadView} onToast={showToast} />
          )}

          {view === "intake" && (intakeData ? (
            <IntakeView role={role} data={intakeData} onToast={showToast} />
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

      <EvidenceDrawer
        item={drawerItem}
        onClose={() => setDrawerItem(null)}
        onCopyId={(id) => {
          navigator.clipboard?.writeText(id);
          showToast(VI_WORKSPACE.app.copiedRecordId(id));
        }}
      />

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
