import React, { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiRequest, formatKw, sentVariant } from "@/lib/api";
import { sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { AIProviderInfo, OverviewData, RoleType } from "@/types/voc";

interface ThemesViewProps {
  role: RoleType;
  overview: OverviewData;
  providers: AIProviderInfo[];
  evalSummary?: any;
  onDrillTheme: (themeId: string) => void;
  onError: (msg: string) => void;
}

export function ThemesView({ role, overview, providers, evalSummary, onDrillTheme, onError }: ThemesViewProps) {
  const [sandboxText, setSandboxText] = useState(
    "Motor ABB bị nóng bất thường và có mùi khét nhưng đội kỹ thuật hỗ trợ rất nhiệt tình, giao hàng không chậm."
  );
  const [sandboxProvider, setSandboxProvider] = useState("hybrid_vietnamese");
  const [sandboxRes, setSandboxRes] = useState<any>(null);

  return (
    <div className="animate-view-in space-y-4">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>{VI_WORKSPACE.themes.breakdownTitle}</CardTitle>
            <CardDescription>Mô hình: {overview.batch_meta.model_version}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="p-2.5">{VI_WORKSPACE.themes.colTheme}</th>
                  <th className="p-2.5">{VI_WORKSPACE.themes.colItems}</th>
                  <th className="p-2.5">{VI_WORKSPACE.themes.colCases}</th>
                  <th className="p-2.5">{VI_WORKSPACE.themes.colBreakdown}</th>
                  <th className="p-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {overview.theme_metrics.map((t) => (
                  <tr key={t.theme_id} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="p-2.5 font-semibold">{t.theme_label}</td>
                    <td className="p-2.5 tabular-nums">{t.item_count} ({t.item_share_pct}%)</td>
                    <td className="p-2.5 tabular-nums">{t.case_count}</td>
                    <td className="space-x-1 p-2.5">
                      <Badge variant="positive">{t.sentiment_breakdown.positive || 0}</Badge>
                      <Badge variant="neutral">{t.sentiment_breakdown.neutral || 0}</Badge>
                      <Badge variant="mixed">{t.sentiment_breakdown.mixed || 0}</Badge>
                      <Badge variant="negative">{t.sentiment_breakdown.negative || 0}</Badge>
                    </td>
                    <td className="p-2.5">
                      <Button size="sm" onClick={() => onDrillTheme(t.theme_id)}>Xem bằng chứng →</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>{VI_WORKSPACE.themes.providersTitle}</CardTitle>
              <CardDescription>Hỗ trợ Lexicon Baseline, Ollama nội bộ &amp; Colab Pro PhoBERT</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {providers.map((p) => (
              <div key={p.id} className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
                <div>
                  <div className="text-xs font-semibold">{p.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{p.description}</div>
                </div>
                <Badge variant={p.available ? "positive" : "neutral"}>
                  {p.available ? VI_WORKSPACE.themes.online : VI_WORKSPACE.themes.offline}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>{VI_WORKSPACE.themes.sandboxTitle}</CardTitle>
              <CardDescription>Phân tích trực tiếp bằng hệ thống AI 5 lớp Python</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <textarea
              rows={3}
              value={sandboxText}
              onChange={(e) => setSandboxText(e.target.value)}
              className="mb-2.5 w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            />
            <div className="mb-2.5 flex gap-2">
              <select
                value={sandboxProvider}
                onChange={(e) => setSandboxProvider(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.available}>
                    {p.name} {!p.available ? "(Ngoại tuyến)" : ""}
                  </option>
                ))}
              </select>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  try {
                    const res = await apiRequest("/api/ai/analyze", role, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ text: sandboxText, provider_id: sandboxProvider }),
                    });
                    setSandboxRes(res);
                  } catch (e: any) {
                    onError(e.message);
                  }
                }}
              >
                Phân tích ngay
              </Button>
            </div>
            {sandboxRes && (
              <div className="rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-800/80">
                <div className="mb-1.5 font-semibold">
                  Mô hình: {sandboxRes.model_version}{" "}
                  {sandboxRes.priority_flag ? (
                    <Badge variant="negative">ƯU TIÊN: {formatKw(sandboxRes.priority_keywords)}</Badge>
                  ) : (
                    <Badge variant="positive">KHÔNG CÓ CỜ AN TOÀN</Badge>
                  )}
                </div>
                {(sandboxRes.aspects || []).map((a: any, i: number) => (
                  <div key={i} className="mt-1">
                    • <strong>{a.theme_label}</strong>{" "}
                    <Badge variant={sentVariant(a.sentiment)}>{sentimentLabelVi(a.sentiment)}</Badge> — "{a.evidence_span}"
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {evalSummary?.evaluation && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Đối chuẩn chất lượng AI (AT-01, AT-02, AT-03)</CardTitle>
              <CardDescription>
                Đánh giá định lượng trên tập {evalSummary.evaluation.evaluated_records} bản ghi tổng hợp · Cần đánh giá độc lập trên dữ liệu thật sau G0/G1
              </CardDescription>
            </div>
            <Badge variant="mixed">Chuẩn thử nghiệm tổng hợp</Badge>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/70">
              <div className="text-slate-500 dark:text-slate-400">AT-01 Theme Macro F1</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{evalSummary.evaluation.at01_theme_macro_f1}</div>
              <div className="mt-2 space-y-1">
                {Object.entries(evalSummary.evaluation.at01_per_theme_f1 || {}).map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{k}</span>
                    <strong className="tabular-nums">{String(v)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/70">
              <div className="text-slate-500 dark:text-slate-400">AT-02 Sentiment Macro F1</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{evalSummary.evaluation.at02_sentiment_macro_f1}</div>
              <div className="mt-2 space-y-1">
                {Object.entries(evalSummary.evaluation.at02_per_sentiment_f1 || {}).map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{sentimentLabelVi(k)}</span>
                    <strong className="tabular-nums">{String(v)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/70">
              <div className="text-slate-500 dark:text-slate-400">AT-03 Độ phủ cảnh báo an toàn</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {(Number(evalSummary.evaluation.at03_safety_recall) * 100).toFixed(2)}%
              </div>
              <p className="mt-2 text-slate-500 dark:text-slate-400">
                Đã gắn cờ <strong>{evalSummary.evaluation.at03_safety_flagged}/{evalSummary.evaluation.at03_safety_total}</strong> ca an toàn/sự cố nghiêm trọng bằng bộ quét luật xác định.
              </p>
            </div>
          </CardContent>
          {evalSummary.hybrid_benchmark && (
            <CardContent className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                So sánh trước / sau nâng cấp trên tập kiểm thử độc lập (N = {evalSummary.hybrid_benchmark.test_split_size}, tách theo case_id)
              </div>
              <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                  <div className="text-slate-400">Theme Macro F1</div>
                  <div className="mt-1 font-bold tabular-nums">
                    {evalSummary.hybrid_benchmark.before_lexicon_baseline.theme.macro_f1} →{" "}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {evalSummary.hybrid_benchmark.after_hybrid_vietnamese.theme.macro_f1}
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                  <div className="text-slate-400">Sentiment Macro F1</div>
                  <div className="mt-1 font-bold tabular-nums">
                    {evalSummary.hybrid_benchmark.before_lexicon_baseline.sentiment.macro_f1} →{" "}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {evalSummary.hybrid_benchmark.after_hybrid_vietnamese.sentiment.macro_f1}
                    </span>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                  <div className="text-slate-400">Độ phủ an toàn (AT-03)</div>
                  <div className="mt-1 font-bold tabular-nums">
                    {evalSummary.hybrid_benchmark.before_lexicon_baseline.safety_recall} →{" "}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {evalSummary.hybrid_benchmark.after_hybrid_vietnamese.safety_recall}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  );
}
