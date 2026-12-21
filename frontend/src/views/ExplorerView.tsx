import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { WS_EASE, WorkspacePageShell } from "@/components/motion/WorkspaceMotion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { EmptyWaveState, ListDetailSkeleton } from "@/components/loading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FilterState } from "@/components/layout/FilterBar";
import { channelLabelVi, displayOrUnknown, formatKw, sentVariant, THEME_LABELS } from "@/lib/api";
import { HighlightSpan } from "@/components/HighlightSpan";
import { formatCustomerLabel, feedbackTextOrPlaceholder, humanizeBackendText } from "@/lib/labels";
import { formatNumberVi, sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { FeedbackItem, RoleType } from "@/types/voc";

interface ExplorerViewProps {
  priorityOnly: boolean;
  role: RoleType;
  filters: FilterState;
  data: { total: number; items: FeedbackItem[] };
  loading?: boolean;
  error?: string;
  onChangeFilter: (patch: Partial<FilterState>) => void;
  onSearch: () => void;
  onInspect: (recordId: string) => void;
}

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

const pillBadge =
  "rounded-full px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal";

function formatDateVi(raw: string): string {
  const s = String(raw || "").slice(0, 10).trim();
  if (!s || s.toLowerCase() === "unknown") return "Chưa rõ ngày";
  const parts = s.split("-");
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return s;
}

function renderVerificationBadge(it: FeedbackItem) {
  if (it.label_stage === "reviewed" || it.label_stage === "approved") {
    return (
      <Badge variant="positive" className={`${pillBadge} shrink-0 whitespace-nowrap gap-1`}>
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {VI_WORKSPACE.explorer.verifiedLabel}
      </Badge>
    );
  }
  if (it.label_stage === "rejected") {
    return (
      <Badge variant="negative" className={`${pillBadge} shrink-0 whitespace-nowrap gap-1`}>
        <XCircle className="h-3 w-3 shrink-0" />
        Đã từ chối
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" className={`${pillBadge} shrink-0 whitespace-nowrap gap-1`}>
      <Sparkles className="h-3 w-3 shrink-0" />
      {VI_WORKSPACE.explorer.aiLabel}
    </Badge>
  );
}

export function ExplorerView({
  priorityOnly,
  role,
  filters,
  data,
  loading = false,
  error = "",
  onChangeFilter,
  onSearch,
  onInspect,
}: ExplorerViewProps) {
  const items = data.items || [];
  const [selectedId, setSelectedId] = useState<string>("");
  const [activeAspectIdx, setActiveAspectIdx] = useState(0);
  useEffect(() => setActiveAspectIdx(0), [selectedId]);
  const reducedMotion = Boolean(useReducedMotion());
  const initialStaggerDoneRef = useRef(false);
  useEffect(() => {
    initialStaggerDoneRef.current = true;
  }, []);

  useEffect(() => {
    if (items.length > 0 && !items.some((i) => i.record_id === selectedId)) {
      setSelectedId(items[0].record_id);
    }
  }, [items, selectedId]);

  const selected = useMemo(
    () => items.find((i) => i.record_id === selectedId) || items[0] || null,
    [items, selectedId]
  );

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil((data.total || 0) / pageSize));
  const selectCls =
    "rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700/80 dark:bg-[#1B1F27] dark:text-zinc-100 dark:focus:bg-[#1B1F27]";

  return (
    <WorkspacePageShell className="space-y-4">
      {/* Top Search & Quick Filter Bar */}
      <div className={`${cardShell} p-4`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              {priorityOnly ? VI_WORKSPACE.explorer.priorityTitle : VI_WORKSPACE.explorer.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Tìm thấy <strong className="text-slate-800 dark:text-zinc-200">{formatNumberVi(data.total || 0)}</strong> phản hồi hợp lệ · Vai trò: {VI_WORKSPACE.roles[role]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filters.q}
                onChange={(e) => onChangeFilter({ q: e.target.value, page: 1 })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onSearch();
                }}
                placeholder="Tìm mã bản ghi, nội dung..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pr-8 pl-8 text-xs text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700/80 dark:bg-[#1B1F27] dark:text-zinc-100 dark:focus:bg-[#1B1F27]"
              />
              {filters.q && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa"
                  onClick={() => onChangeFilter({ q: "", page: 1 })}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Lọc chủ đề"
              value={filters.theme_id}
              onChange={(e) => onChangeFilter({ theme_id: e.target.value, page: 1 })}
              className={selectCls}
            >
              <option value="all">Tất cả chủ đề</option>
              {Object.entries(THEME_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc cảm xúc"
              value={filters.sentiment}
              onChange={(e) => onChangeFilter({ sentiment: e.target.value, page: 1 })}
              className={selectCls}
            >
              <option value="all">Tất cả cảm xúc</option>
              <option value="positive">Tích cực</option>
              <option value="neutral">Trung tính</option>
              <option value="mixed">Hỗn hợp</option>
              <option value="negative">Tiêu cực</option>
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-zinc-700/80 dark:bg-[#1B1F27] dark:text-zinc-200">
              <input
                type="checkbox"
                checked={filters.hide_spam}
                onChange={(e) => onChangeFilter({ hide_spam: e.target.checked, page: 1 })}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              Ẩn tin rác
            </label>

            <Button
              variant="primary"
              onClick={onSearch}
              className="rounded-lg border-emerald-600 bg-emerald-700 font-sans text-xs font-semibold normal-case tracking-normal text-white shadow-none hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
            >
              Tìm kiếm
            </Button>
          </div>
        </div>
      </div>

      {/* Loading / Error / Empty */}
      {loading && items.length === 0 && <ListDetailSkeleton />}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {!loading && items.length === 0 && !error && (
        <EmptyWaveState
          title="Không có phản hồi phù hợp với bộ lọc hiện tại"
          hint="Thử thay đổi từ khóa hoặc đặt lại bộ lọc để xem thêm dữ liệu."
        />
      )}

      {/* Master-Detail Split Layout */}
      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:items-start">
          {/* Master Table (Left 7 cols) */}
          <div className={`${cardShell} overflow-hidden xl:col-span-7`}>
            {/* Mobile Cards (<640px) */}
            <div className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto sm:hidden dark:divide-zinc-800/70">
              {items.map((it) => {
                const isSelected = selected?.record_id === it.record_id;
                const primaryAspect = it.aspects?.[0];
                return (
                  <button
                    key={it.record_id}
                    type="button"
                    onClick={() => setSelectedId(it.record_id)}
                    className={`block w-full cursor-pointer p-4 text-left transition-colors ${
                      isSelected
                        ? "bg-emerald-50/70 dark:bg-emerald-500/10"
                        : "hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                    }`}
                  >
                    <p className="line-clamp-3 text-sm font-medium leading-snug text-slate-900 dark:text-zinc-100">
                      {feedbackTextOrPlaceholder(it.text_preview || it.full_text)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-medium text-slate-700 dark:text-zinc-200">
                        {primaryAspect?.theme_label || "Chưa phân loại"}
                      </span>
                      {primaryAspect && (
                        <Badge variant={sentVariant(primaryAspect.sentiment)} className={pillBadge}>
                          {sentimentLabelVi(primaryAspect.sentiment)}
                        </Badge>
                      )}
                      {it.priority_flag && (
                        <Badge variant="negative" className={`${pillBadge} voc-priority-ping-once`}>
                          Ưu tiên
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-300">
                      <span className="tabular-nums">
                        {channelLabelVi(it.channel)} · {formatDateVi(it.event_time)} · {it.record_id}
                      </span>
                      {renderVerificationBadge(it)}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table (>=640px) */}
            <div className="hidden max-h-[640px] overflow-x-auto overflow-y-auto sm:block" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-xs font-semibold text-slate-500 backdrop-blur-xs dark:border-zinc-800 dark:bg-[#1E222B]/95 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Nội dung &amp; Chủ đề</th>
                    <th className="px-4 py-3">Nguồn</th>
                    <th className="px-4 py-3 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {items.map((it, idx) => {
                    const isSelected = selected?.record_id === it.record_id;
                    const primaryAspect = it.aspects?.[0];
                    const shouldStagger = !reducedMotion && !initialStaggerDoneRef.current && idx < 8;
                    return (
                      <motion.tr
                        key={it.record_id}
                        // The target stays fixed: the row re-renders right after mount (selection),
                        // and dropping `animate` mid-way used to freeze rows at partial opacity.
                        initial={shouldStagger ? { opacity: 0, y: 6 } : false}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, delay: idx < 8 ? idx * 0.025 : 0, ease: WS_EASE }}
                        onClick={() => setSelectedId(it.record_id)}
                        className={`relative cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-emerald-50/70 dark:bg-emerald-500/10"
                            : "hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                        }`}
                      >
                        <td className="max-w-[340px] px-4 py-3 align-top">
                          <p className="line-clamp-2 text-sm font-medium text-slate-900 dark:text-zinc-100">
                            {feedbackTextOrPlaceholder(it.text_preview || it.full_text)}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                            {!primaryAspect && (
                              <span className="font-medium text-slate-700 dark:text-zinc-200">Chưa phân loại</span>
                            )}
                            {/* Every aspect counts (one item can carry several themes), so show up to two and a count. */}
                            {(it.aspects || []).slice(0, 2).map((asp, ai) => (
                              <span key={`${asp.theme_id}-${ai}`} className="inline-flex items-center gap-1.5">
                                <span className="font-medium text-slate-700 dark:text-zinc-200">{asp.theme_label}</span>
                                <Badge variant={sentVariant(asp.sentiment)} className={pillBadge}>
                                  {sentimentLabelVi(asp.sentiment)}
                                </Badge>
                              </span>
                            ))}
                            {(it.aspects?.length || 0) > 2 && (
                              <span className="text-slate-500 dark:text-zinc-400">+{(it.aspects?.length || 0) - 2} chủ đề</span>
                            )}
                            {it.priority_flag && (
                              <span className="voc-priority-ping-once inline-flex items-center gap-0.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                                <AlertTriangle className="h-3.5 w-3.5" /> Ưu tiên
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                            {channelLabelVi(it.channel)}
                          </div>
                          <div className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                            {formatDateVi(it.event_time)} · {it.record_id}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          {renderVerificationBadge(it)}
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>
                Trang <strong className="text-slate-800 dark:text-zinc-200">{filters.page}</strong> / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  disabled={filters.page <= 1}
                  onClick={() => onChangeFilter({ page: Math.max(1, filters.page - 1) })}
                  className="rounded-lg font-sans text-xs normal-case shadow-none"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Trước
                </Button>
                <Button
                  size="sm"
                  disabled={filters.page >= totalPages}
                  onClick={() => onChangeFilter({ page: Math.min(totalPages, filters.page + 1) })}
                  className="rounded-lg font-sans text-xs normal-case shadow-none"
                >
                  Sau <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          {/* Detail Panel (Right 5 cols, Sticky on Desktop) */}
          {selected && (
            <aside className={`${cardShell} p-5 xl:sticky xl:top-20 xl:col-span-5`}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={selected.record_id}
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.15, ease: WS_EASE }}
                  className="space-y-4"
                >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-zinc-800">
                <div>
                  <div className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                    {selected.record_id}
                  </div>
                  {(() => {
                    const metaParts: string[] = [];
                    const caseVal = displayOrUnknown(selected.case_id);
                    const prodVal = displayOrUnknown(selected.product_id);
                    const siteVal = displayOrUnknown(selected.site);
                    const custLabel = formatCustomerLabel(selected.customer_id);
                    if (caseVal !== "Chưa rõ") metaParts.push(`Vụ việc: ${caseVal}`);
                    if (prodVal !== "Chưa rõ") metaParts.push(`Sản phẩm: ${prodVal}`);
                    if (siteVal !== "Chưa rõ") metaParts.push(siteVal);
                    if (custLabel) metaParts.push(custLabel);
                    return (
                      <div className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">
                        {metaParts.length > 0 ? metaParts.join(" · ") : "Chưa liên kết vụ việc / sản phẩm"}
                      </div>
                    );
                  })()}
                </div>
                {renderVerificationBadge(selected)}
              </div>

              {selected.priority_flag && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Cảnh báo ưu tiên: {formatKw(selected.priority_keywords)}</span>
                </div>
              )}

              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-500 dark:text-zinc-400">
                  Văn bản phản hồi (đã che thông tin cá nhân)
                </div>
                <p
                  // Re-keyed per record and aspect so the highlight sweeps in again on every change.
                  key={`${selected.record_id}-${activeAspectIdx}`}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-[14px] leading-relaxed text-slate-800 dark:border-zinc-800 dark:bg-[#13161D] dark:text-zinc-200"
                >
                  <HighlightSpan
                    text={feedbackTextOrPlaceholder(selected.full_text || selected.text_preview)}
                    span={selected.aspects?.[activeAspectIdx]?.evidence_span}
                  />
                </p>
                {(selected.aspects?.length || 0) > 1 && (selected.aspects || []).some((a) => a.evidence_span) && (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400">
                    Rê chuột hoặc bấm vào từng khía cạnh bên dưới để xem đoạn bằng chứng tương ứng.
                  </p>
                )}
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-slate-500 dark:text-zinc-400">
                  Khía cạnh &amp; Độ tin cậy ({selected.aspects?.length || 0})
                </div>
                <div className="space-y-2">
                  {(selected.aspects || []).map((a, idx) => (
                    <motion.div
                      key={idx}
                      onMouseEnter={() => setActiveAspectIdx(idx)}
                      onFocus={() => setActiveAspectIdx(idx)}
                      onClick={() => setActiveAspectIdx(idx)}
                      tabIndex={0}
                      initial={false}
                      animate={{ x: idx === activeAspectIdx && !reducedMotion ? 3 : 0 }}
                      transition={{ duration: 0.2, ease: WS_EASE }}
                      className={`cursor-pointer rounded-lg border p-3 text-xs outline-none transition-colors ${
                        idx === activeAspectIdx
                          ? "border-emerald-400 bg-emerald-50/60 dark:border-emerald-500/50 dark:bg-emerald-500/10"
                          : "border-slate-100 bg-slate-50/50 dark:border-zinc-800 dark:bg-[#13161D]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-zinc-200">
                          {a.theme_label}
                        </span>
                        <div className="flex items-center gap-2">
                          {a.confidence != null && (
                            <span className="text-xs text-slate-500 dark:text-zinc-400">
                              {Math.round(a.confidence * 100)}% tin cậy
                            </span>
                          )}
                          <Badge variant={sentVariant(a.sentiment)} className={pillBadge}>
                            {sentimentLabelVi(a.sentiment)}
                          </Badge>
                        </div>
                      </div>
                      {a.evidence_span ? (
                        <p className="mt-1.5 text-sm text-slate-700 dark:text-zinc-300">
                          &ldquo;{a.evidence_span}&rdquo;
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs text-slate-500 dark:text-zinc-400">
                          Áp dụng cho toàn bộ phản hồi
                        </p>
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>

              <Button
                variant="primary"
                onClick={() => onInspect(selected.record_id)}
                className="w-full rounded-lg border-emerald-600 bg-emerald-700 font-sans text-xs font-semibold normal-case tracking-normal text-white shadow-none hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
              >
                <Eye className="h-3.5 w-3.5" />
                Mở toàn bộ bằng chứng nguồn
              </Button>
                </motion.div>
              </AnimatePresence>
            </aside>
          )}
        </div>
      )}
    </WorkspacePageShell>
  );
}
