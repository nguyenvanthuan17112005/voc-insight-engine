import React from "react";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData } from "@/types/voc";

export interface FilterState {
  period: string;
  site: string;
  channel: string;
  product_id: string;
  theme_id: string;
  sentiment: string;
  q: string;
  page: number;
}

interface FilterBarProps {
  filters: FilterState;
  overview: OverviewData | null;
  onChange: (patch: Partial<FilterState>) => void;
  onRefresh: () => void;
  onReset: () => void;
}

export function FilterBar({ filters, overview, onChange, onRefresh, onReset }: FilterBarProps) {
  const selectCls =
    "rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700/90 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400";

  return (
    <section
      aria-label={VI_WORKSPACE.filters.title}
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-4 py-3 shadow-2xs dark:border-zinc-800/90 dark:bg-[#0E1117]"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <Filter className="h-3.5 w-3.5" /> {VI_WORKSPACE.filters.title}
        </span>
        <select
          aria-label={VI_WORKSPACE.filters.periodAria}
          value={filters.period}
          onChange={(e) => onChange({ period: e.target.value, page: 1 })}
          className={selectCls}
        >
          <option value="all">{VI_WORKSPACE.filters.allBatches}</option>
          <option value="2026-11">Tháng 11/2026</option>
        </select>
        <select
          aria-label={VI_WORKSPACE.filters.siteAria}
          value={filters.site}
          onChange={(e) => onChange({ site: e.target.value, page: 1 })}
          className={selectCls}
        >
          <option value="all">{VI_WORKSPACE.filters.allSites}</option>
          {(overview?.filter_options.sites || []).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label={VI_WORKSPACE.filters.channelAria}
          value={filters.channel}
          onChange={(e) => onChange({ channel: e.target.value, page: 1 })}
          className={selectCls}
        >
          <option value="all">{VI_WORKSPACE.filters.allChannels}</option>
          {(overview?.filter_options.channels || []).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label={VI_WORKSPACE.filters.productAria}
          value={filters.product_id}
          onChange={(e) => onChange({ product_id: e.target.value, page: 1 })}
          className={selectCls}
        >
          <option value="all">{VI_WORKSPACE.filters.allProducts}</option>
          {(overview?.filter_options.products || []).map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          onClick={onRefresh}
          className="rounded-lg border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
        >
          {VI_WORKSPACE.filters.refresh}
        </Button>
        <Button size="sm" onClick={onReset} className="rounded-lg">
          {VI_WORKSPACE.filters.reset}
        </Button>
      </div>
    </section>
  );
}
