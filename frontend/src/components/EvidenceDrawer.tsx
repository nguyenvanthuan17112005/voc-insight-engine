import React from "react";
import { Copy, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HighlightSpan } from "@/components/HighlightSpan";
import { formatKw, sentVariant } from "@/lib/api";
import { sentimentLabelVi, stageLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { FeedbackItem } from "@/types/voc";

interface EvidenceDrawerProps {
  item: FeedbackItem | null;
  onClose: () => void;
  onCopyId: (id: string) => void;
}

export function EvidenceDrawer({ item, onClose, onCopyId }: EvidenceDrawerProps) {
  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px] transition-opacity"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={VI_WORKSPACE.evidence.ariaLabel}
        className="animate-view-in h-full w-full max-w-xl overflow-y-auto border-l-2 border-zinc-900 bg-[#F4F3EE] p-6 shadow-2xl dark:border-emerald-500/70 dark:bg-[#0E0E12]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-zinc-900/20 pb-3 dark:border-zinc-800">
          <div>
            <div className="font-mono text-[10.5px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-emerald-400">
              {VI_WORKSPACE.evidence.eyebrow}
            </div>
            <div className="mt-0.5 flex items-center gap-2">
              <h3 className="font-mono text-base font-bold text-zinc-950 dark:text-zinc-50">{item.record_id}</h3>
              <button
                onClick={() => onCopyId(item.record_id)}
                title={VI_WORKSPACE.evidence.copyIdTitle}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <Button size="sm" onClick={onClose}>
            <X className="h-3.5 w-3.5" /> {VI_WORKSPACE.evidence.close}
          </Button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/70">
          <div><span className="text-slate-400">{VI_WORKSPACE.evidence.caseId}</span> <strong>{item.case_id}</strong></div>
          <div><span className="text-slate-400">{VI_WORKSPACE.evidence.customer}</span> <strong>{item.customer_id}</strong></div>
          <div><span className="text-slate-400">{VI_WORKSPACE.evidence.channel}</span> <strong>{item.channel}</strong></div>
          <div><span className="text-slate-400">{VI_WORKSPACE.evidence.product}</span> <strong>{item.product_id}</strong></div>
          <div><span className="text-slate-400">{VI_WORKSPACE.evidence.attribution}</span> <Badge variant="neutral">{item.attribution_type}</Badge></div>
          <div><span className="text-slate-400">{VI_WORKSPACE.evidence.stage}</span> <Badge>{stageLabelVi(item.label_stage)}</Badge></div>
          <div className="col-span-2"><span className="text-slate-400">{VI_WORKSPACE.evidence.eventTime}</span> <strong>{item.event_time}</strong></div>
        </div>

        {item.priority_flag && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <strong>{VI_WORKSPACE.evidence.priorityAlert}</strong> {formatKw(item.priority_keywords)}
          </div>
        )}

        <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
          {VI_WORKSPACE.evidence.rawTextHeading}
        </div>
        <div className="mb-5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200">
          <HighlightSpan text={item.full_text} span={item.aspects?.[0]?.evidence_span} />
        </div>

        <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          {VI_WORKSPACE.evidence.aspectsHeading(item.aspects?.length || 0)}
        </div>
        <div className="space-y-2">
          {(item.aspects || []).map((a, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <strong>{a.theme_label}</strong>
                  <Badge variant={sentVariant(a.sentiment)}>{sentimentLabelVi(a.sentiment)}</Badge>
                </div>
                <span className="text-[11px] text-slate-400">
                  {VI_WORKSPACE.evidence.confidencePrefix} {(a.confidence * 100).toFixed(0)}% · [{a.span_start}:{a.span_end}]
                </span>
              </div>
              <div className="mt-1.5 text-slate-500 dark:text-slate-400">"{a.evidence_span}"</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
