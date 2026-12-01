import React from "react";
import { Download, FileText, Menu, Moon, RefreshCw, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VIEW_TITLES } from "@/lib/api";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData, ViewType } from "@/types/voc";

interface TopbarProps {
  view: ViewType;
  overview: OverviewData | null;
  dark: boolean;
  onToggleDark: () => void;
  onOpenMobile: () => void;
  onRefresh: () => void;
  onGoReports: () => void;
  onGoExplorer: () => void;
}

export function Topbar({
  view,
  overview,
  dark,
  onToggleDark,
  onOpenMobile,
  onRefresh,
  onGoReports,
  onGoExplorer,
}: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md lg:px-6 dark:border-zinc-800/80 dark:bg-[#0B0E14]/90">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onOpenMobile}
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          aria-label={VI_WORKSPACE.topbar.openMenu}
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate font-display text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-zinc-50">
              {VIEW_TITLES[view]}
            </h1>
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 sm:inline-flex dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {VI_WORKSPACE.topbar.liveBadge}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          onClick={onToggleDark}
          aria-label={VI_WORKSPACE.topbar.toggleThemeAria}
          title={dark ? VI_WORKSPACE.topbar.switchToLight : VI_WORKSPACE.topbar.switchToDark}
          className="rounded-lg"
        >
          {dark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-slate-600" />}
        </Button>
        <Button onClick={onRefresh} className="hidden rounded-lg sm:inline-flex">
          <RefreshCw className="h-3.5 w-3.5" /> {VI_WORKSPACE.topbar.refresh}
        </Button>
        <Button onClick={onGoReports} className="hidden rounded-lg md:inline-flex">
          <FileText className="h-3.5 w-3.5" /> {VI_WORKSPACE.topbar.executiveReport}
        </Button>
        <Button
          onClick={() => window.open("/api/reports/export?format=json", "_blank")}
          className="hidden rounded-lg md:inline-flex"
        >
          <Download className="h-3.5 w-3.5" /> {VI_WORKSPACE.topbar.exportJson}
        </Button>
        <Button
          variant="primary"
          onClick={onGoExplorer}
          className="rounded-lg border-emerald-600 bg-emerald-600 text-white shadow-xs hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
        >
          {VI_WORKSPACE.topbar.openExplorer}
        </Button>
      </div>
    </header>
  );
}
