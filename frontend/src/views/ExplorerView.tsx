import React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { FilterState } from "@/components/layout/FilterBar";
import { formatKw, sentVariant, THEME_LABELS } from "@/lib/api";
import { sentimentLabelVi, stageLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { FeedbackItem, RoleType } from "@/types/voc";

interface ExplorerViewProps {
  priorityOnly: boolean;
  role: RoleType;
  filters: FilterState;
  data: { total: number; items: FeedbackItem[] };
  onChangeFilter: (patch: Partial<FilterState>) => void;
  onSearch: () => void;
  onInspect: (recordId: string) => void;
}

export function ExplorerView({
  priorityOnly,
  role,
  filters,
  data,
  onChangeFilter,
  onSearch,
  onInspect,
}: ExplorerViewProps) {
  const ctrlCls =
    "rounded-[2px] border border-zinc-900/25 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400";

  return (
    <Card className="animate-view-in">
      <CardHeader className="flex-wrap gap-3">
        <div>
          <CardTitle>
            {priorityOnly ? VI_WORKSPACE.review.priorityTitle : VI_WORKSPACE.explorer.title}
          </CardTitle>
          <CardDescription>
            Tìm thấy <strong>{data.total}</strong> bản ghi hợp lệ ({VI_WORKSPACE.roles[role]})
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={filters.q}
            onChange={(e) => onChangeFilter({ q: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && onSearch()}
            placeholder={VI_WORKSPACE.explorer.searchPlaceholder}
            className={`${ctrlCls} w-56`}
          />
          <select
            value={filters.theme_id}
            onChange={(e) => onChangeFilter({ theme_id: e.target.value, page: 1 })}
            className={ctrlCls}
          >
            <option value="all">{VI_WORKSPACE.explorer.allThemes}</option>
            {Object.entries(THEME_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select
            value={filters.sentiment}
            onChange={(e) => onChangeFilter({ sentiment: e.target.value, page: 1 })}
            className={ctrlCls}
          >
            <option value="all">{VI_WORKSPACE.explorer.allSentiments}</option>
            {["positive", "neutral", "mixed", "negative"].map((s) => (
              <option key={s} value={s}>{sentimentLabelVi(s)}</option>
            ))}
          </select>
          <Button variant="primary" size="sm" onClick={onSearch}>{VI_WORKSPACE.explorer.apply}</Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="p-2.5">Mã bản ghi / Vụ việc</th>
                <th className="p-2.5">Kênh · Chi nhánh</th>
                <th className="p-2.5">Phân bổ</th>
                <th className="p-2.5">Chủ đề &amp; Cảm xúc</th>
                <th className="p-2.5">Trích đoạn bằng chứng</th>
                <th className="p-2.5">Trạng thái</th>
                <th className="p-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                    {VI_WORKSPACE.explorer.empty}
                  </td>
                </tr>
              ) : (
                data.items.map((it) => (
                  <tr key={it.record_id} className="border-b border-slate-100 hover:bg-slate-50/70 dark:border-slate-800/70 dark:hover:bg-slate-800/40">
                    <td className="p-2.5">
                      <div className="font-semibold">{it.record_id}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{it.case_id} · {it.product_id}</div>
                    </td>
                    <td className="p-2.5">
                      <div>{it.channel}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{it.site} · {String(it.event_time).slice(0, 10)}</div>
                    </td>
                    <td className="p-2.5"><Badge variant="neutral">{it.attribution_type}</Badge></td>
                    <td className="space-y-1 p-2.5">
                      {it.aspects?.map((a, idx) => (
                        <div key={idx}>{a.theme_label} <Badge variant={sentVariant(a.sentiment)}>{sentimentLabelVi(a.sentiment)}</Badge></div>
                      ))}
                      {it.priority_flag && <Badge variant="negative">ƯU TIÊN: {formatKw(it.priority_keywords)}</Badge>}
                    </td>
                    <td className="max-w-xs p-2.5 text-slate-600 dark:text-slate-300">
                      {it.aspects?.[0]?.evidence_span || it.text_preview}
                    </td>
                    <td className="p-2.5"><Badge>{stageLabelVi(it.label_stage)}</Badge></td>
                    <td className="p-2.5">
                      <Button size="sm" onClick={() => onInspect(it.record_id)}>Chi tiết</Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Trang {filters.page}</span>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={filters.page <= 1}
              onClick={() => onChangeFilter({ page: Math.max(1, filters.page - 1) })}
            >
              ← Trước
            </Button>
            <Button
              size="sm"
              disabled={data.items.length < 20}
              onClick={() => onChangeFilter({ page: filters.page + 1 })}
            >
              Sau →
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
