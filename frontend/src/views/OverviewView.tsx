import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/vietnamese-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/jetbrains-mono/vietnamese-600.css";
import { useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CalendarClock, ChevronRight, Clock, Minus } from "lucide-react";
import { AnimatedNumber, WorkspacePageShell } from "@/components/motion/WorkspaceMotion";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { OverviewTrendChart } from "@/components/OverviewECharts";
import { SENTIMENT_PARTS, SentimentBar, sentimentTotal } from "@/components/SentimentBar";
import { channelLabelVi } from "@/lib/api";
import { formatPeriodVi } from "@/lib/labels";
import { formatNumberVi } from "@/locales/vi-VN";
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

const cardTitle = "text-base font-semibold text-ink";
const muted = "text-soft";

/** Below this many labels a branch is too small to compare with the others. */
const MIN_BRANCH_LABELS = 30;

const pctOf = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

export function OverviewView({
  overview,
  dark,
  onSelectTheme,
  onGoExplorer,
  onGoReview,
  onGoPriority,
  onGoReports,
}: OverviewViewProps) {
  const { units, action_review: actionReview, survey_nps: nps } = overview;
  const sentiment = overview.sentiment_overview || {};
  const sentimentCount = sentimentTotal(sentiment);
  const negativePct = pctOf(sentiment.negative || 0, sentimentCount);

  const npsColorClass =
    !nps.available || nps.nps_score === null || nps.nps_score === undefined
      ? "text-ink"
      : nps.nps_score >= 30
        ? "text-brand-ink"
        : nps.nps_score >= 0
          ? "text-amber-700 dark:text-amber-300"
          : "text-danger-ink";

  const allThemes = overview.theme_metrics || [];
  const negativeOf = (t: (typeof allThemes)[number]) => t.sentiment_breakdown?.negative || 0;
  // Most complaints first: that is the question this page has to answer.
  const visibleThemes = allThemes
    .filter((t) => !t.suppressed && t.item_count != null)
    .sort((a, b) => negativeOf(b) - negativeOf(a))
    .slice(0, 6);
  const hiddenThemes = allThemes.filter((t) => Boolean(t.suppressed) || t.item_count == null);
  const maxTheme = Math.max(1, ...visibleThemes.map((t) => t.item_count ?? 0));

  const allChannels = Object.entries(overview.channel_counts || {})
    .map(([key, n]) => ({ label: channelLabelVi(key), n }))
    .sort((a, b) => b.n - a.n);
  const restChannels = allChannels.slice(5);
  const channels =
    restChannels.length > 1
      ? [
          ...allChannels.slice(0, 5),
          { label: `${restChannels.length} kênh khác`, n: restChannels.reduce((sum, ch) => sum + ch.n, 0) },
        ]
      : allChannels;
  const maxChannel = Math.max(1, ...channels.map((ch) => ch.n));
  const trend = overview.trend_series || [];
  const branches = overview.regional_sentiment || [];
  // The branch card only helps when at least one record names a real branch.
  const hasRegional = branches.some(
    (r) => r.site && r.site !== "Chưa rõ" && r.site.toLowerCase() !== "unknown"
  );

  const priorityLeft = units.priority_unassigned_items ?? units.priority_flagged_items;
  const cmp = overview.month_comparison;
  const monthName = (p: string) => `tháng ${Number(p.slice(5, 7))}`;

  const tasks = [
    {
      id: "priority",
      icon: <AlertTriangle className="h-5 w-5" />,
      title: "Ưu tiên chưa giao",
      value: priorityLeft,
      urgent: priorityLeft > 0,
      go: onGoPriority || onGoExplorer,
    },
    {
      id: "review",
      icon: <Clock className="h-5 w-5" />,
      title: "Cần kiểm duyệt",
      value: units.needs_review_items,
      urgent: false,
      go: onGoReview,
    },
    ...(actionReview
      ? [
          {
            id: "actions",
            icon: <CalendarClock className="h-5 w-5" />,
            title: "Hành động quá hạn",
            value: actionReview.overdue_review,
            urgent: actionReview.overdue_review > 0,
            go: onGoReports || onGoExplorer,
          },
        ]
      : []),
  ];

  const tabs = [
    { id: "trend", label: "Theo tháng" },
    { id: "channels", label: "Kênh" },
    { id: "nps", label: "NPS" },
    ...(hasRegional ? [{ id: "branches", label: "Chi nhánh" }] : []),
  ];
  const [pickedTab, setTab] = useState("");
  // One month alone says nothing over time, so start on the channels until there are two.
  const firstTab = trend.length > 1 ? "trend" : "channels";
  const tab = tabs.some((x) => x.id === pickedTab) ? pickedTab : firstTab;

  return (
    <WorkspacePageShell className="space-y-5">
      {((overview as any)?.missing_sources?.length ?? 0) > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
          Nguồn dữ liệu đang thiếu: {((overview as any).missing_sources as string[]).join(", ")}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* 1. The answer */}
        <section aria-labelledby="ov-mood" className="ui-card p-5 sm:p-6 xl:col-span-7">
          <div className="flex items-center gap-1.5">
            <h2 id="ov-mood" className={cardTitle}>
              Cảm xúc khách hàng
            </h2>
            <InfoTooltip
              label="Chi tiết số liệu"
              content={`Tính trên ${formatNumberVi(units.item_count)} phản hồi, ${formatNumberVi(units.known_case_count)} vụ việc, ${formatNumberVi(units.known_customer_count)} khách hàng. Đã kiểm duyệt ${formatNumberVi(units.reviewed_coverage_pct)}%. Đã loại ${formatNumberVi(units.spam_items ?? 0)} tin rác và che thông tin cá nhân. Mỗi phản hồi tính một lần theo cảm xúc chung.`}
            />
          </div>
          {sentimentCount > 0 ? (
            <>
              <div className="mt-4 flex items-baseline gap-3">
                <span className="text-6xl font-semibold leading-none tracking-tight text-ink">
                  <AnimatedNumber value={negativePct} />%
                </span>
                <span className="text-lg text-soft">tiêu cực</span>
              </div>
              {cmp && (
                <div
                  className={`mt-3 flex items-center gap-1.5 text-sm font-medium ${
                    cmp.change_points > 0
                      ? "text-danger-ink"
                      : cmp.change_points < 0
                        ? "text-brand-ink"
                        : "text-soft"
                  }`}
                >
                  {cmp.change_points > 0 ? (
                    <ArrowUp className="h-4 w-4 shrink-0" />
                  ) : cmp.change_points < 0 ? (
                    <ArrowDown className="h-4 w-4 shrink-0" />
                  ) : (
                    <Minus className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {`T${monthName(cmp.current.period).slice(1)} `}
                    {cmp.change_points === 0
                      ? "không đổi"
                      : `${cmp.change_points > 0 ? "tăng" : "giảm"} ${Math.abs(cmp.change_points)} điểm`}
                    {` so với ${monthName(cmp.previous.period)}`}
                  </span>
                  <InfoTooltip
                    label="Chi tiết so sánh tháng"
                    content={`Tỷ lệ tiêu cực ${monthName(cmp.current.period)}: ${cmp.current.negative_pct}% trên ${formatNumberVi(cmp.current.items)} phản hồi. ${`T${monthName(cmp.previous.period).slice(1)}`}: ${cmp.previous.negative_pct}% trên ${formatNumberVi(cmp.previous.items)} phản hồi.${cmp.low_sample ? " Có tháng quá ít phản hồi, chỉ nên tham khảo." : ""}`}
                  />
                </div>
              )}
              <SentimentBar counts={sentiment} className={`${cmp ? "mt-4" : "mt-6"} h-6`} />
              <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 text-sm sm:flex sm:justify-between">
                {SENTIMENT_PARTS.map((p) => (
                  <div key={p.key} className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: p.color }} />
                    <dt className={muted}>{p.label}</dt>
                    <dd className="font-semibold text-ink">
                      {pctOf(sentiment[p.key] || 0, sentimentCount)}%
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className={`mt-4 text-sm ${muted}`}>Chưa có phản hồi.</p>
          )}
        </section>

        {/* 2. What to do about it */}
        <section aria-labelledby="ov-tasks" className="ui-card flex flex-col p-5 sm:p-6 xl:col-span-5">
          <h2 id="ov-tasks" className={cardTitle}>
            Việc cần làm
          </h2>
          <ul className="mt-2 flex flex-1 flex-col justify-around divide-y divide-line">
            {tasks.map((task) => {
              const body = (
                <>
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                      task.urgent
                        ? "bg-rose-50 text-danger-ink dark:bg-rose-500/10"
                        : "bg-slate-100 text-soft dark:bg-zinc-800"
                    }`}
                  >
                    {task.icon}
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] font-medium text-ink">
                    {task.title}
                  </span>
                  <span
                    className={`text-2xl font-semibold ${
                      task.urgent ? "text-danger-ink" : "text-ink"
                    }`}
                  >
                    <AnimatedNumber value={task.value} format={formatNumberVi} />
                  </span>
                </>
              );
              return (
                <li key={task.id}>
                  {task.go ? (
                    <button
                      type="button"
                      onClick={task.go}
                      className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-3 text-left transition-colors hover:bg-inset"
                    >
                      {body}
                      <ChevronRight className="h-5 w-5 shrink-0 text-soft transition-colors group-hover:text-emerald-700 dark:group-hover:text-emerald-400" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 py-3 pr-8">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* 3. Themes: bar length is volume, so the red parts share one baseline and can be compared */}
        <section aria-labelledby="ov-themes" className="ui-card p-5 sm:p-6 xl:col-span-7">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <h2 id="ov-themes" className={cardTitle}>
                Chủ đề bị chê nhiều
              </h2>
              <InfoTooltip
                label="Cách đọc phần chủ đề"
                content="Thanh càng dài thì càng nhiều phản hồi, phần đỏ là tiêu cực. Bấm vào chủ đề để đọc phản hồi. Một phản hồi có thể nói về nhiều chủ đề."
              />
            </div>
            <span className={`shrink-0 text-[13px] ${muted}`}>Tiêu cực</span>
          </div>
          <ul className="mt-3">
            {visibleThemes.map((t) => (
              <li key={t.theme_id}>
                <button
                  type="button"
                  onClick={() => onSelectTheme(t.theme_id)}
                  className="-mx-2 grid w-[calc(100%+1rem)] cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 rounded-lg px-2 py-3 text-left transition-colors hover:bg-inset sm:grid-cols-[13.5rem_1fr_2.5rem]"
                >
                  <span className="text-sm font-medium text-ink">{t.theme_label}</span>
                  <span className="order-last col-span-2 sm:order-none sm:col-span-1">
                    <span className="block" style={{ width: `${((t.item_count ?? 0) / maxTheme) * 100}%` }}>
                      <SentimentBar counts={t.sentiment_breakdown || {}} className="h-4" />
                    </span>
                  </span>
                  <span className="text-right text-base font-semibold tabular-nums text-ink">
                    {formatNumberVi(negativeOf(t))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {visibleThemes.length === 0 && hiddenThemes.length === 0 && (
            <p className={`py-6 text-sm ${muted}`}>Chưa có chủ đề.</p>
          )}
          {hiddenThemes.length > 0 && (
            <div className={`mt-2 flex items-center gap-1.5 text-[13px] ${muted}`}>
              <span>{hiddenThemes.length} chủ đề ẩn số liệu</span>
              <InfoTooltip
                label="Danh sách chủ đề bị ẩn số liệu"
                content={`Ẩn vì có dưới 5 khách hàng: ${hiddenThemes.map((t) => t.theme_label).join(", ")}`}
              />
            </div>
          )}
        </section>

        {/* 4. Everything else, one view at a time */}
        <section aria-label="Số liệu chi tiết" className="ui-card flex flex-col p-5 sm:p-6 xl:col-span-5">
          <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-zinc-800/70">
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={tab === x.id}
                onClick={() => setTab(x.id)}
                className={`min-h-9 flex-1 cursor-pointer whitespace-nowrap rounded-md px-1.5 text-[13px] font-medium transition-colors ${
                  tab === x.id
                    ? "bg-white text-ink shadow-2xs dark:bg-zinc-950"
                    : "text-soft hover:text-slate-900 dark:hover:text-zinc-100"
                }`}
              >
                {x.label}
              </button>
            ))}
          </div>

          <div className="mt-5 min-h-[260px]">
            {tab === "trend" &&
              (trend.length >= 2 ? (
                <OverviewTrendChart series={trend} dark={dark} />
              ) : (
                <p className={`text-sm ${muted}`}>
                  {trend[0]
                    ? `${formatPeriodVi(trend[0].date)}: ${formatNumberVi(trend[0].items)} phản hồi. Cần 2 tháng để so sánh.`
                    : "Chưa có dữ liệu theo tháng."}
                </p>
              ))}

            {tab === "channels" &&
              (channels.length > 0 ? (
                <ul className="space-y-4 text-sm">
                  {channels.map((ch) => (
                    <li key={ch.label} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3">
                      <span className="text-soft">{ch.label}</span>
                      <span className="h-4">
                        <span
                          className="ui-grow block h-full min-w-[3px] rounded-r bg-brand"
                          style={{ width: `${(ch.n / maxChannel) * 100}%` }}
                        />
                      </span>
                      <span className="text-right font-semibold tabular-nums text-ink">
                        {formatNumberVi(ch.n)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={`text-sm ${muted}`}>Chưa có dữ liệu kênh.</p>
              ))}

            {tab === "nps" &&
              (nps.available ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-5xl font-semibold leading-none ${npsColorClass}`}>
                      {nps.nps_score !== null && nps.nps_score !== undefined
                        ? Number(nps.nps_score).toLocaleString("vi-VN", { maximumFractionDigits: 1 })
                        : "—"}
                    </span>
                    <InfoTooltip
                      label="Giải thích cách tính NPS"
                      content={`Điểm sẵn lòng giới thiệu, từ -100 đến 100: tỷ lệ ủng hộ trừ tỷ lệ không hài lòng, trên ${formatNumberVi(nps.valid_responses || 0)} lượt khảo sát.`}
                    />
                  </div>
                  <ul className="mt-6 space-y-4 text-sm">
                    {[
                      { label: "Không hài lòng", n: nps.detractors || 0, color: SENTIMENT_PARTS[0].color },
                      { label: "Trung lập", n: nps.passives || 0, color: SENTIMENT_PARTS[2].color },
                      { label: "Ủng hộ", n: nps.promoters || 0, color: SENTIMENT_PARTS[3].color },
                    ].map((row) => (
                      <li key={row.label} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3">
                        <span className="text-soft">{row.label}</span>
                        <span className="h-4">
                          <span
                            className="ui-grow block h-full min-w-[3px] rounded-r"
                            style={{ width: `${pctOf(row.n, nps.valid_responses || 0)}%`, backgroundColor: row.color }}
                          />
                        </span>
                        <span className="text-right font-semibold tabular-nums text-ink">
                          {pctOf(row.n, nps.valid_responses || 0)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className={`text-sm ${muted}`}>Chưa có điểm khảo sát.</p>
              ))}

            {tab === "branches" && (
              <ul className="space-y-5 text-sm">
                {branches.slice(0, 5).map((r) => (
                  <li key={r.site}>
                    <div className="mb-1.5 flex justify-between gap-3">
                      <span className="font-medium text-ink">
                        {r.site === "Chưa rõ" ? "Chưa rõ chi nhánh" : r.site}
                      </span>
                      <span className={muted}>
                        {formatNumberVi(r.total)}
                        {r.total < MIN_BRANCH_LABELS && " · quá ít"}
                      </span>
                    </div>
                    <SentimentBar counts={r} className="h-4" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </WorkspacePageShell>
  );
}
