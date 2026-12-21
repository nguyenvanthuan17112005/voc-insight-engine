import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { WS_EASE } from "@/components/motion/WorkspaceMotion";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import { EmptyWaveState, VoiceWaveLoader } from "@/components/loading";
import { HighlightSpan } from "@/components/HighlightSpan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest, channelLabelVi, displayOrUnknown, formatKw, sentVariant, THEME_LABELS } from "@/lib/api";
import { feedbackTextOrPlaceholder, humanizeBackendText, label, needsReviewReasonLabelVi, ROLE_LABEL } from "@/lib/labels";
import { formatNumberVi, sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { FeedbackItem, RoleType } from "@/types/voc";

interface ReviewViewProps {
  role: RoleType;
  queue: { total_matching: number; priority_total?: number; items: FeedbackItem[] };
  hideSpam?: boolean;
  onToggleHideSpam?: (hide: boolean) => void;
  onReload: () => void;
  onToast: (msg: string) => void;
}

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

const saasBtn =
  "rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none";

const pillBadge =
  "rounded-full px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal";

export function ReviewView({ role, queue, hideSpam = true, onToggleHideSpam, onReload, onToast }: ReviewViewProps) {
  const defaultReviewerLabel = `${label(ROLE_LABEL, role)} (bạn)`;
  const [reviewerName, setReviewerName] = useState(defaultReviewerLabel);
  const [priorityFilter, setPriorityFilter] = useState<"all" | "priority">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [submitting, setSubmitting] = useState<"approve" | "edit" | "reject" | null>(null);
  const [stampedId, setStampedId] = useState<string>("");
  const [edits, setEdits] = useState<Record<string, { theme: string; sent: string; reason: string }>>({});
  const reducedMotion = Boolean(useReducedMotion());
  const listRef = React.useRef<HTMLElement | null>(null);
  const detailRef = React.useRef<HTMLElement | null>(null);

  const isReadOnly = role === "analyst";

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (queue.items || []).filter((it) => {
      if (priorityFilter === "priority" && !it.priority_flag) return false;
      if (!q) return true;
      return (
        it.record_id.toLowerCase().includes(q) ||
        it.case_id.toLowerCase().includes(q) ||
        it.full_text.toLowerCase().includes(q)
      );
    });
  }, [queue.items, priorityFilter, searchQuery]);

  useEffect(() => {
    if (!filteredItems.length) {
      setSelectedId("");
      return;
    }
    if (!filteredItems.some((it) => it.record_id === selectedId)) {
      setSelectedId(filteredItems[0].record_id);
    }
  }, [filteredItems, selectedId]);

  const activeItem = filteredItems.find((it) => it.record_id === selectedId) || filteredItems[0] || null;
  const priorityCount = (queue.items || []).filter((it) => it.priority_flag).length;
  const totalPriority = queue.priority_total ?? priorityCount;

  const submitDecision = async (it: FeedbackItem, decision: "approve" | "edit" | "reject") => {
    if (isReadOnly) {
      onToast("Vai trò Phân tích viên không có quyền phê duyệt hoặc chỉnh sửa.");
      return;
    }
    const ed = edits[it.record_id] || {
      theme: it.aspects?.[0]?.theme_id || "response_time",
      sent: it.aspects?.[0]?.sentiment || "neutral",
      reason: "",
    };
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
      };
      if (decision === "edit") {
        payload.themes = [ed.theme];
        payload.sentiment_hint = ed.sent;
        payload.aspect_sentiments = { [ed.theme]: ed.sent };
      }
      await apiRequest("/api/review/decision", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const actionLabel = decision === "approve" ? "phê duyệt" : decision === "edit" ? "chỉnh sửa" : "từ chối";
      if (decision === "approve" && !reducedMotion) {
        setStampedId(it.record_id);
        await new Promise((r) => window.setTimeout(r, 180));
        setStampedId("");
      }
      onToast(`Đã ${actionLabel} bản ghi ${it.record_id}`);
      onReload();
    } catch (e: any) {
      onToast(`Lỗi: ${e.message}`);
    } finally {
      setSubmitting(null);
    }
  };

  const ctrlCls =
    "rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700/90 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400 dark:focus:bg-zinc-900";

  const activeAspect = activeItem?.aspects?.[0] || {
    theme_id: "response_time",
    theme_label: THEME_LABELS.response_time,
    sentiment: "neutral",
    evidence_span: "",
    confidence: null as number | null,
  };
  const activeEdit = activeItem
    ? edits[activeItem.record_id] || {
        theme: activeAspect.theme_id,
        sent: activeAspect.sentiment,
        reason: "",
      }
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-4"
    >
      {/* Header & Controls */}
      <div className={`${cardShell} flex flex-col justify-between gap-4 p-4 sm:p-5 lg:flex-row lg:items-center`}>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Hàng đợi kiểm duyệt kết quả AI
            </h2>
            <Badge variant="mixed" className={pillBadge}>
              {formatNumberVi(queue.total_matching)} chờ duyệt
            </Badge>
            {totalPriority > 0 && (
              <Badge variant="negative" className={pillBadge}>
                {formatNumberVi(totalPriority)} ưu tiên
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Đối chiếu văn bản gốc với nhãn AI đề xuất, sau đó phê duyệt, điều chỉnh hoặc từ chối.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Lọc bản ghi trong hàng đợi"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã hoặc nội dung..."
              className={`${ctrlCls} w-44 pl-8`}
            />
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setPriorityFilter("all")}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                priorityFilter === "all"
                  ? "bg-white text-slate-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-slate-500 hover:text-slate-800 dark:text-zinc-400"
              }`}
            >
              Tất cả
            </button>
            <button
              type="button"
              onClick={() => setPriorityFilter("priority")}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                priorityFilter === "priority"
                  ? "bg-rose-50 text-rose-700 shadow-2xs dark:bg-rose-500/20 dark:text-rose-300"
                  : "text-slate-500 hover:text-slate-800 dark:text-zinc-400"
              }`}
            >
              Chỉ ưu tiên
            </button>
          </div>

          {onToggleHideSpam && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-zinc-700/80 dark:bg-[#1B1F27] dark:text-zinc-200">
              <input
                type="checkbox"
                checked={hideSpam}
                onChange={(e) => onToggleHideSpam(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              Ẩn tin rác
            </label>
          )}

          <div className="flex items-center gap-1.5">
            <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <label
              htmlFor="review-reviewer-input"
              className="whitespace-nowrap text-xs font-medium text-slate-600 dark:text-zinc-300"
            >
              Người kiểm duyệt
            </label>
            <input
              id="review-reviewer-input"
              aria-label="Tên người kiểm duyệt"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              className={`${ctrlCls} w-48`}
              placeholder="Nhập tên người kiểm duyệt..."
            />
          </div>
        </div>
      </div>

      {isReadOnly && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>Vai trò Phân tích viên chỉ được phép xem hàng đợi, không thể gửi quyết định kiểm duyệt.</span>
        </div>
      )}

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className={cardShell}>
          <EmptyWaveState
            title={
              queue.items.length === 0
                ? VI_WORKSPACE.review.emptyReview
                : "Không có bản ghi nào khớp với bộ lọc hiện tại."
            }
          />
        </div>
      ) : (
        /* Master-Detail Layout */
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left: Queue List */}
          <section
            ref={listRef}
            aria-label="Danh sách chờ kiểm duyệt"
            className={`${cardShell} max-h-[680px] overflow-y-auto xl:col-span-5`}
          >
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              <AnimatePresence initial={false}>
              {filteredItems.slice(0, 20).map((it) => {
                const asp = it.aspects?.[0];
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
                    onClick={() => {
                      setSelectedId(it.record_id);
                      if (window.innerWidth < 1280) {
                        requestAnimationFrame(() => {
                          detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                        });
                      }
                    }}
                    className={`relative block w-full cursor-pointer p-4 text-left transition ${
                      isSelected
                        ? "bg-emerald-50/75 dark:bg-emerald-500/12"
                        : "hover:bg-slate-50/80 dark:hover:bg-zinc-900/50"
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
                    <p className="line-clamp-2 text-sm font-medium leading-snug text-slate-900 dark:text-zinc-100">
                      {feedbackTextOrPlaceholder(it.full_text || it.text_preview)}
                    </p>

                    {asp && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-medium text-slate-700 dark:text-zinc-200">
                          {asp.theme_label}
                        </span>
                        <Badge variant={sentVariant(asp.sentiment)} className={pillBadge}>
                          {sentimentLabelVi(asp.sentiment)}
                        </Badge>
                        {asp.confidence != null && (
                          <span className="tabular-nums text-slate-600 dark:text-zinc-300">
                            {(asp.confidence * 100).toFixed(0)}% tin cậy
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-slate-500 dark:text-zinc-400">
                        {[
                          it.record_id,
                          channelLabelVi(it.channel),
                          displayOrUnknown(it.site) !== "Chưa rõ" ? displayOrUnknown(it.site) : "",
                          displayOrUnknown(it.product_id) !== "Chưa rõ" ? displayOrUnknown(it.product_id) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {it.priority_flag && (
                          <Badge variant="negative" className={pillBadge}>
                            Ưu tiên
                          </Badge>
                        )}
                        <Badge variant="mixed" className={pillBadge}>
                          Chờ duyệt
                        </Badge>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
              </AnimatePresence>
            </div>
          </section>

          {/* Right: Detail & Decision Panel */}
          {activeItem && activeEdit && (
            <section
              ref={detailRef}
              aria-label="Chi tiết kiểm duyệt"
              className={`${cardShell} space-y-4 p-5 xl:col-span-7`}
            >
              <button
                type="button"
                onClick={() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 xl:hidden dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                ← Quay lại danh sách
              </button>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-zinc-800/80">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-zinc-50">
                      {activeItem.record_id}
                    </h3>
                    <Badge variant="mixed" className={`${pillBadge} gap-1`}>
                      <Sparkles className="h-3 w-3" />
                      Kết quả AI · Chờ xác nhận
                    </Badge>
                  </div>
                  {(() => {
                    const parts: string[] = [];
                    const caseVal = displayOrUnknown(activeItem.case_id);
                    const prodVal = displayOrUnknown(activeItem.product_id);
                    if (caseVal !== "Chưa rõ") parts.push(`Vụ việc: ${caseVal}`);
                    parts.push(`Kênh: ${channelLabelVi(activeItem.channel)}`);
                    if (prodVal !== "Chưa rõ") parts.push(`Sản phẩm: ${prodVal}`);
                    return (
                      <div className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                        {parts.join(" · ")}
                      </div>
                    );
                  })()}
                </div>
                {activeItem.uncertainty_reason && (
                  <Badge variant="neutral" className={pillBadge}>
                    Lý do: {needsReviewReasonLabelVi(activeItem.uncertainty_reason)}
                  </Badge>
                )}
              </div>

              {activeItem.priority_flag && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div>
                    <strong>Cảnh báo ưu tiên:</strong> {formatKw(activeItem.priority_keywords)}
                  </div>
                </div>
              )}

              {/* Source Text with Highlight */}
              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Văn bản gốc (tô sáng bằng chứng nguồn):
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm leading-relaxed text-slate-800 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-200">
                  <HighlightSpan text={humanizeBackendText(activeItem.full_text)} span={activeAspect.evidence_span} />
                </div>
              </div>

              {/* AI Predictions */}
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Nhận diện từ AI ({activeItem.aspects?.length || 0} khía cạnh):
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(activeItem.aspects || []).map((a, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-900 dark:text-zinc-100">{a.theme_label}</strong>
                        <Badge variant={sentVariant(a.sentiment)} className={pillBadge}>
                          {sentimentLabelVi(a.sentiment)}
                        </Badge>
                      </div>
                      {a.confidence != null && (
                        <div className="mt-1 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                          Độ tin cậy: {(a.confidence * 100).toFixed(0)}%
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Decision Controls */}
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  Quyết định của nhân viên kiểm duyệt
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-zinc-400">
                      Chủ đề xác nhận
                    </label>
                    <select
                      aria-label="Chủ đề xác nhận"
                      value={activeEdit.theme}
                      onChange={(e) =>
                        setEdits((m) => ({
                          ...m,
                          [activeItem.record_id]: { ...activeEdit, theme: e.target.value },
                        }))
                      }
                      className={`${ctrlCls} w-full`}
                    >
                      {Object.entries(THEME_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-zinc-400">
                      Cảm xúc xác nhận
                    </label>
                    <select
                      aria-label="Cảm xúc xác nhận"
                      value={activeEdit.sent}
                      onChange={(e) =>
                        setEdits((m) => ({
                          ...m,
                          [activeItem.record_id]: { ...activeEdit, sent: e.target.value },
                        }))
                      }
                      className={`${ctrlCls} w-full`}
                    >
                      {["positive", "neutral", "mixed", "negative"].map((s) => (
                        <option key={s} value={s}>
                          {sentimentLabelVi(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-zinc-400">
                    Lý do điều chỉnh / từ chối (bắt buộc tối thiểu 5 ký tự khi Sửa hoặc Từ chối)
                  </label>
                  <input
                    value={activeEdit.reason}
                    onChange={(e) =>
                      setEdits((m) => ({
                        ...m,
                        [activeItem.record_id]: { ...activeEdit, reason: e.target.value },
                      }))
                    }
                    placeholder="Nhập lý do chỉnh sửa hoặc từ chối..."
                    className={`${ctrlCls} w-full`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    disabled={isReadOnly || submitting !== null}
                    onClick={() => submitDecision(activeItem, "approve")}
                    className={`${saasBtn} border-emerald-600 bg-emerald-700 text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-700 dark:hover:bg-emerald-500`}
                  >
                    {submitting === "approve" ? (
                      <VoiceWaveLoader size="sm" label="Đang phê duyệt" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    Phê duyệt
                  </Button>
                  <Button
                    size="sm"
                    disabled={isReadOnly || submitting !== null}
                    onClick={() => submitDecision(activeItem, "edit")}
                    className={`${saasBtn} border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800`}
                  >
                    {submitting === "edit" ? (
                      <VoiceWaveLoader size="sm" label="Đang lưu chỉnh sửa" />
                    ) : (
                      <Edit3 className="h-3.5 w-3.5" />
                    )}
                    Lưu chỉnh sửa
                  </Button>
                  <Button
                    size="sm"
                    disabled={isReadOnly || submitting !== null}
                    onClick={() => submitDecision(activeItem, "reject")}
                    className={`${saasBtn} border-rose-300 bg-white text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-400 dark:hover:bg-rose-950/40`}
                  >
                    {submitting === "reject" ? (
                      <VoiceWaveLoader size="sm" label="Đang từ chối" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    Từ chối
                  </Button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </motion.div>
  );
}
