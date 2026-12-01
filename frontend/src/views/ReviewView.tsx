import React, { useState } from "react";
import { HighlightSpan } from "@/components/HighlightSpan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest, formatKw, THEME_LABELS } from "@/lib/api";
import { sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { FeedbackItem, RoleType } from "@/types/voc";

interface ReviewViewProps {
  role: RoleType;
  queue: { total_matching: number; items: FeedbackItem[] };
  onReload: () => void;
  onToast: (msg: string) => void;
}

export function ReviewView({ role, queue, onReload, onToast }: ReviewViewProps) {
  const [reviewerName, setReviewerName] = useState("VoC_Reviewer_SongNhat");
  const [edits, setEdits] = useState<Record<string, { theme: string; sent: string; reason: string }>>({});

  const submitDecision = async (it: FeedbackItem, decision: "approve" | "edit" | "reject") => {
    const ed = edits[it.record_id] || {
      theme: it.aspects?.[0]?.theme_id || "product_quality",
      sent: it.aspects?.[0]?.sentiment || "neutral",
      reason: "",
    };
    try {
      await apiRequest("/api/review/decision", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          record_id: it.record_id,
          decision,
          reviewer: reviewerName,
          new_theme_id: ed.theme,
          new_sentiment: ed.sent,
          reason: ed.reason,
        }),
      });
      const actionLabel = decision === "approve" ? "Phê duyệt" : decision === "edit" ? "Chỉnh sửa" : "Từ chối";
      onToast(`Đã ${actionLabel.toLowerCase()} bản ghi ${it.record_id}`);
      onReload();
    } catch (e: any) {
      onToast(`Lỗi: ${e.message}`);
    }
  };

  const ctrlCls =
    "rounded-[2px] border border-zinc-900/25 bg-white px-2 py-1 font-mono text-xs text-zinc-900 outline-none focus:border-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400";

  return (
    <Card className="animate-view-in">
      <CardHeader>
        <div>
          <CardTitle>{VI_WORKSPACE.review.reviewTitle}</CardTitle>
          <CardDescription>Đang chờ duyệt: {queue.total_matching} bản ghi (ưu tiên cờ cảnh báo an toàn trước)</CardDescription>
        </div>
        <input
          value={reviewerName}
          onChange={(e) => setReviewerName(e.target.value)}
          className={`${ctrlCls} px-2.5 py-1.5`}
          placeholder="Tên người kiểm duyệt"
        />
      </CardHeader>
      <CardContent className="space-y-3">
        {queue.items.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">{VI_WORKSPACE.review.emptyReview}</div>
        ) : (
          queue.items.slice(0, 12).map((it) => {
            const asp = it.aspects?.[0] || { theme_id: "product_quality", sentiment: "neutral", evidence_span: "" };
            const ed = edits[it.record_id] || { theme: asp.theme_id, sent: asp.sentiment, reason: "" };
            return (
              <div key={it.record_id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <div>
                    <strong>{it.record_id}</strong> · {it.channel} · {it.attribution_type}{" "}
                    {it.priority_flag && <Badge variant="negative">ƯU TIÊN: {formatKw(it.priority_keywords)}</Badge>}
                  </div>
                  <Badge variant="mixed">{it.uncertainty_reason || "Cần kiểm duyệt"}</Badge>
                </div>
                <div className="mb-2.5 rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                  <HighlightSpan text={it.full_text} span={asp.evidence_span} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={ed.theme}
                    onChange={(e) => setEdits((m) => ({ ...m, [it.record_id]: { ...ed, theme: e.target.value } }))}
                    className={ctrlCls}
                  >
                    {Object.entries(THEME_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <select
                    value={ed.sent}
                    onChange={(e) => setEdits((m) => ({ ...m, [it.record_id]: { ...ed, sent: e.target.value } }))}
                    className={ctrlCls}
                  >
                    {["positive", "neutral", "mixed", "negative"].map((s) => (
                      <option key={s} value={s}>{sentimentLabelVi(s)}</option>
                    ))}
                  </select>
                  <input
                    value={ed.reason}
                    onChange={(e) => setEdits((m) => ({ ...m, [it.record_id]: { ...ed, reason: e.target.value } }))}
                    placeholder="Lý do chỉnh sửa / loại bỏ (bắt buộc nếu Sửa/Từ chối)"
                    className={`${ctrlCls} min-w-[220px] flex-1 px-2.5`}
                  />
                  <Button variant="ok" size="sm" onClick={() => submitDecision(it, "approve")}>✓ Phê duyệt</Button>
                  <Button variant="warn" size="sm" onClick={() => submitDecision(it, "edit")}>✎ Sửa nhãn</Button>
                  <Button variant="danger" size="sm" onClick={() => submitDecision(it, "reject")}>✕ Từ chối</Button>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
