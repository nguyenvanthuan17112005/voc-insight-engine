import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { WS_EASE } from "@/components/motion/WorkspaceMotion";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AnalysisReplay } from "@/components/AnalysisReplay";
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

// Example sentences taken from the RFP (ANL 03, Annex B) so a demo can show each case in one click.
const SANDBOX_EXAMPLES = [
  "Báo giá rõ ràng nhưng phản hồi chậm",
  "Giao hàng không hề trễ",
  "Không có gì phàn nàn",
  "Ừ, giao nhanh thật, đợi 2 tuần mới tới",
  "Biến tần bốc khói khi chạy tải cao",
];

// Typical SongNhat sales and service feedback (products and services listed on songnhat.com.vn).
const SANDBOX_INDUSTRY_EXAMPLES = [
  "Motor M2BAX 15kW quấn dây lại xong vẫn rung mạnh",
  "Biến tần ACS580 báo lỗi quá dòng liên tục",
  "Chưa nhận được CO/CQ cho lô motor ABB",
  "Báo giá quấn lại motor chưa ghi rõ thời gian bảo hành",
  "Bạc đạn Dodge thay được 2 tháng đã kêu",
];

const REVIEW_REASON_VI: Record<string, string> = {
  no_complaint_statement: "Câu \"không phàn nàn\" không có nghĩa là tích cực, cần người duyệt",
  possible_sarcasm_or_contradiction: "Tín hiệu trái ngược, có thể là mỉa mai, cần người duyệt",
};

/** /api/ai/analyze returns aspects as {theme_id: sentiment}; older paths returned a list. Accept both. */
function normalizeSandboxAspects(res: any, themeLabels: Record<string, string>) {
  const raw = res?.aspects;
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    return Object.entries(raw).map(([themeId, sentiment]) => ({
      theme_id: themeId,
      theme_label: themeLabels[themeId] || themeId,
      sentiment,
    }));
  }
  return [];
}

export function ThemesView({
  role,
  overview,
  providers,
  onDrillTheme,
  onError,
}: ThemesViewProps) {
  const [sandboxOpen, setSandboxOpen] = useState(true);
  const [sandboxText, setSandboxText] = useState(
    "Motor ABB bị nóng bất thường và có mùi khét nhưng đội kỹ thuật hỗ trợ rất nhiệt tình, giao hàng không chậm."
  );
  const [sandboxProvider, setSandboxProvider] = useState("hybrid_vietnamese");
  const [sandboxRes, setSandboxRes] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());
  const themeLabels: Record<string, string> = Object.fromEntries(
    (overview.theme_metrics || []).map((t) => [t.theme_id, t.theme_label])
  );
  const sandboxAspects = normalizeSandboxAspects(sandboxRes, themeLabels);

  const runSandbox = async () => {
    setRunning(true);
    try {
      const res = await apiRequest("/api/ai/analyze", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: sandboxText, provider_id: sandboxProvider }),
      });
      // Keep the exact text that was analysed: highlight offsets refer to it.
      setSandboxRes({ ...res, _text: sandboxText });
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

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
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
                // SEC 04: themes with fewer than 5 customers come back suppressed (counts and
                // sentiment breakdown are null) — show that instead of reading the missing numbers.
                const suppressed = Boolean(t.suppressed) || !t.sentiment_breakdown;
                const sb = t.sentiment_breakdown || {};
                const pos = sb.positive || 0;
                const neu = sb.neutral || 0;
                const mix = sb.mixed || 0;
                const neg = sb.negative || 0;
                const sum = Math.max(1, pos + neu + mix + neg);

                return (
                  <tr key={t.theme_id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/30">
                    <td className="px-4 py-3.5 font-semibold text-slate-900 dark:text-zinc-100">
                      {t.theme_label}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-slate-700 dark:text-zinc-300">
                      {suppressed ? "—" : `${formatNumberVi(t.item_count)} (${t.item_share_pct}%)`}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-slate-700 dark:text-zinc-300">
                      {suppressed ? "—" : formatNumberVi(t.case_count)}
                    </td>
                    {suppressed ? (
                      <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-zinc-400" title="SEC 04: ẩn số liệu nhóm dưới 5 khách hàng">
                        Đã ẩn số liệu (dưới 5 khách hàng)
                      </td>
                    ) : (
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
                    )}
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
              Thử phân tích một câu phản hồi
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
            {[
              { title: "Câu mẫu theo RFP:", items: SANDBOX_EXAMPLES },
              { title: "Câu ngành Song Nhật:", items: SANDBOX_INDUSTRY_EXAMPLES },
            ].map((group) => (
            <div key={group.title} className="flex flex-wrap items-center gap-2">
              <span className="w-36 shrink-0 text-xs text-slate-500 dark:text-zinc-400">{group.title}</span>
              {group.items.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setSandboxText(ex)}
                  className="cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-emerald-500"
                >
                  {ex}
                </button>
              ))}
            </div>
            ))}
            <textarea
              rows={2}
              aria-label="Câu phản hồi cần phân tích"
              value={sandboxText}
              onChange={(e) => setSandboxText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-800 outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-[#13161D] dark:text-zinc-100"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Bộ phân tích"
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
                className="rounded-lg border-emerald-600 bg-emerald-700 font-sans text-xs font-semibold normal-case text-white shadow-none dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
              >
                {running ? "Đang phân tích..." : "Phân tích thử"}
              </Button>
            </div>

            {sandboxRes && (
              <AnalysisReplay
                text={sandboxRes._text || ""}
                result={sandboxRes}
                aspects={sandboxAspects}
                reviewReason={
                  sandboxRes.uncertainty_reason
                    ? REVIEW_REASON_VI[sandboxRes.uncertainty_reason] || sandboxRes.uncertainty_reason
                    : ""
                }
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
