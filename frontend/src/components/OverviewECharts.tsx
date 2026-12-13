import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { AnimatedNumber } from "@/components/motion/WorkspaceMotion";
import { echarts, type EChartsOption } from "@/lib/echarts";
import { SENTIMENT_COLORS } from "@/lib/sentimentTokens";
import { channelLabelVi } from "@/lib/api";
import { formatCount, formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";

function useEChart(
  buildOption: (isDark: boolean) => EChartsOption | null,
  deps: unknown[],
  dark: boolean
) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const option = buildOption(dark);
    if (!option) return;

    const chart = echarts.getInstanceByDom(el) || echarts.init(el);
    chart.setOption({
      animation: !reducedMotion,
      animationDuration: 700,
      animationEasing: "cubicOut",
      animationDurationUpdate: 300,
      animationEasingUpdate: "cubicOut",
      ...option,
    });

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark, reducedMotion, ...deps]);

  useEffect(() => {
    const el = ref.current;
    return () => {
      if (el) echarts.getInstanceByDom(el)?.dispose();
    };
  }, []);

  return ref;
}

function getThemeTokens(isDark: boolean) {
  return {
    text: isDark ? "#cbd5e1" : "#475569",
    strong: isDark ? "#f8fafc" : "#0f172a",
    muted: isDark ? "#94a3b8" : "#64748b",
    splitLine: isDark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.07)",
    tooltipBg: isDark ? "#111827" : "#ffffff",
    tooltipBorder: isDark ? "#334155" : "#e2e8f0",
    fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  };
}

export function OverviewSentimentDonut({
  data,
  dark,
}: {
  data: Record<string, number>;
  dark: boolean;
}) {
  const entries = [
    { name: VI_WORKSPACE.charts.sentiments.positive, value: data.positive || 0, color: SENTIMENT_COLORS.positive },
    { name: VI_WORKSPACE.charts.sentiments.neutral, value: data.neutral || 0, color: SENTIMENT_COLORS.neutral },
    { name: VI_WORKSPACE.charts.sentiments.mixed, value: data.mixed || 0, color: SENTIMENT_COLORS.mixed },
    { name: VI_WORKSPACE.charts.sentiments.negative, value: data.negative || 0, color: SENTIMENT_COLORS.negative },
  ];
  const total = entries.reduce((acc, e) => acc + e.value, 0);

  const ref = useEChart(
    (isDark) => {
      if (total === 0) return null;
      const t = getThemeTokens(isDark);
      return {
        backgroundColor: "transparent",
        textStyle: { fontFamily: t.fontFamily },
        tooltip: {
          trigger: "item",
          backgroundColor: t.tooltipBg,
          borderColor: t.tooltipBorder,
          textStyle: { color: t.strong, fontSize: 12 },
          formatter: (p: any) =>
            `<div style="font-weight:600;margin-bottom:2px">${p.name}</div><div>${formatNumberVi(
              Number(p.value)
            )} nhãn (${p.percent}%)</div>`,
        },
        legend: {
          bottom: 0,
          itemWidth: 10,
          itemHeight: 10,
          icon: "circle",
          textStyle: { color: t.text, fontSize: 12 },
        },
        series: [
          {
            name: "Nhãn cảm xúc",
            type: "pie",
            radius: ["58%", "80%"],
            center: ["50%", "44%"],
            avoidLabelOverlap: true,
            emphasis: {
              scale: true,
              scaleSize: 5,
            },
            itemStyle: {
              borderRadius: 5,
              borderColor: isDark ? "#0E1117" : "#ffffff",
              borderWidth: 2,
            },
            label: { show: false },
            labelLine: { show: false },
            data: entries.map((e) => ({
              name: e.name,
              value: e.value,
              itemStyle: { color: e.color },
            })),
          },
        ],
      };
    },
    [data.positive, data.neutral, data.mixed, data.negative, total],
    dark
  );

  if (total === 0) {
    return <div className="py-16 text-center text-xs text-slate-400">{VI_WORKSPACE.charts.noAspectData}</div>;
  }

  const negPct = Math.round(((data.negative || 0) / total) * 100);

  return (
    <div className="relative h-[230px] w-full">
      <div ref={ref} className="h-full w-full" role="img" aria-label={VI_WORKSPACE.charts.donutAria} />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-7">
        <span
          className={`font-display text-[22px] font-bold leading-7 tabular-nums ${
            negPct > 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-900 dark:text-zinc-50"
          }`}
        >
          {negPct}%
        </span>
        <span className="text-xs text-slate-600 dark:text-zinc-300">tiêu cực</span>
      </div>
    </div>
  );
}

function formatDateViShort(iso: string): string {
  const s = String(iso || "").trim();
  const parts = s.slice(0, 10).split("-");
  if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
  if (parts.length === 2) return `Tháng ${parts[1]}/${parts[0]}`;
  return s || "—";
}

export function OverviewTrendChart({
  series,
  dark,
}: {
  series: Array<{ date: string; items: number; positive: number; negative: number }>;
  dark: boolean;
}) {
  const ref = useEChart(
    (isDark) => {
      if (!series.length) return null;
      const t = getThemeTokens(isDark);
      const dates = series.map((d) => formatDateViShort(d.date));
      return {
        backgroundColor: "transparent",
        textStyle: { fontFamily: t.fontFamily },
        tooltip: {
          trigger: "axis",
          backgroundColor: t.tooltipBg,
          borderColor: t.tooltipBorder,
          textStyle: { color: t.strong, fontSize: 12 },
          formatter: (params: any) => {
            const list = Array.isArray(params) ? params : [params];
            if (!list.length) return "";
            const header = `<div style="font-weight:600;margin-bottom:4px">Ngày ${list[0].axisValue}</div>`;
            const rows = list
              .map(
                (p: any) =>
                  `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:2px">` +
                  `<span style="display:inline-flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:50%;background:${p.color};display:inline-block"></span>${p.seriesName}</span>` +
                  `<strong style="font-variant-numeric:tabular-nums">${formatNumberVi(Number(p.value || 0))}</strong></div>`
              )
              .join("");
            return header + rows;
          },
        },
        legend: {
          bottom: 0,
          itemWidth: 12,
          itemHeight: 8,
          textStyle: { color: t.text, fontSize: 12 },
        },
        grid: { top: 16, left: 40, right: 16, bottom: 42 },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: dates,
          axisLabel: { color: t.muted, fontSize: 12 },
          axisLine: { lineStyle: { color: t.splitLine } },
        },
        yAxis: {
          type: "value",
          axisLabel: { color: t.muted, fontSize: 12 },
          splitLine: { lineStyle: { color: t.splitLine, type: "dashed" } },
        },
        series: [
          {
            name: VI_WORKSPACE.overview.legendItems,
            type: series.length === 1 ? "bar" : "line",
            barMaxWidth: 42,
            smooth: 0.35,
            symbol: "circle",
            symbolSize: 8,
            data: series.map((d) => d.items),
            lineStyle: { width: 2.5, color: "#0EA5E9" },
            itemStyle: { color: "#0EA5E9" },
            areaStyle: series.length > 1 ? {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: "rgba(14, 165, 233, 0.22)" },
                { offset: 1, color: "rgba(14, 165, 233, 0.0)" },
              ]),
            } : undefined,
          },
          {
            name: VI_WORKSPACE.overview.legendPos,
            type: series.length === 1 ? "bar" : "line",
            barMaxWidth: 42,
            smooth: 0.35,
            symbol: "circle",
            symbolSize: 7,
            data: series.map((d) => d.positive),
            lineStyle: { width: 2.2, color: "#10B981" },
            itemStyle: { color: "#10B981" },
            areaStyle: series.length > 1 ? {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: "rgba(16, 185, 129, 0.16)" },
                { offset: 1, color: "rgba(16, 185, 129, 0.0)" },
              ]),
            } : undefined,
          },
          {
            name: VI_WORKSPACE.overview.legendNeg,
            type: series.length === 1 ? "bar" : "line",
            barMaxWidth: 42,
            smooth: 0.35,
            symbol: "circle",
            symbolSize: 7,
            data: series.map((d) => d.negative),
            lineStyle: { width: 2.2, color: "#EF4444" },
            itemStyle: { color: "#EF4444" },
          },
        ],
      };
    },
    [series],
    dark
  );

  if (!series.length) {
    return (
      <div className="py-16 text-center text-xs text-slate-400">
        Chưa có chuỗi dữ liệu ngày hợp lệ để hiển thị xu hướng.
      </div>
    );
  }

  return (
    <div>
      <div ref={ref} className="h-[250px] w-full" role="img" aria-label={VI_WORKSPACE.charts.trendAria} />
      {series.length === 1 && (
        <div className="mt-1.5 text-center text-xs text-slate-500 dark:text-zinc-400">
          Hiện mới có 1 kỳ dữ liệu — cần ít nhất 2 kỳ để so sánh xu hướng.
        </div>
      )}
    </div>
  );
}

export function OverviewChannelBarChart({
  counts,
  dark,
}: {
  counts: Record<string, number>;
  dark: boolean;
}) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);

  const ref = useEChart(
    (isDark) => {
      if (!entries.length) return null;
      const t = getThemeTokens(isDark);
      return {
        backgroundColor: "transparent",
        textStyle: { fontFamily: t.fontFamily },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: t.tooltipBg,
          borderColor: t.tooltipBorder,
          textStyle: { color: t.strong, fontSize: 12 },
          formatter: (params: any) => {
            const p = Array.isArray(params) ? params[0] : params;
            return `<div style="font-weight:600">${p.name}</div><div>${formatNumberVi(
              Number(p.value)
            )} phản hồi</div>`;
          },
        },
        grid: { top: 20, left: 42, right: 16, bottom: 32 },
        xAxis: {
          type: "category",
          data: entries.map(([k]) => channelLabelVi(k)),
          axisLabel: {
            color: t.muted,
            fontSize: 11,
            interval: 0,
            formatter: (v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v),
          },
          axisLine: { lineStyle: { color: t.splitLine } },
        },
        yAxis: {
          type: "value",
          axisLabel: { color: t.muted, fontSize: 11 },
          splitLine: { lineStyle: { color: t.splitLine, type: "dashed" } },
        },
        series: [
          {
            name: "Phản hồi",
            type: "bar",
            barMaxWidth: 38,
            showBackground: true,
            backgroundStyle: {
              color: isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.04)",
              borderRadius: [6, 6, 0, 0],
            },
            data: entries.map(([, v]) => v),
            label: {
              show: true,
              position: "top",
              color: t.text,
              fontSize: 11,
              fontWeight: 600,
            },
            itemStyle: {
              borderRadius: [6, 6, 0, 0],
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: "#10B981" },
                { offset: 1, color: "#059669" },
              ]),
            },
            emphasis: {
              itemStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: "#34D399" },
                  { offset: 1, color: "#10B981" },
                ]),
              },
            },
          },
        ],
      };
    },
    [counts],
    dark
  );

  if (!entries.length) {
    return <div className="py-16 text-center text-xs text-slate-400">{VI_WORKSPACE.charts.noChannelData}</div>;
  }

  return <div ref={ref} className="h-[210px] w-full" role="img" aria-label={VI_WORKSPACE.charts.channelAria} />;
}

export function OverviewStackedSentimentChart({
  items,
  dark,
}: {
  items: Array<{ site: string; total: number; positive: number; neutral: number; mixed: number; negative: number }>;
  dark: boolean;
}) {
  const slice = items.slice(0, 5);

  const ref = useEChart(
    (isDark) => {
      if (!slice.length) return null;
      const t = getThemeTokens(isDark);
      const pct = (val: number, total: number) =>
        total > 0 ? Number(((val / total) * 100).toFixed(1)) : 0;

      return {
        backgroundColor: "transparent",
        textStyle: { fontFamily: t.fontFamily },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: t.tooltipBg,
          borderColor: t.tooltipBorder,
          textStyle: { color: t.strong, fontSize: 12 },
          formatter: (params: any) => {
            const list = Array.isArray(params) ? params : [params];
            if (!list.length) return "";
            const idx = list[0].dataIndex;
            const row = slice[idx];
            if (!row) return "";
            const countsMap: Record<string, number> = {
              [VI_WORKSPACE.charts.sentiments.positive]: row.positive,
              [VI_WORKSPACE.charts.sentiments.neutral]: row.neutral,
              [VI_WORKSPACE.charts.sentiments.mixed]: row.mixed,
              [VI_WORKSPACE.charts.sentiments.negative]: row.negative,
            };
            const header = `<div style="font-weight:600;margin-bottom:4px">${row.site} (${formatNumberVi(
              row.total
            )} nhãn)</div>`;
            const body = list
              .map(
                (p: any) =>
                  `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:2px">` +
                  `<span style="display:inline-flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:50%;background:${p.color};display:inline-block"></span>${p.seriesName}</span>` +
                  `<strong style="font-variant-numeric:tabular-nums">${p.value}% (${formatNumberVi(
                    countsMap[p.seriesName] ?? 0
                  )})</strong></div>`
              )
              .join("");
            return header + body;
          },
        },
        legend: {
          bottom: 0,
          itemWidth: 10,
          itemHeight: 10,
          icon: "circle",
          textStyle: { color: t.text, fontSize: 11 },
        },
        grid: { top: 14, left: 42, right: 16, bottom: 42 },
        xAxis: {
          type: "category",
          data: slice.map((s) => s.site),
          axisLabel: {
            color: t.muted,
            fontSize: 11,
            interval: 0,
            formatter: (v: string) => (v.length > 13 ? `${v.slice(0, 12)}…` : v),
          },
          axisLine: { lineStyle: { color: t.splitLine } },
        },
        yAxis: {
          type: "value",
          max: 100,
          axisLabel: { color: t.muted, fontSize: 11, formatter: "{value}%" },
          splitLine: { lineStyle: { color: t.splitLine, type: "dashed" } },
        },
        series: [
          {
            name: VI_WORKSPACE.charts.sentiments.positive,
            type: "bar",
            stack: "total",
            barMaxWidth: 38,
            itemStyle: { color: "#10B981" },
            data: slice.map((s) => pct(s.positive, s.total)),
          },
          {
            name: VI_WORKSPACE.charts.sentiments.neutral,
            type: "bar",
            stack: "total",
            barMaxWidth: 38,
            itemStyle: { color: "#94A3B8" },
            data: slice.map((s) => pct(s.neutral, s.total)),
          },
          {
            name: VI_WORKSPACE.charts.sentiments.mixed,
            type: "bar",
            stack: "total",
            barMaxWidth: 38,
            itemStyle: { color: "#F59E0B" },
            data: slice.map((s) => pct(s.mixed, s.total)),
          },
          {
            name: VI_WORKSPACE.charts.sentiments.negative,
            type: "bar",
            stack: "total",
            barMaxWidth: 38,
            itemStyle: { color: "#EF4444", borderRadius: [4, 4, 0, 0] },
            data: slice.map((s) => pct(s.negative, s.total)),
          },
        ],
      };
    },
    [items],
    dark
  );

  if (!slice.length) {
    return <div className="py-16 text-center text-xs text-slate-400">{VI_WORKSPACE.charts.noSentimentBreakdown}</div>;
  }

  return <div ref={ref} className="h-[235px] w-full" role="img" aria-label={VI_WORKSPACE.charts.stackedAria} />;
}
