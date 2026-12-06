import { ArrowUpRight, Menu, Moon, RefreshCw, Rows3, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VIEW_TITLES } from "@/lib/api";
import { formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData, ViewType } from "@/types/voc";

export type DensityMode = "comfortable" | "compact";

interface TopbarProps {
  view: ViewType;
  overview: OverviewData | null;
  dark: boolean;
  density: DensityMode;
  onToggleDark: () => void;
  onToggleDensity: () => void;
  onOpenMobile: () => void;
  onRefresh: () => void;
  onGoReports: () => void;
  onGoExplorer: () => void;
}

const calmBtn =
  "rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none";

export function Topbar({
  view,
  overview,
  dark,
  density,
  onToggleDark,
  onToggleDensity,
  onOpenMobile,
  onRefresh,
  onGoReports,
  onGoExplorer,
}: TopbarProps) {
  const showExplorerCta = view === "overview" || view === "themes";
  const showReportsCta = view === "explorer" || view === "priority" || view === "review";

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-[#FAF9F6]/90 px-4 backdrop-blur-md lg:px-7 dark:border-zinc-800/80 dark:bg-[#161920]/90">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          aria-label={VI_WORKSPACE.topbar.openMenu}
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate font-display text-lg font-semibold tracking-tight text-slate-900 sm:text-xl dark:text-zinc-50">
              {VIEW_TITLES[view]}
            </h1>
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 sm:inline-flex dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {VI_WORKSPACE.topbar.liveBadge}
            </span>
            <span
              title="Dữ liệu tổng hợp (Synthetic) — Không dùng cho nghiệm thu chính thức AT 01-02"
              className="hidden items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 md:inline-flex dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300"
            >
              Dữ liệu tổng hợp (Synthetic)
            </span>
            {overview && (
              <span className="hidden text-xs text-slate-500 xl:inline dark:text-zinc-400">
                · {formatNumberVi(overview.units.item_count)} phản hồi · {formatNumberVi(overview.units.known_case_count)} vụ việc
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          onClick={onToggleDensity}
          aria-label="Chuyển mật độ hiển thị Thoáng hoặc Gọn"
          aria-pressed={density === "compact"}
          title={density === "compact" ? "Chế độ Gọn (Compact)" : "Chế độ Thoáng (Comfortable)"}
          className={`hidden sm:inline-flex ${calmBtn}`}
        >
          <Rows3 className="h-3.5 w-3.5" />
          {density === "compact" ? "Gọn" : "Thoáng"}
        </Button>

        <Button
          onClick={onToggleDark}
          aria-label={VI_WORKSPACE.topbar.toggleThemeAria}
          aria-pressed={dark}
          title={dark ? VI_WORKSPACE.topbar.switchToLight : VI_WORKSPACE.topbar.switchToDark}
          className={`${calmBtn} px-2.5`}
        >
          {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
        </Button>

        <Button onClick={onRefresh} className={`hidden sm:inline-flex ${calmBtn}`}>
          <RefreshCw className="h-3.5 w-3.5" /> {VI_WORKSPACE.topbar.refresh}
        </Button>

        {showReportsCta && (
          <Button onClick={onGoReports} className={`hidden md:inline-flex ${calmBtn}`}>
            {VI_WORKSPACE.topbar.executiveReport}
          </Button>
        )}

        {showExplorerCta && (
          <Button
            variant="primary"
            onClick={onGoExplorer}
            className={`${calmBtn} border-emerald-600 bg-emerald-600 font-semibold text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400`}
          >
            {VI_WORKSPACE.topbar.openExplorer}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </header>
  );
}
