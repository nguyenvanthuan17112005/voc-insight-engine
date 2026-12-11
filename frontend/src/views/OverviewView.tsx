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
      unit: "phản hồi hợp lệ",
      sub: `${overview.units.reviewed_coverage_pct}% đã kiểm duyệt`,
      progressPct: reviewCoveragePct,
      icon: <MessageSquareText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
      iconBg: "bg-emerald-500/10",
    },
    {
      id: "cases",
      title: VI_WORKSPACE.overview.unitCasesTitle,
      rawValue: overview.units.known_case_count,
      unit: "vụ việc",
      sub: VI_WORKSPACE.overview.unitCasesDesc,
      icon: <Layers className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
      iconBg: "bg-sky-500/10",
    },
    {
      id: "customers",
      title: VI_WORKSPACE.overview.unitCustomersTitle,
      rawValue: overview.units.known_customer_count,
      unit: "khách hàng",
      sub: VI_WORKSPACE.overview.unitCustomersDesc,
      icon: <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
      iconBg: "bg-indigo-500/10",
    },
    {
      id: "labels",
      title: "Nhãn cảm xúc theo khía cạnh",
      rawValue: totalSentimentLabels,
      unit: "phản hồi đã nhận diện cảm xúc",
      sub: `Tích cực ${positiveSharePct}% trên tổng nhãn`,
      icon: <Tags className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
      iconBg: "bg-emerald-500/10",
    },
  ];

  const topThemes = (overview.theme_metrics || []).slice(0, 6);
  // The branch chart only helps when at least one record names a real branch.
  const hasRegional = (overview.regional_sentiment || []).some(
    (r) => r.site && r.site !== "Chưa rõ" && r.site.toLowerCase() !== "unknown"
  );

  return (
    <WorkspacePageShell className="space-y-6">
      {/* 1. Statistical KPIs (4 Clean Cards) */}
      <section aria-label="Chỉ số thống kê tổng quan">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-zinc-300">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              Số liệu tính trực tiếp từ cơ sở dữ liệu · Đã che thông tin cá nhân · Mẫu số: {formatNumberVi(overview.units.item_count)} phản hồi / {formatNumberVi(overview.units.known_case_count)} vụ việc / {formatNumberVi(overview.units.known_customer_count)} khách hàng
            </span>
          </div>
          <span className="text-xs text-slate-600 dark:text-zinc-300">
            Độ phủ kiểm duyệt: <strong className="font-semibold text-slate-800 dark:text-zinc-100">{overview.units.reviewed_coverage_pct}%</strong> · Tích cực:{" "}
            <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
              {positiveSharePct}%
            </strong>
          </span>
        </div>
        {(overview as any)?.missing_sources?.length > 0 && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
            Nguồn dữ liệu đang thiếu: {((overview as any).missing_sources as string[]).join(", ")} — Chưa phủ đủ toàn bộ nguồn.
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {statCards.map((kpi, idx) => (
            <motion.div
              key={kpi.id}
              initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
              animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.03, ease: WS_EASE }}
              className={`${cardShell} p-5`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-slate-600 dark:text-zinc-400">
                  {kpi.title}
                </span>
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${kpi.iconBg}`}>
                  {kpi.icon}
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-[32px] font-semibold leading-none tracking-tight tabular-nums text-slate-900 dark:text-zinc-50">
                  <AnimatedNumber value={kpi.rawValue} format={formatNumberVi} />
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400">{kpi.unit}</span>
              </div>
              <div className="mt-2.5 text-xs text-slate-500 dark:text-zinc-400">{kpi.sub}</div>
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
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          Công việc cần xử lý
        </div>
        <div className={`grid grid-cols-1 gap-4 ${actionReview ? "lg:grid-cols-2 2xl:grid-cols-3" : "lg:grid-cols-2"}`}>
          {/* Review Queue Action Card */}
          <div className={`${cardShell} flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Clock className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {VI_WORKSPACE.overview.unitReviewTitle}
                </h2>
              </div>
              <div className="mt-2.5 flex min-h-[40px] items-baseline gap-2">
                <span className="min-w-[44px] font-display text-3xl font-semibold tabular-nums text-slate-900 dark:text-zinc-50">
                  <AnimatedNumber value={overview.units.needs_review_items} />
                </span>
                <span className="text-sm leading-5 text-slate-600 dark:text-zinc-300">
                  mục chờ kiểm duyệt · đã hoàn tất {formatNumberVi(overview.units.reviewed_items)}
                </span>
              </div>
            </div>
            <Button
              onClick={onGoReview || onGoExplorer}
              className="shrink-0 rounded-lg font-sans text-xs font-semibold normal-case tracking-normal shadow-none"
            >
              Mở hàng đợi kiểm duyệt
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Priority Alert Action Card */}
          <div className={`${cardShell} flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {VI_WORKSPACE.overview.unitPriorityTitle}
                </h2>
              </div>
              <div className="mt-2.5 flex min-h-[40px] items-baseline gap-2">
                <span className="min-w-[44px] font-display text-3xl font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                  <AnimatedNumber value={overview.units.priority_flagged_items} />
                </span>
                <span className="text-xs leading-5 text-slate-500 dark:text-zinc-400">
                  phản ánh có từ khóa cảnh báo rủi ro/an toàn
                </span>
              </div>
            </div>
            <Button
              onClick={onGoPriority || onGoExplorer}
              className="shrink-0 rounded-lg font-sans text-xs font-semibold normal-case tracking-normal shadow-none"
            >
              Xem phản ánh ưu tiên
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Action Review Reminder Card (INS 06) */}
          {actionReview && (
            <div
              className={`${cardShell} flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center ${
                actionReview.overdue_review > 0 ? "border-rose-300/80 dark:border-rose-900/70" : ""
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    <CalendarClock className="h-4 w-4" />
                  </span>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">Hành động cần review lại</h2>
                </div>
                <div className="mt-2.5 flex min-h-[40px] items-baseline gap-2">
                  <span
                    className={`min-w-[44px] font-display text-3xl font-semibold tabular-nums ${
                      actionReview.overdue_review > 0
                        ? "text-rose-700 dark:text-rose-400"
                        : "text-slate-900 dark:text-zinc-50"
                    }`}
                  >
                    <AnimatedNumber value={actionReview.overdue_review} />
                  </span>
                  <span className="text-xs leading-5 text-slate-500 dark:text-zinc-400">
                    quá hạn review · {formatNumberVi(actionReview.due_soon_review)} đến hạn trong {actionReview.due_soon_days} ngày
                  </span>
                </div>
              </div>
              <Button
                onClick={onGoReports || onGoExplorer}
                className="shrink-0 rounded-lg font-sans text-xs font-semibold normal-case tracking-normal shadow-none"
              >
                Mở sổ hành động
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* 3. Interactive ECharts Grid */}
      <section aria-label="Biểu đồ xu hướng và phân bổ" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${cardShell} flex flex-col justify-between p-5 lg:col-span-8`}>
          <div className="mb-3">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
              Xu hướng phản hồi theo kỳ (tháng)
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-300">
              Thống kê theo tháng phát sinh hợp lệ (chỉ mô tả biến động, không tự suy diễn nguyên nhân).
            </p>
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
              const top3 = topThemes
                .slice(0, 3)
                .map((t) => `${t.theme_label} (${formatNumberVi(t.item_count)})`)
                .join(" · ");
              return (
                <div className="flex flex-1 flex-col justify-between space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      Kỳ hiện tại: {single ? formatPeriodVi(single.date) : "Chưa có dữ liệu kỳ"}
                    </span>
                    {single && (
                      <span className="font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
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
                  {top3 && (
                    <div className="rounded-lg bg-white/80 px-3 py-2 text-xs text-slate-700 dark:bg-zinc-950/50 dark:text-zinc-200">
                      <span className="font-semibold">Chủ đề nổi bật kỳ này: </span>
                      <span>{top3}</span>
                    </div>
                  )}
                  <p className="text-xs text-slate-600 dark:text-zinc-300">
                    {formatNumberVi(overview.units.unknown_event_time_items)} phản hồi không có ngày phát sinh, chưa được tính vào biểu đồ theo tháng · Cần ít nhất 2 kỳ để so sánh xu hướng.
                  </p>
                </div>
              );
            })()
          ) : (
            <>
              <OverviewTrendChart series={overview.trend_series || []} dark={dark} />
              <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">
                {formatNumberVi(overview.units.unknown_event_time_items)} phản hồi không có ngày phát sinh, chưa được tính vào biểu đồ theo tháng.
              </p>
            </>
          )}
        </div>

        <div className={`${cardShell} p-5 lg:col-span-4`}>
          <div className="mb-3">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
              Phân bổ nhãn cảm xúc
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Tính trên từng khía cạnh được gán nhãn
            </p>
          </div>
          <OverviewSentimentDonut data={sentimentMap} dark={dark} />
        </div>

        {hasRegional && (
          <div className={`${cardShell} p-5 lg:col-span-6`}>
            <div className="mb-3">
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                Cảm xúc theo chi nhánh
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                So sánh mức độ tích cực và tiêu cực giữa các khu vực vận hành
              </p>
            </div>
            <OverviewStackedSentimentChart items={overview.regional_sentiment || []} dark={dark} />
          </div>
        )}

        <div className={`${cardShell} p-5 ${hasRegional ? "lg:col-span-6" : "lg:col-span-12"}`}>
          <div className="mb-3">
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
              Phân bổ theo kênh tiếp nhận
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Số lượng phản hồi hợp lệ ghi nhận từ từng kênh
            </p>
          </div>
          <OverviewChannelBarChart counts={overview.channel_counts || {}} dark={dark} />
        </div>
      </section>

      {/* 4. Top Themes Drill-down & Survey NPS */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${cardShell} p-5 lg:col-span-7`}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                Chủ đề nổi bật
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Nhấp vào một chủ đề để lọc nhanh trong trang Phản hồi khách hàng
              </p>
            </div>
            <Button
              onClick={onGoExplorer}
              className="rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none"
            >
              Xem tất cả
            </Button>
          </div>

          <div className="space-y-2.5">
            {topThemes.map((t) => {
              const negCount = t.sentiment_breakdown?.negative || 0;
              const negPct =
                (t.item_count ?? 0) > 0 ? Math.round((negCount / Math.max(1, t.item_count ?? 0)) * 100) : 0;
              const hidden = Boolean(t.suppressed) || t.item_count == null;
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
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-500 dark:text-zinc-400">
                      {hidden ? (
                        <span>Đã ẩn số liệu (dưới 5 khách hàng)</span>
                      ) : (
                        <>
                          <span>{formatNumberVi(t.item_count)} mục</span>
                          <span>·</span>
                          <span>{formatNumberVi(t.case_count)} vụ việc</span>
                        </>
                      )}
                    </div>
                    {!hidden && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-zinc-800">
                        <motion.div
                          className="h-full rounded-full bg-rose-500"
                          initial={reducedMotion ? false : { width: 0 }}
                          animate={{ width: `${negPct}%` }}
                          transition={{ duration: 0.8, ease: WS_EASE, delay: 0.15 }}
                        />
                      </div>
                    )}
                  </div>
                  {!hidden && (
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {negPct}% tiêu cực
                      </div>
                      <div className="text-xs text-slate-400 dark:text-zinc-500">
                        {t.item_share_pct}% tỷ trọng
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className={`${cardShell} flex flex-col justify-between self-start p-5 lg:col-span-5`}>
          <div>
            <div className="flex items-center justify-between">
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
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Tính độc lập từ trường điểm khảo sát, không quy đổi từ cảm xúc văn bản
            </p>

            {nps.available ? (
              <div className="mt-6 flex items-baseline gap-3">
                <span className={`font-display text-4xl font-semibold tabular-nums ${npsColorClass}`}>
                  {nps.nps_score !== null && nps.nps_score !== undefined ? (
                    // Count up in tenths so a score like 33.3 keeps its decimal.
                    <AnimatedNumber
                      value={Math.round(Number(nps.nps_score) * 10)}
                      format={(n) => (n / 10).toFixed(1).replace(/\.0$/, "")}
                      durationMs={900}
                    />
                  ) : (
                    "—"
                  )}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400">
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
            <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-4 text-xs dark:border-zinc-800">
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
    </WorkspacePageShell>
  );
}
