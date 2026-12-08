import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { WS_EASE } from "@/components/motion/WorkspaceMotion";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest, formatKw, sentVariant } from "@/lib/api";
import { formatNumberVi, sentimentLabelVi } from "@/locales/vi-VN";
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

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

export function ThemesView({
  role,
  overview,
  providers,
  onDrillTheme,
  onError,
}: ThemesViewProps) {
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [sandboxText, setSandboxText] = useState(
    "Motor ABB bị nóng bất thường và có mùi khét nhưng đội kỹ thuật hỗ trợ rất nhiệt tình, giao hàng không chậm."
  );
  const [sandboxProvider, setSandboxProvider] = useState("hybrid_vietnamese");
  const [sandboxRes, setSandboxRes] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());

  const runSandbox = async () => {
    setRunning(true);
    try {
      const res = await apiRequest("/api/ai/analyze", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: sandboxText, provider_id: sandboxProvider }),
      });
      setSandboxRes(res);
    } catch (e: any) {
      onError(e?.message || "Không thể phân tích văn bản mẫu");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5 animate-view-in">
      {/* Main Theme Breakdown */}
      <div className={`${cardShell} p-5`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              {VI_WORKSPACE.themes.breakdownTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-300">
              Phân bổ khía cạnh và cảm xúc trên từng chủ đề nghiệp vụ (một phản hồi có thể gắn nhiều chủ đề).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-zinc-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Tích cực
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Trung tính
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Hỗn hợp
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Tiêu cực
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-500 dark:border-zinc-800 dark:bg-[#1E222B] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">{VI_WORKSPACE.themes.colTheme}</th>
                <th className="px-4 py-3">{VI_WORKSPACE.themes.colItems}</th>
                <th className="px-4 py-3">{VI_WORKSPACE.themes.colCases}</th>
                <th className="px-4 py-3 min-w-[240px]">Tỷ lệ cảm xúc</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
              {overview.theme_metrics.map((t, idx) => {
                const pos = t.sentiment_breakdown.positive || 0;
                const neu = t.sentiment_breakdown.neutral || 0;
                const mix = t.sentiment_breakdown.mixed || 0;
                const neg = t.sentiment_breakdown.negative || 0;
                const sum = Math.max(1, pos + neu + mix + neg);

                return (
                  <tr key={t.theme_id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/30">
                    <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-zinc-100">
                      {t.theme_label}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-slate-700 dark:text-zinc-300">
                      {formatNumberVi(t.item_count)} ({t.item_share_pct}%)
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-slate-700 dark:text-zinc-300">
                      {formatNumberVi(t.case_count)}
                    </td>
                    <td className="px-4 py-3.5">
                      <motion.div
                        initial={reducedMotion ? undefined : { scaleX: 0 }}
                        animate={reducedMotion ? undefined : { scaleX: 1 }}
                        transition={{ duration: 0.4, delay: idx * 0.04, ease: WS_EASE }}
                        className="flex h-2.5 w-full origin-left overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800"
                      >
                        <div className="bg-emerald-500" style={{ width: `${(pos / sum) * 100}%` }} title={`Tích cực: ${pos}`} />
                        <div className="bg-slate-400" style={{ width: `${(neu / sum) * 100}%` }} title={`Trung tính: ${neu}`} />
                        <div className="bg-amber-500" style={{ width: `${(mix / sum) * 100}%` }} title={`Hỗn hợp: ${mix}`} />
                        <div className="bg-rose-500" style={{ width: `${(neg / sum) * 100}%` }} title={`Tiêu cực: ${neg}`} />
                      </motion.div>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                        <span className="text-emerald-700 dark:text-emerald-400">{pos} tích cực</span>
                        <span>· {neu} trung tính</span>
                        <span>· {mix} hỗn hợp</span>
                        <span className="text-rose-600 dark:text-rose-400">· {neg} tiêu cực</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        size="sm"
                        onClick={() => onDrillTheme(t.theme_id)}
                        className="rounded-lg font-sans text-xs font-medium normal-case shadow-none"
                      >
                        Xem bằng chứng →
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Progressive Disclosure: AI Sandbox */}
      <div className={`${cardShell} p-5`}>
        <button
          type="button"
          onClick={() => setSandboxOpen((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              Kiểm thử phân tích nhanh một câu phản hồi (Tùy chọn)
            </span>
          </div>
          {sandboxOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {sandboxOpen && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-zinc-800">
            <textarea
              rows={2}
              value={sandboxText}
              onChange={(e) => setSandboxText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-800 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-[#13161D] dark:text-zinc-100"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={sandboxProvider}
                onChange={(e) => setSandboxProvider(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-zinc-700 dark:bg-[#1B1F27] dark:text-zinc-100"
              >
                {(providers.length > 0 ? providers : [{ id: "hybrid_vietnamese", label: "Hybrid Tiếng Việt" }]).map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.label || p.id}
                  </option>
                ))}
              </select>
              <Button
                variant="primary"
                disabled={running}
                onClick={runSandbox}
                className="rounded-lg border-emerald-600 bg-emerald-600 font-sans text-xs font-semibold normal-case text-white shadow-none dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
              >
                {running ? "Đang phân tích..." : "Phân tích thử"}
              </Button>
            </div>

            {sandboxRes && (
              <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-xs dark:border-zinc-800 dark:bg-[#13161D]">
                {sandboxRes.priority_flag && (
                  <div className="font-semibold text-rose-600 dark:text-rose-400">
                    Cảnh báo ưu tiên: {formatKw(sandboxRes.priority_keywords)}
                  </div>
                )}
                {(sandboxRes.aspects || []).map((a: any, i: number) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200">{a.theme_label}</span>
                    <Badge variant={sentVariant(a.sentiment)} className="rounded-full px-2 py-0.5 text-xs">
                      {sentimentLabelVi(a.sentiment)}
                    </Badge>
                    <span className="text-slate-500 dark:text-zinc-400">
                      ({Math.round((a.confidence || 0) * 100)}% tin cậy)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
