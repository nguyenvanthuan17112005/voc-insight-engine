import React, { useCallback, useEffect, useState } from "react";
import { MotionConfig } from "motion/react";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
import { FilterBar, type FilterState } from "@/components/layout/FilterBar";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { Card } from "@/components/ui/card";
import { apiRequest, clearSessionAuth, getSessionAuth, setSessionAuth } from "@/lib/api";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { AIProviderInfo, FeedbackItem, OverviewData, RoleType, ViewType } from "@/types/voc";
import { ExplorerView } from "@/views/ExplorerView";
import { GovernanceView } from "@/views/GovernanceView";
import { IntakeView } from "@/views/IntakeView";
import { OverviewView } from "@/views/OverviewView";
import { ReportsView } from "@/views/ReportsView";
import { ReviewView } from "@/views/ReviewView";
import { ThemesView } from "@/views/ThemesView";
import { CopilotView } from "@/views/CopilotView";
import { LandingPage } from "@/views/LandingPage";
import { LoginPage } from "@/views/LoginPage";
import { PlatformPage } from "@/views/PlatformPage";
import { FeaturesPage } from "@/views/FeaturesPage";
import { TechnologyPage } from "@/views/TechnologyPage";
import { AboutPage } from "@/views/AboutPage";
import type { PublicRoute } from "@/components/landing/PublicNav";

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
  const [role, setRole] = useState<RoleType>(() => getSessionAuth()?.role || "admin");
  const [sessionNotice, setSessionNotice] = useState<string>(() =>
    window.location.hash === "#workspace" && !getSessionAuth()
      ? "Vui lòng đăng nhập để truy cập Intelligence Workspace."
      : ""
  );
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem("voc-theme") === "dark");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [toast, setToast] = useState("");

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [explorerData, setExplorerData] = useState<{ total: number; items: FeedbackItem[] }>({ total: 0, items: [] });
  const [reviewQueue, setReviewQueue] = useState<{ total_matching: number; items: FeedbackItem[] }>({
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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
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
    loadView();
  }, [view, role, filters.period, filters.site, filters.channel, filters.product_id, filters.theme_id, filters.sentiment, filters.page]);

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

  if (surfaceMode === "landing") {
    return (
      <MotionConfig reducedMotion="user">
        <LandingPage
          onNavigate={navigatePublic}
          onOpenLogin={openLogin}
          onEnterWorkspace={enterWorkspaceOrLogin}
        />
      </MotionConfig>
    );
  }

  if (surfaceMode === "platform") {
    return (
      <MotionConfig reducedMotion="user">
        <PlatformPage
          onNavigate={navigatePublic}
          onOpenLogin={openLogin}
          onEnterWorkspace={enterWorkspaceOrLogin}
        />
      </MotionConfig>
    );
  }

  if (surfaceMode === "features") {
    return (
      <MotionConfig reducedMotion="user">
        <FeaturesPage
          onNavigate={navigatePublic}
          onOpenLogin={openLogin}
          onEnterWorkspace={enterWorkspaceOrLogin}
        />
      </MotionConfig>
    );
  }

  if (surfaceMode === "technology") {
    return (
      <MotionConfig reducedMotion="user">
        <TechnologyPage
          onNavigate={navigatePublic}
          onOpenLogin={openLogin}
          onEnterWorkspace={enterWorkspaceOrLogin}
        />
      </MotionConfig>
    );
  }

  if (surfaceMode === "about") {
    return (
      <MotionConfig reducedMotion="user">
        <AboutPage
          onNavigate={navigatePublic}
          onOpenLogin={openLogin}
          onEnterWorkspace={enterWorkspaceOrLogin}
        />
      </MotionConfig>
    );
  }

  if (surfaceMode === "login") {
    return (
      <MotionConfig reducedMotion="user">
        <LoginPage
          sessionNotice={sessionNotice}
          onBackToSite={() => {
            setSessionNotice("");
            window.location.hash = "";
            setSurfaceMode("landing");
          }}
          onSuccess={(chosenRole, username) => {
            setSessionNotice("");
            setRole(chosenRole);
            window.location.hash = "workspace";
            setSurfaceMode("workspace");
            showToast(`Đã đăng nhập: ${username} (${chosenRole})`);
          }}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900 transition-colors dark:bg-[#07090D] dark:text-zinc-100">
      <Sidebar
        view={view}
        role={role}
        overview={overview}
        mobileOpen={mobileOpen}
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
        onChangeRole={(r) => {
          setRole(r);
          showToast(`Đã chuyển vai trò sang: ${VI_WORKSPACE.roles[r]}`);
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          view={view}
          overview={overview}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onOpenMobile={() => setMobileOpen(true)}
          onRefresh={loadView}
          onGoReports={() => setView("reports")}
          onGoExplorer={() => setView("explorer")}
        />

        <main className="mx-auto w-full max-w-[1440px] p-4 lg:p-5">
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

          {loading && !overview && (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800" />
              ))}
            </div>
          )}

          {view === "overview" && overview && (
            <OverviewView
              overview={overview}
              dark={dark}
              onSelectTheme={(tid) => {
                setFilters((f) => ({ ...f, theme_id: tid, page: 1 }));
                setView("explorer");
              }}
              onGoExplorer={() => setView("explorer")}
            />
          )}

          {(view === "explorer" || view === "priority") && (
            <ExplorerView
              priorityOnly={view === "priority"}
              role={role}
              filters={filters}
              data={explorerData}
              onChangeFilter={(patch) => setFilters((f) => ({ ...f, ...patch }))}
              onSearch={loadView}
              onInspect={openItemDrawer}
            />
          )}

          {view === "themes" && overview && (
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
          )}

          {view === "review" && (
            <ReviewView role={role} queue={reviewQueue} onReload={loadView} onToast={showToast} />
          )}

          {view === "intake" && intakeData && (
            <IntakeView role={role} data={intakeData} onToast={showToast} />
          )}

          {view === "reports" && reportsData && (
            <ReportsView
              role={role}
              reportsData={reportsData}
              actionsList={actionsList}
              onReload={loadView}
              onToast={showToast}
            />
          )}

          {view === "governance" && govData && <GovernanceView data={govData} />}

          {view === "copilot" && (
            <CopilotView
              role={role}
              intelData={intelData}
              onInspectRecord={openItemDrawer}
              onToast={showToast}
            />
          )}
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

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-[2px] border border-zinc-900 bg-zinc-950 px-4 py-2.5 font-mono text-xs font-medium text-emerald-400 brutal-shadow dark:border-emerald-400">
          &gt; {toast}
        </div>
      )}
    </div>
    </MotionConfig>
  );
}
