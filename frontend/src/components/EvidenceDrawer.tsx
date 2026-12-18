import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Copy, Sparkles, X, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HighlightSpan } from "@/components/HighlightSpan";
import { displayOrUnknown, formatKw, sentVariant } from "@/lib/api";
import { CHANNEL_LABEL, SOURCE_KIND_LABEL, formatCustomerLabel, humanizeBackendText, label } from "@/lib/labels";
import { sentimentLabelVi, stageLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { FeedbackItem } from "@/types/voc";

interface EvidenceDrawerProps {
  item: FeedbackItem | null;
  onClose: () => void;
  onCopyId: (id: string) => void;
}

const pillBadge =
  "rounded-full px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal";

function formatDateTimeVi(raw: string): string {
  const s = String(raw || "");
  const datePart = s.slice(0, 10).split("-");
  if (datePart.length === 3) {
    const timePart = s.slice(11, 16);
    return timePart
      ? `${datePart[2]}/${datePart[1]}/${datePart[0]} · ${timePart}`
      : `${datePart[2]}/${datePart[1]}/${datePart[0]}`;
  }
  return s || "Chưa rõ";
}

function attributionLabelVi(val: string): string {
  const map: Record<string, string> = {
    customer_direct: "Khách hàng phản ánh trực tiếp",
    staff_reported: "Nhân viên ghi nhận lại",
    survey_response: "Khảo sát khách hàng",
    correspondence: "Trao đổi chính thức",
  };
  return map[val] || val;
}

export function EvidenceDrawer({ item, onClose, onCopyId }: EvidenceDrawerProps) {
  const [activeAspectIdx, setActiveAspectIdx] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setActiveAspectIdx(0);
  }, [item?.record_id]);

  useEffect(() => {
    if (!item) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      const closeBtn = dialogRef.current?.querySelector<HTMLElement>("button");
      closeBtn?.focus();
    }, 30);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
      prevFocusRef.current?.focus?.();
    };
  }, [item, onClose]);

  const activeAspect = item?.aspects?.[activeAspectIdx] || item?.aspects?.[0];

  const renderStagePill = (it: FeedbackItem) => {
    if (it.label_stage === "reviewed" || it.label_stage === "approved") {
      return (
        <Badge variant="positive" className={`${pillBadge} gap-1`}>
          <CheckCircle2 className="h-3 w-3" />
          Nhân viên đã xác nhận ({stageLabelVi(it.label_stage)})
        </Badge>
      );
    }
    if (it.label_stage === "rejected") {
      return (
        <Badge variant="negative" className={`${pillBadge} gap-1`}>
          <XCircle className="h-3 w-3" />
          Đã từ chối
        </Badge>
      );
    }
    return (
      <Badge variant={it.needs_review ? "mixed" : "neutral"} className={`${pillBadge} gap-1`}>
        <Sparkles className="h-3 w-3" />
        {it.needs_review ? "Kết quả AI · Chờ kiểm duyệt" : "Kết quả phân tích AI"}
      </Badge>
    );
  };

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          key="evidence-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            key={item.record_id}
            role="dialog"
            aria-modal="true"
            aria-label={VI_WORKSPACE.evidence.ariaLabel}
            initial={{ x: 40, opacity: 0.8 }}
            animate={{ x: 0, opacity: 1, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ x: 40, opacity: 0, transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } }}
            className="h-full w-full max-w-xl overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#0E1117]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-zinc-800">
              <div>
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {VI_WORKSPACE.evidence.eyebrow}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                    {item.record_id}
                  </h3>
                  <button
                    type="button"
                    onClick={() => onCopyId(item.record_id)}
                    title={VI_WORKSPACE.evidence.copyIdTitle}
                    aria-label={VI_WORKSPACE.evidence.copyIdTitle}
                    className="cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2">{renderStagePill(item)}</div>
              </div>
              <Button
                size="sm"
                onClick={onClose}
                className="rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none"
              >
                <X className="h-3.5 w-3.5" /> {VI_WORKSPACE.evidence.close}
              </Button>
            </div>

            {/* Metadata Grid */}
            {(() => {
              const caseVal = displayOrUnknown(item.case_id);
              const custRaw = String(item.customer_id || "").trim();
              const custLabel = formatCustomerLabel(custRaw);
              const prodVal = displayOrUnknown(item.product_id);
              const hasCase = caseVal !== "Chưa rõ";
              const hasCust = Boolean(custLabel);
              const hasProd = prodVal !== "Chưa rõ";
              return (
                <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
                  {!hasCase && !hasCust && !hasProd ? (
                    <div className="col-span-2 text-slate-600 dark:text-zinc-300">
                      Chưa liên kết vụ việc / sản phẩm
                    </div>
                  ) : (
                    <>
                      {hasCase && (
                        <div>
                          <span className="text-slate-600 dark:text-zinc-300">{VI_WORKSPACE.evidence.caseId}</span>{" "}
                          <strong className="text-slate-900 dark:text-zinc-100">{caseVal}</strong>
                        </div>
                      )}
                      {hasCust && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-600 dark:text-zinc-300">{VI_WORKSPACE.evidence.customer}</span>{" "}
                          <strong
                            title={custRaw}
                            className="cursor-help text-slate-900 underline decoration-dotted underline-offset-2 dark:text-zinc-100"
                          >
                            {custLabel}
                          </strong>
                          <button
                            type="button"
                            onClick={() => onCopyId(custRaw)}
                            title={`Sao chép mã khách hàng (${custRaw})`}
                            aria-label={`Sao chép mã khách hàng ${custRaw}`}
                            className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      {hasProd && (
                        <div>
                          <span className="text-slate-600 dark:text-zinc-300">{VI_WORKSPACE.evidence.product}</span>{" "}
                          <strong className="text-slate-900 dark:text-zinc-100">{prodVal}</strong>
                        </div>
                      )}
                    </>
                  )}
                  <div>
                    <span className="text-slate-600 dark:text-zinc-300">{VI_WORKSPACE.evidence.channel}</span>{" "}
                    <strong className="text-slate-900 dark:text-zinc-100">
                      {label(CHANNEL_LABEL, item.channel)}
                    </strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-600 dark:text-zinc-300">{VI_WORKSPACE.evidence.attribution}</span>{" "}
                    <strong className="text-slate-900 dark:text-zinc-100">
                      {label(SOURCE_KIND_LABEL, item.attribution_type)}
                    </strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-600 dark:text-zinc-300">{VI_WORKSPACE.evidence.eventTime}</span>{" "}
                    <strong className="tabular-nums text-slate-900 dark:text-zinc-100">
                      {formatDateTimeVi(item.event_time)}
                    </strong>
                  </div>
                </div>
              );
            })()}

            {/* Priority Alert */}
            {item.priority_flag && (
              <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <div>
                  <strong>{VI_WORKSPACE.evidence.priorityAlert}</strong> {formatKw(item.priority_keywords)}
                </div>
              </div>
            )}

            {/* Source Full Text with Interactive Highlight */}
            <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300">
              {VI_WORKSPACE.evidence.rawTextHeading}
            </div>
            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/40 p-4 text-sm leading-relaxed text-slate-800 dark:border-zinc-800 dark:bg-zinc-950/70 dark:text-zinc-200">
              <HighlightSpan text={humanizeBackendText(item.full_text)} span={activeAspect?.evidence_span} />
            </div>

            {/* Aspects & Evidence List */}
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                {VI_WORKSPACE.evidence.aspectsHeading(item.aspects?.length || 0)}
              </span>
              {(item.aspects?.length || 0) > 1 && (
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  Nhấp từng khía cạnh để tô sáng đoạn trích
                </span>
              )}
            </div>
            <div className="space-y-2.5">
              {(item.aspects || []).map((a, idx) => {
                const isSelected = idx === activeAspectIdx;
                const snippet = humanizeBackendText(a.evidence_span).trim();
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveAspectIdx(idx)}
                    className={`block w-full cursor-pointer rounded-xl border p-3.5 text-left text-sm transition ${
                      isSelected
                        ? "border-emerald-500/60 bg-emerald-50/40 dark:border-emerald-500/50 dark:bg-emerald-500/10"
                        : "border-slate-200 hover:border-slate-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <strong className="text-slate-900 dark:text-zinc-100">{a.theme_label}</strong>
                        <Badge variant={sentVariant(a.sentiment)} className={pillBadge}>
                          {sentimentLabelVi(a.sentiment)}
                        </Badge>
                      </div>
                      {a.confidence != null && (
                        <span className="text-xs tabular-nums text-slate-600 dark:text-zinc-300">
                          {VI_WORKSPACE.evidence.confidencePrefix} {(a.confidence * 100).toFixed(0)}%
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 text-sm text-slate-700 dark:text-zinc-300">
                      {snippet ? `“${snippet}”` : "Áp dụng cho toàn bộ phản hồi"}
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
