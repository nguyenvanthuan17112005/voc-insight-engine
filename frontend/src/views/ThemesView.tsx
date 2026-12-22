import { useState } from "react";
import { SENTIMENT_PARTS, SentimentBar, sentimentTotal, type SentimentCounts } from "@/components/SentimentBar";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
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

/** Sentiment split of one theme: the shared bar, with the share of complaints in words. */
function SentimentSplit({ breakdown }: { breakdown: SentimentCounts }) {
  const total = Math.max(1, sentimentTotal(breakdown));
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1" title={SENTIMENT_PARTS.map((x) => `${x.label}: ${breakdown[x.key] || 0}`).join(" · ")}>
        <SentimentBar counts={breakdown} />
      </div>
      <span className="w-20 shrink-0 text-right text-[13px] tabular-nums">
        {Math.round(((breakdown.negative || 0) / total) * 100)}% chê
      </span>
    </div>
  );
}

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
      <div className="ui-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="ui-title">Khách nói gì về từng chủ đề</h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-soft">
            {SENTIMENT_PARTS.map((x) => (
              <span key={x.key} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: x.color }} /> {x.label}
              </span>
            ))}
          </div>
        </div>

        {/* Phones: one card per theme, because the table hides its last two columns off-screen. */}
        <ul className="divide-y divide-line border-t border-line sm:hidden">
          {overview.theme_metrics.map((t) => {
            const suppressed = Boolean(t.suppressed) || !t.sentiment_breakdown;
            return (
              <li key={t.theme_id} className="space-y-2.5 py-4">
                <h3 className="text-sm font-semibold text-ink">{t.theme_label}</h3>
                {suppressed ? (
                  <p className="text-xs text-soft">Đã ẩn số liệu (dưới 5 khách hàng)</p>
                ) : (
                  <>
                    <p className="text-xs tabular-nums text-soft">
                      {formatNumberVi(t.item_count)} lượt ({t.item_share_pct}%) · {formatNumberVi(t.case_count)} vụ việc
                    </p>
                    <SentimentSplit breakdown={t.sentiment_breakdown || {}} />
                  </>
                )}
                <Button
                  size="sm"
                  onClick={() => onDrillTheme(t.theme_id)}
                  className="w-full"
                >
                  Xem phản hồi
                </Button>
              </li>
            );
          })}
        </ul>

        <div className="hidden overflow-x-auto sm:block" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
          <table className="ui-table">
            <thead>
              <tr>
                <th>{VI_WORKSPACE.themes.colTheme}</th>
                <th>Phản hồi</th>
                <th>Vụ việc</th>
                <th className="min-w-[240px]">Tỷ lệ cảm xúc</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {overview.theme_metrics.map((t) => {
                // SEC 04: themes with fewer than 5 customers come back suppressed (counts and
                // sentiment breakdown are null) — show that instead of reading the missing numbers.
                const suppressed = Boolean(t.suppressed) || !t.sentiment_breakdown;

                return (
                  <tr key={t.theme_id} className="hover:bg-inset">
                    <td className="font-semibold">
                      {t.theme_label}
                    </td>
                    <td className="tabular-nums text-soft">
                      {suppressed ? "—" : `${formatNumberVi(t.item_count)} (${t.item_share_pct}%)`}
                    </td>
                    <td className="tabular-nums text-soft">
                      {suppressed ? "—" : formatNumberVi(t.case_count)}
                    </td>
                    {suppressed ? (
                      <td className="text-xs text-soft" title="SEC 04: ẩn số liệu nhóm dưới 5 khách hàng">
                        Đã ẩn số liệu (dưới 5 khách hàng)
                      </td>
                    ) : (
                    <td>
                      <SentimentSplit breakdown={t.sentiment_breakdown || {}} />
                    </td>
                    )}
                    <td className="text-right">
                      <Button
                        size="sm"
                        onClick={() => onDrillTheme(t.theme_id)}
>
                        Xem phản hồi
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
      <div className="ui-card p-5">
        <button
          type="button"
          onClick={() => setSandboxOpen((v) => !v)}
          className="-my-2 flex w-full cursor-pointer items-center justify-between py-2 text-left"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand-ink" />
            <span className="text-sm font-semibold text-ink">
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
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            {[
              { title: "Câu mẫu theo RFP:", items: SANDBOX_EXAMPLES },
              { title: "Câu ngành Song Nhật:", items: SANDBOX_INDUSTRY_EXAMPLES },
            ].map((group) => (
            <div key={group.title} className="flex flex-wrap items-center gap-2">
              <span className="w-full shrink-0 sm:w-36 text-xs text-soft">{group.title}</span>
              {group.items.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setSandboxText(ex)}
                  className="min-h-10 cursor-pointer rounded-full border border-line bg-white px-3 py-1 text-left text-xs sm:min-h-0 text-soft transition hover:border-emerald-400 hover:text-emerald-700 dark:bg-zinc-900 dark:hover:border-emerald-500"
                >
                  {ex}
                </button>
              ))}
            </div>
            ))}
            <textarea
              rows={3}
              aria-label="Câu phản hồi cần phân tích"
              value={sandboxText}
              onChange={(e) => setSandboxText(e.target.value)}
              className="w-full rounded-xl border border-line bg-slate-50/70 p-3 text-base text-ink sm:text-sm outline-none focus:border-emerald-600 dark:bg-[#13161D]"
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Bộ phân tích"
                value={sandboxProvider}
                onChange={(e) => setSandboxProvider(e.target.value)}
                className="ui-field"
              >
                <option value="hybrid_vietnamese">Quy tắc + mô hình (đang dùng)</option>
                <option value="deterministic_rules">Chỉ quy tắc</option>
                {providers.some((p: any) => p.id === "external_llm" && p.status === "configured") && (
                  <option value="external_llm">Mô hình bên ngoài</option>
                )}
              </select>
              <Button
                variant="primary"
                disabled={running}
                onClick={runSandbox}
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
