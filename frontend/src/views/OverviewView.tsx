import React from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Layers,
  MessageSquareText,
  ShieldCheck,
  Tags,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
}

const cardShell =
  "rounded-xl border border-slate-200/90 bg-white shadow-2xs transition-colors dark:border-zinc-800/90 dark:bg-[#0E1117]";

export function OverviewView({ overview, dark, onSelectTheme, onGoExplorer }: OverviewViewProps) {
  const nps = overview.survey_nps;
  const totalNps = Math.max(1, nps.valid_responses || 0);
  const sentimentMap = overview.sentiment_overview || {};
  const totalSentimentLabels =
    (sentimentMap.positive || 0) +
    (sentimentMap.neutral || 0) +
    (sentimentMap.mixed || 0) +
    (sentimentMap.negative || 0);

  const kpiCards = [
    {
      id: "feedback",
      title: VI_WORKSPACE.overview.unitFeedbackTitle,
      value: formatNumberVi(overview.units.item_count),
      unit: "phản hồi",
      sub: `${overview.units.reviewed_coverage_pct}% đã kiểm duyệt`,
      icon: <MessageSquareText className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
      iconBg: "bg-emerald-50 dark:bg-emerald-500/15",
      highlight: "text-emerald-700 dark:text-emerald-400",
    },
    {
      id: "cases",
      title: VI_WORKSPACE.overview.unitCasesTitle,
      value: formatNumberVi(overview.units.known_case_count),
      unit: "vụ việc",
      sub: VI_WORKSPACE.overview.unitCasesDesc,
      icon: <Layers className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
      iconBg: "bg-sky-50 dark:bg-sky-500/15",
      highlight: "text-slate-600 dark:text-zinc-400",
    },
    {
      id: "customers",
      title: VI_WORKSPACE.overview.unitCustomersTitle,
      value: formatNumberVi(overview.units.known_customer_count),
      unit: "khách hàng",
      sub: VI_WORKSPACE.overview.unitCustomersDesc,
      icon: <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
      iconBg: "bg-indigo-50 dark:bg-indigo-500/15",
      highlight: "text-slate-600 dark:text-zinc-400",
    },
    {
      id: "labels",
      title: VI_WORKSPACE.overview.unitSentimentLabelsTitle,
      value: formatNumberVi(totalSentimentLabels),
      unit: "nhãn",
      sub: VI_WORKSPACE.overview.unitSentimentLabelsDesc,
      icon: <Tags className="h-4 w-4 text-violet-600 dark:text-violet-400" />,
      iconBg: "bg-violet-50 dark:bg-violet-500/15",
      highlight: "text-slate-600 dark:text-zinc-400",
    },
    {
      id: "review",
      title: VI_WORKSPACE.overview.unitReviewTitle,
      value: formatNumberVi(overview.units.needs_review_items),
      unit: "chờ duyệt",
      sub: `Đã hoàn tất ${formatNumberVi(overview.units.reviewed_items)} bản ghi`,
      icon: <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
      iconBg: "bg-amber-50 dark:bg-amber-500/15",
      highlight: "text-amber-700 dark:text-amber-300",
    },
    {
      id: "priority",
      title: VI_WORKSPACE.overview.unitPriorityTitle,
      value: formatNumberVi(overview.units.priority_flagged_items),
      unit: "cảnh báo",
      sub: VI_WORKSPACE.overview.unitPriorityDesc,
      icon: <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
      iconBg: "bg-rose-50 dark:bg-rose-500/15",
      highlight: "text-rose-700 dark:text-rose-400",
      borderAccent: "border-rose-200/90 dark:border-rose-500/35",
    },
  ];

  const maxThemeCount = Math.max(1, ...(overview.theme_metrics || []).map((t) => t.item_count));

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      {/* Executive Context Banner */}
      <div className={`${cardShell} relative overflow-hidden p-4 sm:px-5`}>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {VI_WORKSPACE.overview.bannerEyebrow}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              {VI_WORKSPACE.overview.bannerSubtitle}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Dữ liệu đã che thông tin cá nhân</span>
          </div>
        </div>
      </div>

      {/* 6 KPI Cards — Clear Unit Separation */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((k) => (
          <div key={k.id} className={`${cardShell} ${k.borderAccent || ""} p-4`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">{k.title}</span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${k.iconBg}`}>
                {k.icon}
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
              <span className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                {k.value}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">{k.unit}</span>
            </div>
            <div className={`mt-1.5 text-[11.5px] font-medium ${k.highlight}`}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Row 1: Daily Trend (8 cols) + Sentiment Donut (4 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className={`${cardShell} lg:col-span-8`}>
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                {VI_WORKSPACE.overview.dailyTrendTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                {VI_WORKSPACE.overview.dailyTrendSubtitle}
              </p>
            </div>
          </div>
          <div className="p-4">
            <OverviewTrendChart series={overview.trend_series} dark={dark} />
          </div>
        </section>

        <section className={`${cardShell} lg:col-span-4`}>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              {VI_WORKSPACE.overview.sentimentMixTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              {VI_WORKSPACE.overview.sentimentMixSubtitle}
            </p>
          </div>
          <div className="p-4">
            <OverviewSentimentDonut data={overview.sentiment_overview} dark={dark} />
          </div>
        </section>
      </div>

      {/* Row 2: Channel Volume (6 cols) + Regional/Channel Sentiment Breakdown (6 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className={`${cardShell} lg:col-span-6`}>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              {VI_WORKSPACE.overview.channelVolumeTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              {VI_WORKSPACE.overview.channelVolumeSubtitle}
            </p>
          </div>
          <div className="p-4">
            <OverviewChannelBarChart counts={overview.channel_counts} dark={dark} />
          </div>
        </section>

        <section className={`${cardShell} lg:col-span-6`}>
          <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
              {overview.regional_sentiment?.[0]?.mode === "channel"
                ? VI_WORKSPACE.overview.channelBreakdownTitle
                : VI_WORKSPACE.overview.siteBreakdownTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              {VI_WORKSPACE.overview.siteBreakdownSubtitle}
            </p>
          </div>
          <div className="p-4">
            <OverviewStackedSentimentChart items={overview.regional_sentiment} dark={dark} />
          </div>
        </section>
      </div>

      {/* Row 3: Top Themes (7 cols) + Survey NPS & Review Coverage (5 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className={`${cardShell} lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                {VI_WORKSPACE.overview.topThemesTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                {VI_WORKSPACE.overview.topThemesSubtitle}
              </p>
            </div>
            <Button size="sm" onClick={onGoExplorer} className="rounded-lg">
              Xem chi tiết <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="space-y-2.5 p-5">
            {(overview.theme_metrics || []).slice(0, 6).map((t) => {
              const barWidth = Math.max(6, Math.round((t.item_count / maxThemeCount) * 100));
              const negCount = t.sentiment_breakdown?.negative || 0;
              const posCount = t.sentiment_breakdown?.positive || 0;
              return (
                <button
                  key={t.theme_id}
                  type="button"
                  onClick={() => onSelectTheme(t.theme_id)}
                  className="group block w-full cursor-pointer rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 text-left transition hover:border-emerald-500/40 hover:bg-emerald-50/40 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10"
                >
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-slate-800 group-hover:text-emerald-700 dark:text-zinc-100 dark:group-hover:text-emerald-300">
                      {t.theme_label}
                    </span>
                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="text-emerald-600 dark:text-emerald-400">+{posCount}</span>
                      <span className="text-rose-600 dark:text-rose-400">-{negCount}</span>
                      <span className="font-bold text-slate-900 dark:text-zinc-50">
                        {formatNumberVi(t.item_count)} ({t.item_share_pct}%)
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-zinc-800">
                    <div
                      style={{ width: `${barWidth}%` }}
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className={`${cardShell} flex flex-col justify-between lg:col-span-5`}>
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                {VI_WORKSPACE.overview.npsSectionTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                {VI_WORKSPACE.overview.npsSectionSubtitle}
              </p>
            </div>
            <Badge variant="positive">{VI_WORKSPACE.overview.npsBadge}</Badge>
          </div>
          <div className="flex-1 space-y-4 p-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span>Điểm NPS khảo sát ({formatNumberVi(nps.valid_responses)} lượt chấm điểm)</span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                <span className="font-display text-3xl font-bold text-slate-900 dark:text-zinc-50">
                  {nps.available ? nps.nps_score : "Chưa có dữ liệu"}
                </span>
              </div>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                <div style={{ width: `${(nps.promoters / totalNps) * 100}%` }} className="bg-emerald-500" />
                <div style={{ width: `${(nps.passives / totalNps) * 100}%` }} className="bg-slate-400" />
                <div style={{ width: `${(nps.detractors / totalNps) * 100}%` }} className="bg-rose-500" />
              </div>
              <div className="mt-2.5 flex flex-wrap justify-between gap-2 text-[11.5px] text-slate-600 dark:text-zinc-400">
                <span>Ủng hộ: <strong>{nps.promoters}</strong></span>
                <span>Trung lập: <strong>{nps.passives}</strong></span>
                <span>Không hài lòng: <strong>{nps.detractors}</strong></span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Tỷ lệ đã kiểm duyệt</div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {overview.units.reviewed_coverage_pct}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Độ phủ cảnh báo an toàn</div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                  {overview.evaluation.at03_safety_recall !== null && overview.evaluation.at03_safety_recall !== undefined
                    ? `${(Number(overview.evaluation.at03_safety_recall) * 100).toFixed(1)}%`
                    : "Chưa có"}
                </div>
              </div>
            </div>

            <p className="border-t border-slate-200/80 pt-3 text-[11.5px] leading-relaxed text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
              {VI_WORKSPACE.overview.npsNote}
            </p>
          </div>
        </section>
      </div>
    </motion.div>
  );
}
