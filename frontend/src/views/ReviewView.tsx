import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { WS_EASE } from "@/components/motion/WorkspaceMotion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Search,
  Plus,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";
import { EmptyWaveState, VoiceWaveLoader } from "@/components/loading";
import { HighlightSpan } from "@/components/HighlightSpan";
import { SENTIMENT_PARTS } from "@/components/SentimentBar";
import { Button } from "@/components/ui/button";
import { apiRequest, channelLabelVi, displayOrUnknown, formatKw, THEME_LABELS } from "@/lib/api";
import { feedbackTextOrPlaceholder, humanizeBackendText, label, needsReviewReasonLabelVi, ROLE_LABEL } from "@/lib/labels";
import { formatNumberVi, sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { ReviewQueueData, ReviewQueueQuery } from "@/lib/reviewQueue";
import type { FeedbackItem, RoleType } from "@/types/voc";

interface ReviewViewProps {
  role: RoleType;
  queue: ReviewQueueData;
  query: ReviewQueueQuery;
  onChangeQuery: (patch: Partial<ReviewQueueQuery>) => void;
  onReload: () => void;
  /** Leave single-item mode and go back to the screen the item was opened from. */
  onExitRecord: () => void;
  onToast: (msg: string) => void;
}

interface LabelRow {
  theme: string;
  sent: string;
}

interface LabelEdit {
  labels: LabelRow[];
  reason: string;
}

const MAX_THEMES = 5;

function labelsOf(it: FeedbackItem): LabelRow[] {
  return (it.aspects || []).map((a) => ({ theme: a.theme_id, sent: a.sentiment }));
}

function sameLabels(a: LabelRow[], b: LabelRow[]): boolean {
  return a.length === b.length && a.every((row) => b.some((o) => o.theme === row.theme && o.sent === row.sent));
}

/** Overall sentiment of a feedback item, derived from the confirmed per-theme sentiments. */
function overallSentiment(labels: LabelRow[]): string {
  const sents = new Set(labels.map((l) => l.sent));
  if (sents.has("mixed") || (sents.has("positive") && sents.has("negative"))) return "mixed";
  if (sents.has("negative")) return "negative";
  if (sents.has("positive")) return "positive";
  return "neutral";
}

export function ReviewView({ role, queue, query, onChangeQuery, onReload, onExitRecord, onToast }: ReviewViewProps) {
  const defaultReviewerLabel = `${label(ROLE_LABEL, role)} (bạn)`;
  const [reviewerName, setReviewerName] = useState(defaultReviewerLabel);
  const [searchText, setSearchText] = useState(query.q);
  const [selectedId, setSelectedId] = useState<string>("");
  const [submitting, setSubmitting] = useState<"approve" | "edit" | "reject" | null>(null);
  const [stampedId, setStampedId] = useState<string>("");
  const [edits, setEdits] = useState<Record<string, LabelEdit>>({});
  // Rejecting asks for a reason first, so the reason field only shows up when it is needed.
  const [rejectingId, setRejectingId] = useState<string>("");
  const [shownTheme, setShownTheme] = useState<string>("");
  const reducedMotion = Boolean(useReducedMotion());
  const listRef = React.useRef<HTMLElement | null>(null);
  const detailRef = React.useRef<HTMLElement | null>(null);

  const isReadOnly = role === "analyst";

  // Search, priority and paging run on the server, so they cover the whole queue.
  const single = query.record;
  const items = useMemo(
    () => (queue.items || []).filter((it) => !single || it.record_id === single),
    [queue.items, single]
  );
  const randomCheck = queue.random_check;
  const filteredTotal = queue.filtered_total ?? queue.total_matching;
  const page = queue.page ?? 1;
  const pageCount = queue.page_count ?? 1;

  useEffect(() => {
    const next = searchText.trim();
    if (next === query.q) return;
    const t = window.setTimeout(() => onChangeQuery({ q: next }), 300);
    return () => window.clearTimeout(t);
  }, [searchText, query.q, onChangeQuery]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [page, query.q, query.priorityOnly]);

  const goToPage = (next: number) => {
    onChangeQuery({ page: next });
    if (window.innerWidth < 1280) listRef.current?.scrollIntoView({ block: "start" });
  };

  useEffect(() => {
    if (!items.length) {
      setSelectedId("");
      return;
    }
    if (!items.some((it) => it.record_id === selectedId)) {
      setSelectedId(items[0].record_id);
    }
  }, [items, selectedId]);

  const activeItem = items.find((it) => it.record_id === selectedId) || items[0] || null;
  const totalPriority = queue.priority_total ?? 0;

  const submitDecision = async (it: FeedbackItem, decision: "approve" | "edit" | "reject") => {
    if (isReadOnly) {
      onToast("Vai trò Phân tích viên không có quyền phê duyệt hoặc chỉnh sửa.");
      return;
    }
    const original = labelsOf(it);
    const ed = edits[it.record_id] || { labels: original, reason: "" };
    const changed = !sameLabels(ed.labels, original);
    if (decision !== "edit" && changed) {
      onToast("Bạn đã đổi nhãn. Bấm Lưu chỉnh sửa để ghi nhận, hoặc Hoàn tác thay đổi.");
      return;
    }
    if (decision === "edit" && !changed) {
      onToast("Nhãn chưa thay đổi. Bấm Phê duyệt nếu nhãn AI đã đúng.");
      return;
    }
    if ((decision === "edit" || decision === "reject") && ed.reason.trim().length < 5) {
      onToast(VI_WORKSPACE.app.overrideReasonRequired);
      return;
    }
    setSubmitting(decision);
    try {
      const payload: Record<string, any> = {
        item_id: (it as any).id ?? it.record_id,
        record_id: it.record_id,
        decision: decision === "reject" ? "rejected" : "approved",
        reviewer:
          reviewerName.trim() && reviewerName.trim() !== defaultReviewerLabel
            ? reviewerName.trim()
            : "VoC_Reviewer_SongNhat",
        reason: ed.reason,
        label_version: it.label_version,
      };
      if (decision === "edit") {
        // The server replaces the whole label set, so always send every theme.
        payload.themes = ed.labels.map((l) => l.theme);
        payload.aspect_sentiments = Object.fromEntries(ed.labels.map((l) => [l.theme, l.sent]));
        if (ed.labels.length > 0) payload.sentiment_hint = overallSentiment(ed.labels);
      }
      await apiRequest("/api/review/decision", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setEdits((m) => {
        const next = { ...m };
        delete next[it.record_id];
        return next;
      });
      const actionLabel = decision === "approve" ? "phê duyệt" : decision === "edit" ? "chỉnh sửa" : "từ chối";
      if (decision === "approve" && !reducedMotion) {
        setStampedId(it.record_id);
        await new Promise((r) => window.setTimeout(r, 180));
        setStampedId("");
      }
      onToast(`Đã ${actionLabel} bản ghi ${it.record_id}`);
      // Move on to the neighbour so the reviewer keeps their place in the list.
      const at = items.findIndex((x) => x.record_id === it.record_id);
      const neighbour = items[at + 1] || items[at - 1];
      if (neighbour) setSelectedId(neighbour.record_id);
      setRejectingId("");
      if (single) onExitRecord();
      else onReload();
    } catch (e: any) {
      if (e?.status === 409) {
        // Somebody else saved this item first: show their labels and keep the draft for comparison.
        onToast(e.message);
        onReload();
      } else {
        onToast(`Lỗi: ${e.message}`);
      }
    } finally {
      setSubmitting(null);
    }
  };

  const aspects = activeItem?.aspects || [];
  const shownAspect = aspects.find((a) => a.theme_id === shownTheme) || aspects[0];
  const activeEdit: LabelEdit | null = activeItem
    ? edits[activeItem.record_id] || { labels: labelsOf(activeItem), reason: "" }
    : null;
  const labelsChanged = Boolean(
    activeItem && activeEdit && !sameLabels(activeEdit.labels, labelsOf(activeItem))
  );
  const setLabels = (labels: LabelRow[]) => {
    if (!activeItem || !activeEdit) return;
    setEdits((m) => ({ ...m, [activeItem.record_id]: { ...activeEdit, labels } }));
  };
  const unusedThemes = Object.keys(THEME_LABELS).filter(
    (k) => !activeEdit?.labels.some((l) => l.theme === k)
  );

  const rejecting = Boolean(activeItem && rejectingId === activeItem.record_id && !labelsChanged);
  const needsReason = labelsChanged || rejecting;
  const locked = isReadOnly || submitting !== null;
  const panelCls = `ui-card flex flex-col overflow-hidden xl:h-[calc(100dvh-11.5rem)] xl:min-h-[480px]`;
  const actionBtn = "min-h-10 rounded-lg px-4 font-sans text-sm font-semibold normal-case tracking-normal shadow-none";
  const primaryBtn = `${actionBtn} border-emerald-700 bg-emerald-700 text-white hover:border-emerald-800 hover:bg-emerald-800 dark:border-emerald-600 dark:bg-emerald-700 dark:text-white dark:hover:bg-emerald-600`;
  const quietBtn = `${actionBtn} border-slate-300 bg-transparent text-soft hover:border-slate-400 hover:bg-slate-100 dark:border-zinc-700 dark:bg-transparent dark:hover:border-zinc-600 dark:hover:bg-zinc-800`;
  const sectionTitle = "text-[13px] font-semibold text-ink";
  const mutedText = "text-[13px] text-soft";

  const metaOf = (it: FeedbackItem) =>
    [
      channelLabelVi(it.channel),
      ...[it.site, it.product_id].map((v) => displayOrUnknown(v)).filter((v) => v !== "Chưa rõ"),
    ].join(" · ");

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
    >
      {/* Toolbar */}
      {single ? (
        <button
          type="button"
          onClick={onExitRecord}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
        >
          <ChevronLeft className="h-4 w-4" /> Quay lại danh sách phản hồi
        </button>
      ) : (
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg bg-slate-200/60 p-1 max-sm:w-full dark:bg-zinc-800/70">
          {[
            { label: "Tất cả", n: queue.total_matching, on: !query.priorityOnly, priorityOnly: false },
            { label: "Ưu tiên", n: totalPriority, on: query.priorityOnly, priorityOnly: true },
          ].map((t) => (
            <button
              key={t.label}
              type="button"
              aria-pressed={t.on}
              onClick={() => onChangeQuery({ priorityOnly: t.priorityOnly })}
              className={`min-h-8 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors max-sm:min-h-10 max-sm:flex-1 ${
                t.on
                  ? "bg-white text-ink shadow-2xs dark:bg-zinc-950"
                  : "text-soft hover:text-slate-900 dark:hover:text-zinc-100"
              }`}
            >
              {t.label} <span className="ml-1 tabular-nums opacity-75">{formatNumberVi(t.n)}</span>
            </button>
          ))}
        </div>

        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-soft" />
          <input
            aria-label="Tìm trong hàng đợi"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm mã hoặc nội dung"
            className="ui-field min-h-10 w-full pl-9"
          />
        </div>

        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-[13px] text-soft sm:ml-auto">
          <input
            type="checkbox"
            checked={query.hideSpam}
            onChange={(e) => onChangeQuery({ hideSpam: e.target.checked })}
            className="h-4 w-4 accent-emerald-600"
          />
          Ẩn tin rác
        </label>
      </div>
      )}

      {!single && randomCheck && randomCheck.checked > 0 && (
        <p className={mutedText}>
          Kiểm tra ngẫu nhiên những câu máy tự tin: {formatNumberVi(randomCheck.wrong)} câu sai trên{" "}
          {formatNumberVi(randomCheck.checked)} câu đã xem.
        </p>
      )}

      {isReadOnly && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>Vai trò Phân tích viên chỉ được phép xem hàng đợi, không thể gửi quyết định kiểm duyệt.</span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="ui-card">
          <EmptyWaveState
            title={
              single
                ? "Đang mở phản hồi…"
                : queue.total_matching === 0
                ? VI_WORKSPACE.review.emptyReview
                : "Không có bản ghi nào khớp với bộ lọc hiện tại."
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Left: queue. Everything here is waiting for review, so rows do not repeat that. */}
          <div className={`${panelCls} self-start xl:col-span-5 ${single ? "hidden" : ""}`}>
            <section
              ref={listRef}
              aria-label="Danh sách chờ kiểm duyệt"
              className="scroll-thin max-h-[640px] min-h-0 flex-1 scroll-mt-20 overflow-y-auto xl:max-h-none"
            >
              <div className="divide-y divide-line">
                <AnimatePresence initial={false}>
                  {items.map((it) => {
                    const asp = it.aspects?.[0];
                    const more = (it.aspects?.length || 0) - 1;
                    const isSelected = activeItem?.record_id === it.record_id;
                    return (
                      <motion.button
                        layout={!reducedMotion}
                        initial={reducedMotion ? undefined : { opacity: 0 }}
                        animate={reducedMotion ? undefined : { opacity: 1 }}
                        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
                        transition={{ duration: 0.22, ease: WS_EASE }}
                        key={it.record_id}
                        type="button"
                        aria-current={isSelected ? "true" : undefined}
                        onClick={() => {
                          setSelectedId(it.record_id);
                          if (window.innerWidth < 1280) {
                            requestAnimationFrame(() => {
                              detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                            });
                          }
                        }}
                        className={`relative block w-full cursor-pointer border-l-[3px] py-3.5 pr-4 pl-[13px] text-left transition-colors ${
                          isSelected
                            ? "border-l-emerald-600 bg-slate-100/80 dark:border-l-emerald-500 dark:bg-zinc-800/60"
                            : "border-l-transparent hover:bg-inset"
                        }`}
                      >
                        {stampedId === it.record_id && (
                          <motion.div
                            initial={{ scale: 1.2, opacity: 0.7 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.18, ease: WS_EASE }}
                            className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-emerald-500/15 backdrop-blur-[1px]"
                          >
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-700 text-white shadow-md">
                              <CheckCircle2 className="h-6 w-6" />
                            </span>
                          </motion.div>
                        )}
                        <p className="line-clamp-2 text-sm leading-snug font-medium text-ink">
                          {feedbackTextOrPlaceholder(it.full_text || it.text_preview)}
                        </p>
                        <div className="mt-2 flex items-center gap-2 text-[13px] text-soft">
                          <span className="min-w-0 truncate">
                            {asp ? asp.theme_label : "Chưa có chủ đề"}
                            {more > 0 && ` +${more}`}
                          </span>
                          {asp && (
                            <span className="inline-flex shrink-0 items-center gap-1.5">
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: SENTIMENT_PARTS.find((x) => x.key === asp.sentiment)?.color }}
                              />
                              {sentimentLabelVi(asp.sentiment)}
                            </span>
                          )}
                          {it.priority_flag && (
                            <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-danger-ink">
                              <AlertTriangle className="h-3.5 w-3.5" /> Ưu tiên
                            </span>
                          )}
                        </div>
                        <div className="mt-1 truncate text-xs text-soft">
                          {it.record_id} · {metaOf(it)}
                        </div>
                      </motion.button>
                    );
                  })}
                </AnimatePresence>
              </div>
            </section>
            <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
              <span className={`${mutedText} tabular-nums`}>
                Trang {page}/{pageCount}
                {filteredTotal !== queue.total_matching && ` · ${formatNumberVi(filteredTotal)} mục`}
              </span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                  <ChevronLeft className="h-3.5 w-3.5" /> Trước
                </Button>
                <Button size="sm" disabled={page >= pageCount} onClick={() => goToPage(page + 1)}>
                  Sau <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          {/* Right: read, check the labels, decide. The decision bar stays in view on desktop. */}
          {activeItem && activeEdit && (
            <section ref={detailRef} aria-label="Chi tiết kiểm duyệt" className={`${panelCls} scroll-mt-20 ${single ? "xl:col-span-12" : "xl:col-span-7"}`}>
              <div className="scroll-thin min-h-0 flex-1 space-y-7 overflow-y-auto p-5 sm:p-6">
                {!single && (
                <button
                  type="button"
                  onClick={() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-brand-ink xl:hidden"
                >
                  <ChevronLeft className="h-4 w-4" /> Danh sách
                </button>
                )}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <h3 className="text-sm font-semibold text-ink">{activeItem.record_id}</h3>
                    {activeItem.priority_flag && (
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-danger-ink">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Ưu tiên: {formatKw(activeItem.priority_keywords)}
                      </span>
                    )}
                  </div>
                  <p className={`mt-1 ${mutedText}`}>
                    {metaOf(activeItem)}
                    {displayOrUnknown(activeItem.case_id) !== "Chưa rõ" && ` · ${displayOrUnknown(activeItem.case_id)}`}
                  </p>
                  <p className="mt-5 text-[17px] leading-relaxed text-ink">
                    <HighlightSpan text={humanizeBackendText(activeItem.full_text)} span={shownAspect?.evidence_span} />
                  </p>
                </div>

                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h4 className={sectionTitle}>
                      {activeItem.label_stage === "reviewed" ? "Nhãn đã duyệt" : "Nhãn AI đề xuất"}
                    </h4>
                    {activeItem.uncertainty_reason && (
                      <span className={mutedText}>{needsReviewReasonLabelVi(activeItem.uncertainty_reason)}</span>
                    )}
                  </div>
                  <div className="mt-3 space-y-2">
                    {activeEdit.labels.length === 0 && (
                      <p className={mutedText}>
                        Chưa gắn chủ đề nào. Phê duyệt nếu phản hồi không thuộc chủ đề nào, hoặc thêm chủ đề bên dưới.
                      </p>
                    )}
                    {activeEdit.labels.map((row, idx) => {
                      const original = aspects.find((a) => a.theme_id === row.theme);
                      return (
                        <div
                          key={row.theme}
                          onMouseEnter={() => setShownTheme(row.theme)}
                          onFocus={() => setShownTheme(row.theme)}
                        >
                          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                            <select
                              aria-label={`Chủ đề xác nhận ${idx + 1}`}
                              value={row.theme}
                              disabled={isReadOnly}
                              onChange={(e) =>
                                setLabels(activeEdit.labels.map((l, i) => (i === idx ? { ...l, theme: e.target.value } : l)))
                              }
                              className="ui-field min-h-10 w-full min-w-0 sm:flex-1"
                            >
                              {[row.theme, ...unusedThemes].map((k) => (
                                <option key={k} value={k}>
                                  {THEME_LABELS[k] || k}
                                </option>
                              ))}
                            </select>
                            <span className="relative min-w-0 flex-1 sm:w-40 sm:flex-none">
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute z-1 top-1/2 left-3 h-2 w-2 -translate-y-1/2 rounded-full"
                                style={{ backgroundColor: SENTIMENT_PARTS.find((x) => x.key === row.sent)?.color }}
                              />
                              <select
                                aria-label={`Cảm xúc xác nhận ${idx + 1}`}
                                value={row.sent}
                                disabled={isReadOnly}
                                onChange={(e) =>
                                  setLabels(activeEdit.labels.map((l, i) => (i === idx ? { ...l, sent: e.target.value } : l)))
                                }
                                className="ui-field min-h-10 w-full pl-7"
                              >
                                {["positive", "neutral", "mixed", "negative"].map((k) => (
                                  <option key={k} value={k}>
                                    {sentimentLabelVi(k)}
                                  </option>
                                ))}
                              </select>
                            </span>
                            <button
                              type="button"
                              disabled={isReadOnly}
                              onClick={() => setLabels(activeEdit.labels.filter((_, i) => i !== idx))}
                              aria-label={`Bỏ chủ đề ${THEME_LABELS[row.theme] || row.theme}`}
                              title="Bỏ chủ đề"
                              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-soft transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                          {(!original || original.sentiment !== row.sent || original.confidence != null) && (
                            <p className="mt-1 text-xs text-soft">
                              {!original
                                ? "Bạn thêm"
                                : original.sentiment !== row.sent
                                  ? `AI đề xuất: ${sentimentLabelVi(original.sentiment)}`
                                  : `Độ tin cậy ${((original.confidence || 0) * 100).toFixed(0)}%`}
                            </p>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex flex-wrap items-center gap-4">
                      {activeEdit.labels.length < MAX_THEMES && unusedThemes.length > 0 && (
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => setLabels([...activeEdit.labels, { theme: unusedThemes[0], sent: "neutral" }])}
                          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-[13px] font-medium text-brand-ink hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" /> Thêm chủ đề
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-line px-5 py-4 sm:px-6">
                {needsReason && (
                  <div>
                    <label htmlFor="review-reason" className={`mb-1.5 block ${sectionTitle}`}>
                      {rejecting ? "Lý do từ chối" : "Lý do chỉnh sửa"}
                    </label>
                    <input
                      id="review-reason"
                      key={rejecting ? "reject" : "edit"}
                      autoFocus={rejecting}
                      value={activeEdit.reason}
                      onChange={(e) =>
                        setEdits((m) => ({
                          ...m,
                          [activeItem.record_id]: { ...activeEdit, reason: e.target.value },
                        }))
                      }
                      placeholder="Tối thiểu 5 ký tự"
                      className="ui-field min-h-10 w-full"
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {labelsChanged ? (
                    <>
                      <Button disabled={locked} onClick={() => submitDecision(activeItem, "edit")} className={primaryBtn}>
                        {submitting === "edit" ? <VoiceWaveLoader size="sm" label="Đang lưu chỉnh sửa" /> : <Edit3 className="h-4 w-4" />}
                        Lưu chỉnh sửa
                      </Button>
                      <Button disabled={locked} onClick={() => setLabels(labelsOf(activeItem))} className={quietBtn}>
                        Hoàn tác
                      </Button>
                    </>
                  ) : rejecting ? (
                    <>
                      <Button
                        disabled={locked}
                        onClick={() => submitDecision(activeItem, "reject")}
                        className={`${actionBtn} border-rose-700 bg-rose-700 text-white hover:border-rose-800 hover:bg-rose-800 dark:border-rose-700 dark:bg-rose-700 dark:text-white dark:hover:bg-rose-600`}
                      >
                        {submitting === "reject" ? <VoiceWaveLoader size="sm" label="Đang từ chối" /> : <XCircle className="h-4 w-4" />}
                        Xác nhận từ chối
                      </Button>
                      <Button disabled={locked} onClick={() => setRejectingId("")} className={quietBtn}>
                        Hủy
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button disabled={locked} onClick={() => submitDecision(activeItem, "approve")} className={primaryBtn}>
                        {submitting === "approve" ? <VoiceWaveLoader size="sm" label="Đang phê duyệt" /> : <CheckCircle2 className="h-4 w-4" />}
                        Phê duyệt
                      </Button>
                      <Button disabled={locked} onClick={() => setRejectingId(activeItem.record_id)} className={quietBtn}>
                        Từ chối
                      </Button>
                    </>
                  )}
                  <div className="flex min-w-0 items-center gap-2 max-sm:w-full sm:ml-auto">
                    <label htmlFor="review-reviewer-input" className={`shrink-0 ${mutedText}`}>
                      Người duyệt
                    </label>
                    <input
                      id="review-reviewer-input"
                      value={reviewerName}
                      disabled={isReadOnly}
                      onChange={(e) => setReviewerName(e.target.value)}
                      className="ui-field min-h-10 min-w-0 flex-1 sm:w-44 sm:flex-none"
                      placeholder="Tên của bạn"
                    />
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </motion.div>
  );
}
