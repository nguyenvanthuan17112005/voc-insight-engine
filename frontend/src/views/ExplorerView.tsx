import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { WS_EASE, WorkspacePageShell } from "@/components/motion/WorkspaceMotion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  XCircle,
} from "lucide-react";
import { EmptyWaveState, ListDetailSkeleton } from "@/components/loading";
import { SENTIMENT_PARTS } from "@/components/SentimentBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FilterState } from "@/components/layout/FilterBar";
import { channelLabelVi, displayOrUnknown, formatKw, sentVariant, THEME_LABELS } from "@/lib/api";
import { HandlingBadge, HandlingPanel } from "@/components/HandlingPanel";
import { HighlightSpan } from "@/components/HighlightSpan";
import { formatCustomerLabel, feedbackTextOrPlaceholder, humanizeBackendText } from "@/lib/labels";
import { sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { FeedbackItem, RoleType } from "@/types/voc";

interface ExplorerViewProps {
  priorityOnly: boolean;
  role: RoleType;
  filters: FilterState;
  data: { total: number; items: FeedbackItem[] };
  loading?: boolean;
  error?: string;
  onPage: (page: number) => void;
  onInspect: (recordId: string) => void;
  onAssigned: (recordId: string) => void;
  onGoReports: () => void;
  /** Only given to roles that may correct labels. */
  onEditLabels?: (recordId: string) => void;
}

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
      <Badge variant="positive" className="shrink-0 whitespace-nowrap gap-1">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {VI_WORKSPACE.explorer.verifiedLabel}
      </Badge>
    );
  }
  if (it.label_stage === "rejected") {
    return (
      <Badge variant="negative" className="shrink-0 whitespace-nowrap gap-1">
        <XCircle className="h-3 w-3 shrink-0" />
        Đã từ chối
      </Badge>
    );
  }
  // Most items still carry the AI labels, so the lists stay quiet about it; the detail panel says it in words.
  return null;
}

/** Theme and sentiment as a coloured dot plus words. */
function AspectTag({ theme, sentiment }: { theme: string; sentiment: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-soft">
      <span
        aria-hidden="true"
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: SENTIMENT_PARTS.find((x) => x.key === sentiment)?.color }}
      />
      {theme} · {sentimentLabelVi(sentiment)}
    </span>
  );
}

export function ExplorerView({
  priorityOnly,
  role,
  filters,
  data,
  loading = false,
  error = "",
  onPage,
  onInspect,
  onAssigned,
  onGoReports,
  onEditLabels,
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

  const listRef = useRef<HTMLDivElement | null>(null);
  const goToPage = (page: number) => {
    onPage(page);
    // On phones the page buttons sit below 20 cards, so go back to the first card of the new page.
    if (window.matchMedia("(max-width: 639px)").matches) listRef.current?.scrollIntoView({ block: "start" });
  };

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil((data.total || 0) / pageSize));
  return (
    <WorkspacePageShell className="space-y-4">
      {/* Loading / Error / Empty */}
      {loading && items.length === 0 && <ListDetailSkeleton />}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-danger-ink dark:border-rose-900 dark:bg-rose-950/40">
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
          <div ref={listRef} className="ui-card scroll-mt-20 overflow-hidden xl:col-span-7">
            {/* Mobile Cards (<640px): there is no room for the detail panel, so a tap opens the evidence drawer. */}
            <div className="divide-y divide-line sm:hidden">
              {items.map((it) => {
                return (
                  <button
                    key={it.record_id}
                    type="button"
                    onClick={() => onInspect(it.record_id)}
                    className="block w-full cursor-pointer p-4 text-left transition-colors hover:bg-inset active:bg-emerald-50/70 dark:active:bg-emerald-500/10"
                  >
                    <p className="line-clamp-3 text-sm font-medium leading-snug text-ink">
                      {feedbackTextOrPlaceholder(it.text_preview || it.full_text)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                      {!it.aspects?.length && (
                        <span className="font-medium text-soft">Chưa phân loại</span>
                      )}
                      {(it.aspects || []).slice(0, 2).map((asp, ai) => (
                        <AspectTag key={`${asp.theme_id}-${ai}`} theme={asp.theme_label} sentiment={asp.sentiment} />
                      ))}
                      {(it.aspects?.length || 0) > 2 && (
                        <span className="text-soft">+{(it.aspects?.length || 0) - 2} chủ đề</span>
                      )}
                      {it.priority_flag && !priorityOnly && (
                        <Badge variant="negative" className="voc-priority-ping-once">
                          Ưu tiên
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-soft">
                      <span className="tabular-nums">
                        {channelLabelVi(it.channel)} · {formatDateVi(it.event_time)} · {it.record_id}
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        <HandlingBadge handling={it.handling} showUnassigned={priorityOnly} />
                        {renderVerificationBadge(it)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table (>=640px) */}
            <div className="hidden max-h-[max(28rem,calc(100vh-15.5rem))] overflow-x-auto overflow-y-auto sm:block" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
              <table className="ui-table">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th>Phản hồi</th>
                    <th>Nguồn</th>
                  </tr>
                </thead>
                <tbody>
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
                            : "hover:bg-inset"
                        }`}
                      >
                        <td className="w-full align-top">
                          <p className="line-clamp-2 text-sm font-medium text-ink">
                            {feedbackTextOrPlaceholder(it.text_preview || it.full_text)}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                            {!primaryAspect && (
                              <span className="font-medium text-soft">Chưa phân loại</span>
                            )}
                            {/* Every aspect counts (one item can carry several themes), so show up to two and a count. */}
                            {(it.aspects || []).slice(0, 2).map((asp, ai) => (
                              <AspectTag key={`${asp.theme_id}-${ai}`} theme={asp.theme_label} sentiment={asp.sentiment} />
                            ))}
                            {(it.aspects?.length || 0) > 2 && (
                              <span className="text-soft">+{(it.aspects?.length || 0) - 2} chủ đề</span>
                            )}
                            {it.priority_flag && !priorityOnly && (
                              <span className="voc-priority-ping-once inline-flex items-center gap-0.5 text-xs font-medium text-danger-ink">
                                <AlertTriangle className="h-3.5 w-3.5" /> Ưu tiên
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="align-top">
                          <div className="text-xs font-medium text-soft">
                            {channelLabelVi(it.channel)}
                          </div>
                          <div className="mt-0.5 text-xs tabular-nums text-soft">
                            {formatDateVi(it.event_time)}
                          </div>
                          <div className="mt-0.5 text-xs text-soft">{it.record_id}</div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
                            <HandlingBadge handling={it.handling} showUnassigned={priorityOnly} />
                            {renderVerificationBadge(it)}
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-soft">
              <span>
                Trang <strong className="text-ink">{filters.page}</strong> / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  disabled={filters.page <= 1}
                  onClick={() => goToPage(Math.max(1, filters.page - 1))}
>
                  <ChevronLeft className="h-3.5 w-3.5" /> Trước
                </Button>
                <Button
                  size="sm"
                  disabled={filters.page >= totalPages}
                  onClick={() => goToPage(Math.min(totalPages, filters.page + 1))}
                  className="min-h-10 rounded-lg sm:min-h-0 font-sans text-xs normal-case shadow-none"
                >
                  Sau <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          {/* Detail Panel (Right 5 cols, Sticky on Desktop) */}
          {selected && (
            <aside className="ui-card hidden p-5 sm:block xl:sticky xl:top-20 xl:col-span-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={selected.record_id}
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.15, ease: WS_EASE }}
                  className="space-y-4"
                >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
                <div>
                  <div className="text-base font-semibold text-ink">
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
                      <div className="mt-0.5 text-xs text-soft">
                        {[...metaParts, ...(renderVerificationBadge(selected) ? [] : ["Nhãn AI, chưa kiểm duyệt"])].join(" · ")}
                      </div>
                    );
                  })()}
                </div>
                {renderVerificationBadge(selected)}
              </div>

              {selected.priority_flag && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-danger-ink dark:border-rose-500/30 dark:bg-rose-950/40">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Ưu tiên: {formatKw(selected.priority_keywords)}</span>
                </div>
              )}

              <HandlingPanel key={selected.record_id} item={selected} role={role} onAssigned={onAssigned} onGoReports={onGoReports} />

              <div>
                <p
                  // Re-keyed per record and aspect so the highlight sweeps in again on every change.
                  key={`${selected.record_id}-${activeAspectIdx}`}
                  className="text-base leading-relaxed text-ink"
                >
                  <HighlightSpan
                    text={feedbackTextOrPlaceholder(selected.full_text || selected.text_preview)}
                    span={selected.aspects?.[activeAspectIdx]?.evidence_span}
                  />
                </p>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-soft">Chủ đề</span>
                  {onEditLabels && (
                    <Button size="sm" onClick={() => onEditLabels(selected.record_id)}>
                      <Edit3 className="h-3.5 w-3.5" /> Sửa nhãn
                    </Button>
                  )}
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
                          : "border-line bg-slate-50/50 dark:bg-[#13161D]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {a.theme_label}
                        </span>
                        <div className="flex items-center gap-2">
                          {a.confidence != null && (
                            <span className="text-xs text-soft">
                              {Math.round(a.confidence * 100)}% tin cậy
                            </span>
                          )}
                          <Badge variant={sentVariant(a.sentiment)}>
                            {sentimentLabelVi(a.sentiment)}
                          </Badge>
                        </div>
                      </div>
                      {a.evidence_span ? (
                        <p className="mt-1.5 text-sm text-soft">
                          &ldquo;{a.evidence_span}&rdquo;
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs text-soft">
                          Áp dụng cho toàn bộ phản hồi
                        </p>
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>

              <Button
                onClick={() => onInspect(selected.record_id)}
                className="w-full"
              >
                <Eye className="h-3.5 w-3.5" />
                Xem đầy đủ bằng chứng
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
