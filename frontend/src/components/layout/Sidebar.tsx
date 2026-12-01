import React from "react";
import {
  AlertTriangle,
  CheckSquare,
  FileText,
  Heart,
  Home,
  Search,
  Shield,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { VI_VN } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData, RoleType, ViewType } from "@/types/voc";

interface SidebarProps {
  view: ViewType;
  role: RoleType;
  overview: OverviewData | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectView: (v: ViewType) => void;
  onChangeRole: (r: RoleType) => void;
  onBackToSite?: () => void;
  onSignOut?: () => void;
}

export function Sidebar({
  view,
  role,
  overview,
  mobileOpen,
  onCloseMobile,
  onSelectView,
  onChangeRole,
  onBackToSite,
  onSignOut,
}: SidebarProps) {
  const navItems: Array<{
    id: ViewType;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeVariant?: "mixed" | "negative";
  }> = [
    { id: "overview", label: VI_VN.nav.overview, icon: <Home className="h-4 w-4" /> },
    { id: "explorer", label: VI_VN.nav.explorer, icon: <Search className="h-4 w-4" /> },
    { id: "themes", label: VI_VN.nav.themes, icon: <Heart className="h-4 w-4" /> },
    {
      id: "review",
      label: VI_VN.nav.review,
      icon: <CheckSquare className="h-4 w-4" />,
      badge: overview?.units.needs_review_items,
      badgeVariant: "mixed",
    },
    {
      id: "priority",
      label: VI_VN.nav.priority,
      icon: <AlertTriangle className="h-4 w-4" />,
      badge: overview?.units.priority_flagged_items,
      badgeVariant: "negative",
    },
    { id: "intake", label: VI_VN.nav.intake, icon: <Upload className="h-4 w-4" /> },
    { id: "reports", label: VI_VN.nav.reports, icon: <FileText className="h-4 w-4" /> },
    { id: "governance", label: VI_VN.nav.governance, icon: <Shield className="h-4 w-4" /> },
    { id: "copilot", label: VI_VN.nav.copilot, icon: <Sparkles className="h-4 w-4 text-indigo-500" /> },
  ];

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        aria-label="Điều hướng không gian làm việc"
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col border-r border-slate-200/90 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 dark:border-zinc-800/90 dark:bg-[#0B0E14] ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-4 dark:border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 font-display text-sm font-bold tracking-tight text-white shadow-sm dark:bg-emerald-500 dark:text-zinc-950">
              SN
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                {VI_WORKSPACE.sidebar.brandName}
              </div>
              <div className="truncate text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                {VI_WORKSPACE.sidebar.subtitle}
              </div>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            aria-label={VI_WORKSPACE.sidebar.closeSidebar}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3.5">
          {navItems.map((n) => {
            const active = view === n.id;
            return (
              <button
                key={n.id}
                data-view={n.id}
                onClick={() => {
                  onSelectView(n.id);
                  onCloseMobile();
                }}
                className={`group relative flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-left text-[13px] transition-all duration-150 ${
                  active
                    ? "border-emerald-600/25 bg-emerald-50/90 font-semibold text-emerald-900 shadow-2xs dark:border-emerald-500/35 dark:bg-emerald-500/12 dark:text-emerald-300"
                    : "border-transparent font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-950 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-emerald-600 dark:bg-emerald-400"
                  />
                )}
                <span className="flex items-center gap-2.5 truncate">
                  <span className={active ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400 group-hover:text-slate-700 dark:text-zinc-500 dark:group-hover:text-zinc-200"}>
                    {n.icon}
                  </span>
                  <span className="truncate">{n.label}</span>
                </span>
                {n.badge !== undefined && <Badge variant={n.badgeVariant}>{n.badge}</Badge>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/80 bg-slate-50/70 px-3.5 py-3.5 dark:border-zinc-800/80 dark:bg-[#0E121A]">
          {(onBackToSite || onSignOut) && (
            <div className="mb-3 flex gap-2">
              {onBackToSite && (
                <button
                  type="button"
                  onClick={onBackToSite}
                  className="flex-1 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-emerald-500/40"
                >
                  ← {VI_WORKSPACE.sidebar.backToSite}
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex-1 cursor-pointer rounded-lg border border-red-200 bg-red-50/80 px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-900/50"
                >
                  {VI_WORKSPACE.sidebar.signOut}
                </button>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <label
              htmlFor="workspace-role-select"
              className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400"
            >
              {VI_WORKSPACE.sidebar.accessRole}
            </label>
            <select
              id="workspace-role-select"
              aria-label={VI_WORKSPACE.sidebar.roleSelectorAria}
              value={role}
              onChange={(e) => onChangeRole(e.target.value as RoleType)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400"
            >
              <option value="admin">{VI_WORKSPACE.roles.admin}</option>
              <option value="reviewer">{VI_WORKSPACE.roles.reviewer}</option>
              <option value="viewer">{VI_WORKSPACE.roles.viewer}</option>
            </select>
          </div>
        </div>
      </aside>
    </>
  );
}
