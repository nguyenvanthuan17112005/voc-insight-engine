import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckSquare,
  FileText,
  Heart,
  Home,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { SongNhatMark } from "@/components/brand/SongNhatLogo";
import { VoiceWaveLoader } from "@/components/loading";
import { Badge } from "@/components/ui/badge";
import { label, ROLE_LABEL } from "@/lib/labels";
import { isViewAllowedForRole } from "@/lib/portalRouting";
import { VI_VN } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData, RoleType, ViewType } from "@/types/voc";

interface SidebarProps {
  view: ViewType;
  role: RoleType;
  overview: OverviewData | null;
  mobileOpen: boolean;
  collapsed?: boolean;
  loadingView?: ViewType | null;
  onToggleCollapse?: () => void;
  onCloseMobile: () => void;
  onSelectView: (v: ViewType) => void;
  onChangeRole?: (r: RoleType) => void;
  onBackToSite?: () => void;
  onSignOut?: () => void;
}

interface NavItem {
  id: ViewType;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  badgeVariant?: "mixed" | "negative";
}

export function Sidebar({
  view,
  role,
  overview,
  mobileOpen,
  collapsed = false,
  loadingView = null,
  onToggleCollapse,
  onCloseMobile,
  onSelectView,
  onChangeRole: _onChangeRole,
  onBackToSite,
  onSignOut,
}: SidebarProps) {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const iconOnly = collapsed && isDesktop;

  const rawGroups: Array<{ groupLabel: string; items: NavItem[] }> = [
    {
      groupLabel: "Phân tích & Theo dõi",
      items: [
        { id: "overview", label: VI_VN.nav.overview, icon: <Home className="h-4 w-4" /> },
        { id: "explorer", label: VI_VN.nav.explorer, icon: <Search className="h-4 w-4" /> },
        { id: "themes", label: VI_VN.nav.themes, icon: <Heart className="h-4 w-4" /> },
      ],
    },
    {
      groupLabel: "Kiểm duyệt & Vận hành",
      items: [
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
      ],
    },
    {
      groupLabel: "Báo cáo & Trợ lý AI",
      items: [
        { id: "reports", label: VI_VN.nav.reports, icon: <FileText className="h-4 w-4" /> },
        { id: "governance", label: VI_VN.nav.governance, icon: <Shield className="h-4 w-4" /> },
        { id: "copilot", label: VI_VN.nav.copilot, icon: <Sparkles className="h-4 w-4" /> },
      ],
    },
  ];
  const navGroups = rawGroups
    .map((g) => ({ ...g, items: g.items.filter((item) => isViewAllowedForRole(role, item.id)) }))
    .filter((g) => g.items.length > 0);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            key="sidebar-mobile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
            onClick={onCloseMobile}
          />
        )}
      </AnimatePresence>
      <aside
        aria-label="Điều hướng không gian làm việc"
        className={`fixed inset-y-0 left-0 z-50 h-dvh shrink-0 flex-col border-r border-slate-200/80 bg-white transition-all duration-200 lg:sticky lg:top-0 lg:flex lg:translate-x-0 dark:border-zinc-800/80 dark:bg-[#161920] ${
          collapsed ? "w-64 lg:w-[72px]" : "w-64 lg:w-[252px]"
        } ${mobileOpen ? "flex translate-x-0" : "hidden -translate-x-full"}`}
      >
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/75 px-3.5 dark:border-zinc-800/80">
          <div className={`flex items-center gap-3 ${iconOnly ? "lg:mx-auto" : ""}`}>
            <SongNhatMark size={36} variant="emerald" />
            {!iconOnly && (
              <div className="min-w-0">
                <div className="font-display text-[14.5px] font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                  {VI_WORKSPACE.sidebar.brandName}
                </div>
                <div className="truncate text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {VI_WORKSPACE.sidebar.subtitle}
                </div>
              </div>
            )}
          </div>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? "Mở rộng thanh bên (phím [)" : "Thu gọn thanh bên (phím [)"}
              aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
              className="hidden cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 lg:inline-flex dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
          <button
            onClick={onCloseMobile}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            aria-label={VI_WORKSPACE.sidebar.closeSidebar}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          {navGroups.map((group) => (
            <div key={group.groupLabel}>
              {!iconOnly && (
                <div className="mb-1.5 px-3 text-xs font-semibold tracking-wide text-slate-600 dark:text-zinc-300">
                  {group.groupLabel}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((n) => {
                  const active = view === n.id;
                  return (
                    <button
                      key={n.id}
                      data-view={n.id}
                      title={n.label}
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        onSelectView(n.id);
                        onCloseMobile();
                      }}
                      className={`group relative flex w-full cursor-pointer items-center rounded-lg py-2 text-left text-[13.5px] transition-colors duration-150 ${
                        iconOnly ? "justify-center px-2" : "justify-between px-3"
                      } ${
                        active
                          ? "bg-emerald-50/95 font-semibold text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-950 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          aria-hidden="true"
                          className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-emerald-700 dark:bg-emerald-400"
                        />
                      )}
                      <span className={`flex items-center gap-2.5 ${iconOnly ? "" : "truncate"}`}>
                        <span
                          className={
                            active
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-slate-400 transition-colors group-hover:text-slate-700 dark:text-zinc-500 dark:group-hover:text-zinc-200"
                          }
                        >
                          {n.icon}
                        </span>
                        {!iconOnly && <span className="truncate">{n.label}</span>}
                      </span>
                      {!iconOnly && loadingView === n.id ? (
                        <VoiceWaveLoader size="sm" label={`Đang tải ${n.label}`} />
                      ) : (
                        !iconOnly &&
                        n.badge !== undefined && (
                          <Badge
                            variant={n.badgeVariant}
                            aria-label={
                              n.id === "review"
                                ? `${n.badge} mục chờ kiểm duyệt`
                                : n.id === "priority"
                                  ? `${n.badge} phản ánh cần ưu tiên`
                                  : `${n.badge}`
                            }
                            title={
                              n.id === "review"
                                ? `${n.badge} mục chờ kiểm duyệt`
                                : n.id === "priority"
                                  ? `${n.badge} phản ánh cần ưu tiên`
                                  : `${n.badge}`
                            }
                            className="rounded-full px-2 py-0.5 font-sans text-xs font-semibold tabular-nums normal-case tracking-normal"
                          >
                            {n.badge > 99 ? "99+" : n.badge}
                          </Badge>
                        )
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer: Read-Only Server-Authenticated Role & Session Actions */}
        <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/70 p-3 dark:border-zinc-800/80 dark:bg-[#13161D]">
          {!iconOnly ? (
            <div className="mb-2.5 rounded-xl border border-slate-200/80 bg-white p-2.5 dark:border-zinc-800 dark:bg-[#1B1F27]">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {VI_WORKSPACE.sidebar.accessRole}
              </div>
              <div
                data-testid="workspace-role-readonly"
                className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:bg-zinc-900/70 dark:text-zinc-100"
              >
                {label(ROLE_LABEL, role)}
              </div>
            </div>
          ) : (
            <div
              data-testid="workspace-role-readonly"
              title={label(ROLE_LABEL, role)}
              className="mb-2.5 flex justify-center rounded-lg border border-slate-200/80 bg-white p-2 text-emerald-600 dark:border-zinc-800 dark:bg-[#1B1F27] dark:text-emerald-400"
            >
              <ShieldCheck className="h-4 w-4" />
            </div>
          )}

          {(onBackToSite || onSignOut) && (
            <div className={`flex gap-2 ${iconOnly ? "flex-col" : ""}`}>
              {onBackToSite && (
                <button
                  type="button"
                  title={VI_WORKSPACE.sidebar.backToSite}
                  onClick={onBackToSite}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {!iconOnly && <span>{VI_WORKSPACE.sidebar.backToSite}</span>}
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  title={VI_WORKSPACE.sidebar.signOut}
                  onClick={onSignOut}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/80 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {!iconOnly && <span>{VI_WORKSPACE.sidebar.signOut}</span>}
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
