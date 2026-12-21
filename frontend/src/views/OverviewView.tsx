import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/vietnamese-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/jetbrains-mono/vietnamese-600.css";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Clock,
  Layers,
  MessageSquareText,
  ShieldCheck,
  Tags,
  TrendingUp,
  Users,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AnimatedNumber, WS_EASE, WorkspacePageShell } from "@/components/motion/WorkspaceMotion";
import { Button } from "@/components/ui/button";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import {
  OverviewChannelBarChart,
  OverviewSentimentDonut,
  OverviewStackedSentimentChart,
  OverviewTrendChart,
} from "@/components/OverviewECharts";
import { formatPeriodVi } from "@/lib/labels";
import { formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData } from "@/types/voc";

interface OverviewViewProps {
  overview: OverviewData;
  dark: boolean;
  onSelectTheme: (themeId: string) => void;
  onGoExplorer: () => void;
  onGoReview?: () => void;
  onGoPriority?: () => void;
  onGoReports?: () => void;
}

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

export function OverviewView({
  overview,
  dark,
  onSelectTheme,
  onGoExplorer,
  onGoReview,
  onGoPriority,
  onGoReports,
}: OverviewViewProps) {
  const actionReview = overview.action_review;
  const reducedMotion = Boolean(useReducedMotion());
  const nps = overview.survey_nps;
  const totalNps = Math.max(1, nps.valid_responses || 0);
  const sentimentMap = overview.sentiment_overview || {};
  const totalSentimentLabels =
    (sentimentMap.positive || 0) +
    (sentimentMap.neutral || 0) +
    (sentimentMap.mixed || 0) +
    (sentimentMap.negative || 0);
  const positiveSharePct =
    totalSentimentLabels > 0
      ? Number((((sentimentMap.positive || 0) / totalSentimentLabels) * 100).toFixed(1))
      : 0;
  const aspectMap = overview.aspect_sentiment_overview;
  const totalAspectLabels = Number(overview.units.total_aspect_labels ?? 0);
  const hasAspectLabels = totalAspectLabels > 0 && Boolean(aspectMap);
  const aspectPositivePct =
    hasAspectLabels && totalAspectLabels > 0
      ? Number((((aspectMap?.positive || 0) / totalAspectLabels) * 100).toFixed(1))
      : 0;

  const reviewCoveragePct = Math.min(
    100,
    Math.max(0, Number(overview.units.reviewed_coverage_pct || 0))
  );

  const npsColorClass =
    !nps.available || nps.nps_score === null || nps.nps_score === undefined
      ? "text-slate-900 dark:text-zinc-50"
      : nps.nps_score >= 30
        ? "text-emerald-700 dark:text-emerald-400"
        : nps.nps_score >= 0
          ? "text-amber-700 dark:text-amber-300"
          : "text-rose-700 dark:text-rose-400";

  const statCards = [
    {
      id: "feedback",
      title: VI_WORKSPACE.overview.unitFeedbackTitle,
      rawValue: overview.units.item_count,
      sub: `${overview.units.reviewed_coverage_pct}% đã kiểm duyệt`,
      progressPct: reviewCoveragePct,
      icon: <MessageSquareText className="h-4 w-4" />,
    },
    {
      id: "cases",
      title: VI_WORKSPACE.overview.unitCasesTitle,
      rawValue: overview.units.known_case_count,
      sub: VI_WORKSPACE.overview.unitCasesDesc,
      icon: <Layers className="h-4 w-4" />,
    },
    {
      id: "customers",
      title: VI_WORKSPACE.overview.unitCustomersTitle,
      rawValue: overview.units.known_customer_count,
      sub: VI_WORKSPACE.overview.unitCustomersDesc,
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: "labels",
      title: hasAspectLabels ? "Nhãn cảm xúc theo khía cạnh" : "Cảm xúc tổng thể theo phản hồi",
      rawValue: hasAspectLabels ? totalAspectLabels : totalSentimentLabels,
      sub: hasAspectLabels
        ? `Tích cực ${aspectPositivePct}% trên tổng nhãn`
        : `Tích cực ${positiveSharePct}% trên tổng phản hồi`,
      icon: <Tags className="h-4 w-4" />,
    },
  ];

  const allThemes = overview.theme_metrics || [];
  const visibleThemes = allThemes.filter((t) => !t.suppressed && t.item_count != null).slice(0, 6);
  const hiddenThemes = allThemes.filter((t) => Boolean(t.suppressed) || t.item_count == null);
  // The branch chart only helps when at least one record names a real branch.
  const hasRegional = (overview.regional_sentiment || []).some(
    (r) => r.site && r.site !== "Chưa rõ" && r.site.toLowerCase() !== "unknown"
  );

  return (
    <WorkspacePageShell className="space-y-6">
      {/* 1. Statistical KPIs (4 Clean Cards) */}
      <section aria-label="Chỉ số thống kê tổng quan">
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300">
          <ShieldCheck className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
          <span>
            Đã che thông tin cá nhân · Mẫu: {formatNumberVi(overview.units.item_count)} phản hồi
          </span>
          {(overview.units.spam_items ?? 0) > 0 && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              Đã loại {formatNumberVi(overview.units.spam_items ?? 0)} tin rác
            </span>
          )}
          <InfoTooltip
            label="Chi tiết nguồn dữ liệu và độ phủ"
            content={
              <>
                Số liệu tính trực tiếp từ cơ sở dữ liệu. Mẫu số: {formatNumberVi(overview.units.item_count)} phản hồi /{" "}
                {formatNumberVi(overview.units.known_case_count)} vụ việc /{" "}
                {formatNumberVi(overview.units.known_customer_count)} khách hàng. Độ phủ kiểm duyệt:{" "}
                {overview.units.reviewed_coverage_pct}% · Tích cực: {positiveSharePct}%.
              </>
            }
          />
        </div>
        {(overview as any)?.missing_sources?.length > 0 && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
            Nguồn dữ liệu đang thiếu: {((overview as any).missing_sources as string[]).join(", ")} — Chưa phủ đủ toàn bộ nguồn.
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {statCards.map((kpi, idx) => (
            <motion.div
              key={kpi.id}
              initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
              animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.03, ease: WS_EASE }}
              className={`${cardShell} flex flex-col justify-between p-5`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-slate-600 dark:text-zinc-400">
                  {kpi.title}
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {kpi.icon}
                </span>
              </div>
              <div className="mt-3 font-display text-[32px] font-semibold leading-none tracking-tight tabular-nums text-slate-900 dark:text-zinc-50">
                <AnimatedNumber value={kpi.rawValue} format={formatNumberVi} />
              </div>
              <div className="mt-2.5 text-xs text-slate-600 dark:text-zinc-400">{kpi.sub}</div>
              {kpi.progressPct !== undefined && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-emerald-700 transition-all duration-300 dark:bg-emerald-400"
                    style={{ width: `${kpi.progressPct}%` }}
                  />
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </section>

      {/* 2. Actionable Work Queue (Separated from Statistical KPIs) */}
      <section aria-label="Công việc cần xử lý trực tiếp">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-400">
          Công việc cần xử lý
        </div>
        <div className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${actionReview ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
          {/* Review Queue Action Card */}
          <div className={`${cardShell} flex flex-col justify-between gap-4 p-5`}>
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                  <Clock className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Cần kiểm duyệt
                </h2>
              </div>
              <div className="mt-3 font-display text-3xl font-semibold tabular-nums text-slate-900 dark:text-zinc-50">
                <AnimatedNumber value={overview.units.needs_review_items} />
              </div>
              <div className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400">
                Chưa kiểm duyệt: {formatNumberVi(overview.units.unreviewed_items ?? overview.units.needs_review_items)} · Đã duyệt: {formatNumberVi(overview.units.reviewed_items)}
              </div>
            </div>
            <Button
              onClick={onGoReview || onGoExplorer}
              className="w-fit rounded-lg font-sans text-xs font-semibold normal-case tracking-normal shadow-none"
            >
              Mở hàng đợi kiểm duyệt
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Priority Alert Action Card */}
          <div className={`${cardShell} flex flex-col justify-between gap-4 p-5`}>
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {VI_WORKSPACE.overview.unitPriorityTitle}
                </h2>
              </div>
              <div className="mt-3 font-display text-3xl font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                <AnimatedNumber value={overview.units.priority_flagged_items} />
              </div>
              <div className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400">
                Phản ánh có từ khóa cảnh báo rủi ro/an toàn
              </div>
            </div>
            <Button
              onClick={onGoPriority || onGoExplorer}
              className="w-fit rounded-lg font-sans text-xs font-semibold normal-case tracking-normal shadow-none"
            >
              Xem phản ánh ưu tiên
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Action Review Reminder Card (INS 06) */}
          {actionReview && (
            <div
              className={`${cardShell} flex flex-col justify-between gap-4 p-5 md:col-span-2 lg:col-span-1 ${
                actionReview.overdue_review > 0 ? "border-rose-300/80 dark:border-rose-900/70" : ""
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                    <CalendarClock className="h-4 w-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">Hành động cần review lại</h2>
                </div>
                <div
                  className={`mt-3 font-display text-3xl font-semibold tabular-nums ${
                    actionReview.overdue_review > 0
                      ? "text-rose-700 dark:text-rose-400"
                      : "text-slate-900 dark:text-zinc-50"
                  }`}
                >
                  <AnimatedNumber value={actionReview.overdue_review} />
                </div>
                <div className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400">
                  Quá hạn review · {formatNumberVi(actionReview.due_soon_review)} đến hạn trong {actionReview.due_soon_days} ngày
                </div>
              </div>
              <Button
                onClick={onGoReports || onGoExplorer}
                className="w-fit rounded-lg font-sans text-xs font-semibold normal-case tracking-normal shadow-none"
              >
                Mở sổ hành động
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* 3. Trend & Sentiment Donut */}
      <section aria-label="Biểu đồ xu hướng và phân bổ" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={`${cardShell} flex flex-col justify-between p-5 lg:col-span-8`}>
          <div className="mb-3 flex items-center gap-1.5">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
              Xu hướng phản hồi theo kỳ (tháng)
            </h2>
            <InfoTooltip
              label="Giải thích cách tính xu hướng theo kỳ"
              content={`Thống kê theo tháng phát sinh hợp lệ (chỉ mô tả biến động, không tự suy diễn nguyên nhân). Có ${formatNumberVi(overview.units.unknown_event_time_items)} phản hồi không có ngày phát sinh chưa được tính vào biểu đồ theo tháng.`}
            />
          </div>
          {(overview.trend_series || []).length < 2 ? (
            (() => {
              const single = (overview.trend_series || [])[0];
              const pos = sentimentMap.positive || 0;
              const neu = sentimentMap.neutral || 0;
              const mix = sentimentMap.mixed || 0;
              const neg = sentimentMap.negative || 0;
              const totalSeg = Math.max(1, pos + neu + mix + neg);
              const posPct = Math.round((pos / totalSeg) * 100);
              const neuPct = Math.round((neu / totalSeg) * 100);
              const mixPct = Math.round((mix / totalSeg) * 100);
              const negPct = Math.max(0, 100 - posPct - neuPct - mixPct);
              return (
                <div className="flex flex-1 flex-col justify-between space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      Kỳ hiện tại: {single ? formatPeriodVi(single.date) : "Chưa có dữ liệu kỳ"}
                    </span>
                    {single && (
                      <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-zinc-200">
                        {formatNumberVi(single.items)} phản hồi
                      </span>
                    )}
                  </div>
                  {single && (
                    <div className="space-y-2.5">
                      <motion.div
                        initial={reducedMotion ? undefined : { scaleX: 0 }}
                        animate={reducedMotion ? undefined : { scaleX: 1 }}
                        transition={{ duration: 0.4, ease: WS_EASE }}
                        className="flex h-3 w-full origin-left overflow-hidden rounded-full bg-slate-200/80 dark:bg-zinc-800"
                      >
                        {posPct > 0 && <div className="bg-emerald-500" style={{ width: `${posPct}%` }} title={`Tích cực: ${posPct}%`} />}
                        {neuPct > 0 && <div className="bg-slate-400" style={{ width: `${neuPct}%` }} title={`Trung lập: ${neuPct}%`} />}
                        {mixPct > 0 && <div className="bg-amber-500" style={{ width: `${mixPct}%` }} title={`Hỗn hợp: ${mixPct}%`} />}
                        {negPct > 0 && <div className="bg-rose-500" style={{ width: `${negPct}%` }} title={`Tiêu cực: ${negPct}%`} />}
                      </motion.div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          Tích cực: {formatNumberVi(pos)} ({posPct}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                          <span className="h-2 w-2 rounded-full bg-slate-400" />
                          Trung lập: {formatNumberVi(neu)} ({neuPct}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                          Hỗn hợp: {formatNumberVi(mix)} ({mixPct}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
                          <span className="h-2 w-2 rounded-full bg-rose-500" />
                          Tiêu cực: {formatNumberVi(neg)} ({negPct}%)
                        </span>
                      </div>
                    </div>
                  )}
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Cần ít nhất 2 kỳ để so sánh
                  </p>
                </div>
              );
            })()
          ) : (
            <OverviewTrendChart series={overview.trend_series || []} dark={dark} />
          )}
        </div>

        <div className={`${cardShell} p-5 lg:col-span-4`}>
          <div className="mb-2 flex items-center gap-1.5">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
              Phân bổ nhãn cảm xúc
            </h2>
            <InfoTooltip
              label="Giải thích phân bổ nhãn cảm xúc"
              align="right"
              content="Tính trên từng khía cạnh được gán nhãn trong tập phản hồi hợp lệ."
            />
          </div>
          <OverviewSentimentDonut data={sentimentMap} dark={dark} />
        </div>
      </section>

      {/* 4. Channel Distribution & Survey NPS (Balanced 2-col row) */}
      <section aria-label="Kênh tiếp nhận và chỉ số NPS" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={`${cardShell} p-5 lg:col-span-6`}>
          <div className="mb-2 flex items-center gap-1.5">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
              Phân bổ theo kênh tiếp nhận
            </h2>
            <InfoTooltip
              label="Giải thích kênh tiếp nhận"
              content="Số lượng phản hồi hợp lệ ghi nhận từ từng kênh."
            />
          </div>
          <OverviewChannelBarChart counts={overview.channel_counts || {}} dark={dark} />
        </div>

        <div className={`${cardShell} flex flex-col justify-between p-5 lg:col-span-6`}>
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                  Chỉ số{" "}
                  <abbr
                    title="NPS – mức độ sẵn lòng giới thiệu"
                    className="cursor-help underline decoration-dotted underline-offset-2"
                  >
                    NPS
                  </abbr>{" "}
                  khảo sát gốc
                </h2>
                <InfoTooltip
                  label="Giải thích cách tính NPS"
                  align="right"
                  content="Tính độc lập từ trường điểm khảo sát, không quy đổi từ cảm xúc văn bản."
                />
              </div>
              <TrendingUp className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
            </div>

            {nps.available ? (
              <div className="mt-4 flex items-baseline gap-3">
                <span className={`font-display text-4xl font-semibold tabular-nums ${npsColorClass}`}>
                  {nps.nps_score !== null && nps.nps_score !== undefined ? (
                    <AnimatedNumber
                      value={Math.round(Number(nps.nps_score) * 10)}
                      format={(n) => (n / 10).toFixed(1).replace(/\.0$/, "")}
                      durationMs={900}
                    />
                  ) : (
                    "—"
                  )}
                </span>
                <span className="text-xs text-slate-600 dark:text-zinc-400">
                  trên {formatNumberVi(nps.valid_responses || 0)} lượt đánh giá hợp lệ
                </span>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                Chưa có dữ liệu khảo sát NPS trong tập dữ liệu hiện tại.
              </div>
            )}
          </div>

          {nps.available && (
            <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs dark:border-zinc-800">
              {[
                { label: "Ủng hộ (9–10)", val: nps.promoters || 0, color: "bg-emerald-500" },
                { label: "Trung lập (7–8)", val: nps.passives || 0, color: "bg-slate-400" },
                { label: "Không hài lòng (0–6)", val: nps.detractors || 0, color: "bg-rose-500" },
              ].map((row) => {
                const pct = Math.round((row.val / totalNps) * 100);
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                      <span>{row.label}</span>
                      <span className="font-medium tabular-nums">
                        {formatNumberVi(row.val)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                      <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 5. Top Themes & Optional Regional Sentiment */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={`${cardShell} p-5 ${hasRegional ? "lg:col-span-7" : "lg:col-span-12"}`}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                Chủ đề nổi bật
              </h2>
              <InfoTooltip
                label="Hướng dẫn lọc chủ đề"
                content="Nhấp vào một chủ đề để lọc nhanh trong trang Phản hồi khách hàng."
              />
            </div>
            <Button
              onClick={onGoExplorer}
              className="rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none"
            >
              Xem tất cả
            </Button>
          </div>

          <div className="space-y-2.5">
            {visibleThemes.map((t) => {
              const negCount = t.sentiment_breakdown?.negative || 0;
              const negPct =
                (t.item_count ?? 0) > 0 ? Math.round((negCount / Math.max(1, t.item_count ?? 0)) * 100) : 0;
              return (
                <button
                  key={t.theme_id}
                  type="button"
                  onClick={() => onSelectTheme(t.theme_id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-100 bg-slate-50/50 px-4 py-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40 dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900 dark:text-zinc-100">
                      {t.theme_label}
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-600 dark:text-zinc-400">
                      <span>{formatNumberVi(t.item_count)} mục</span>
                      <span>·</span>
                      <span>{formatNumberVi(t.case_count)} vụ việc</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-zinc-800">
                      <motion.div
                        className="h-full rounded-full bg-rose-500"
                        initial={reducedMotion ? false : { width: 0 }}
                        animate={{ width: `${negPct}%` }}
                        transition={{ duration: 0.8, ease: WS_EASE, delay: 0.15 }}
                      />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                      {negPct}% tiêu cực
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400">
                      {t.item_share_pct}% tỷ trọng
                    </div>
                  </div>
                </button>
              );
            })}

            {hiddenThemes.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-2 text-xs text-slate-600 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
                <span>{hiddenThemes.length} chủ đề ẩn số liệu do dưới 5 khách hàng</span>
                <InfoTooltip
                  label="Danh sách chủ đề bị ẩn số liệu"
                  content={hiddenThemes.map((t) => t.theme_label).join(", ")}
                />
              </div>
            )}
          </div>
        </div>

        {hasRegional && (
          <div className={`${cardShell} p-5 lg:col-span-5`}>
            <div className="mb-3">
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                Cảm xúc theo chi nhánh
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                So sánh mức độ tích cực và tiêu cực giữa các khu vực vận hành
              </p>
            </div>
            <OverviewStackedSentimentChart items={overview.regional_sentiment || []} dark={dark} />
          </div>
        )}
      </section>
    </WorkspacePageShell>
  );
}
