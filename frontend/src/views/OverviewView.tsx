import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Layers,
  MessageSquareText,
  ShieldCheck,
  Tags,
  TrendingUp,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  OverviewChannelBarChart,
  OverviewSentimentDonut,
  OverviewStackedSentimentChart,
  OverviewTrendChart,
} from "@/components/OverviewECharts";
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
}: OverviewViewProps) {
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
      value: formatNumberVi(overview.units.item_count),
      unit: "phản hồi",
      sub: `${overview.units.reviewed_coverage_pct}% đã kiểm duyệt`,
      progressPct: reviewCoveragePct,
      icon: <MessageSquareText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
      iconBg: "bg-emerald-500/10",
    },
    {
      id: "cases",
      title: VI_WORKSPACE.overview.unitCasesTitle,
      value: formatNumberVi(overview.units.known_case_count),
      unit: "vụ việc",
      sub: VI_WORKSPACE.overview.unitCasesDesc,
      icon: <Layers className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
      iconBg: "bg-sky-500/10",
    },
    {
      id: "customers",
      title: VI_WORKSPACE.overview.unitCustomersTitle,
      value: formatNumberVi(overview.units.known_customer_count),
      unit: "khách hàng",
      sub: VI_WORKSPACE.overview.unitCustomersDesc,
      icon: <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
      iconBg: "bg-indigo-500/10",
    },
    {
      id: "labels",
      title: "Nhãn cảm xúc (ABSA)",
      value: formatNumberVi(totalSentimentLabels),
      unit: "nhãn",
      sub: `Tích cực ${positiveSharePct}% trên tổng nhãn`,
      icon: <Tags className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
      iconBg: "bg-emerald-500/10",
    },
  ];

  const topThemes = (overview.theme_metrics || []).slice(0, 6);

  return (
    <div className="space-y-6 animate-view-in">
      {/* 1. Statistical KPIs (4 Clean Cards) */}
      <section aria-label="Chỉ số thống kê tổng quan">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              Số liệu xác định từ Core B (SQLite) · Đã che PII · Mẫu số: {formatNumberVi(overview.units.item_count)} phản hồi / {formatNumberVi(overview.units.known_case_count)} vụ việc / {formatNumberVi(overview.units.known_customer_count)} khách hàng
            </span>
          </div>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Độ phủ kiểm duyệt: <strong className="font-semibold text-slate-700 dark:text-zinc-200">{overview.units.reviewed_coverage_pct}%</strong> · Tích cực:{" "}
            <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
              {positiveSharePct}%
            </strong>
          </span>
        </div>
        {(overview as any)?.missing_sources?.length > 0 && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
            Nguồn thiếu (unavailable): {((overview as any).missing_sources as string[]).join(", ")} — Không tuyên bố phủ đủ nguồn (DAT 02).
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((kpi) => (
            <div key={kpi.id} className={`${cardShell} p-5`}>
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
                  {kpi.value}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400">{kpi.unit}</span>
              </div>
              <div className="mt-2.5 text-xs text-slate-500 dark:text-zinc-400">{kpi.sub}</div>
              {kpi.progressPct !== undefined && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-400"
                    style={{ width: `${kpi.progressPct}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Actionable Work Queue (Separated from Statistical KPIs) */}
      <section aria-label="Công việc cần xử lý trực tiếp">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
          Công việc cần xử lý
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-3xl font-semibold tabular-nums text-slate-900 dark:text-zinc-50">
                  {formatNumberVi(overview.units.needs_review_items)}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  mục chờ duyệt · đã hoàn tất {formatNumberVi(overview.units.reviewed_items)}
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
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="font-display text-3xl font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                  {formatNumberVi(overview.units.priority_flagged_items)}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400">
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
        </div>
      </section>

      {/* 3. Interactive ECharts Grid */}
      <section aria-label="Biểu đồ xu hướng và phân bổ" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${cardShell} p-5 lg:col-span-8`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                Xu hướng phản hồi theo ngày
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Thống kê theo ngày phát sinh hợp lệ (loại trừ bản ghi chưa rõ thời gian)
              </p>
            </div>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Chưa rõ ngày: {formatNumberVi(overview.units.unknown_event_time_items)}
            </span>
          </div>
          <OverviewTrendChart series={overview.trend_series || []} dark={dark} />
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

        <div className={`${cardShell} p-5 lg:col-span-6`}>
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
                t.item_count > 0 ? Math.round((negCount / Math.max(1, t.item_count)) * 100) : 0;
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
                      <span>{formatNumberVi(t.item_count)} mục</span>
                      <span>·</span>
                      <span>{formatNumberVi(t.case_count)} vụ việc</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {negPct}% tiêu cực
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-zinc-500">
                      {t.item_share_pct}% tỷ trọng
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className={`${cardShell} flex flex-col justify-between p-5 lg:col-span-5`}>
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100">
                Chỉ số NPS khảo sát gốc
              </h2>
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Tính độc lập từ trường điểm khảo sát, không quy đổi từ cảm xúc văn bản
            </p>

            <div className="mt-6 flex items-baseline gap-3">
              <span className={`font-display text-4xl font-semibold tabular-nums ${npsColorClass}`}>
                {nps.available && nps.nps_score !== null && nps.nps_score !== undefined
                  ? nps.nps_score
                  : "—"}
              </span>
              <span className="text-xs text-slate-500 dark:text-zinc-400">
                trên {formatNumberVi(nps.valid_responses || 0)} lượt đánh giá hợp lệ
              </span>
            </div>
          </div>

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
        </div>
      </section>
    </div>
  );
}
