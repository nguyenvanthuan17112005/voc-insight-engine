import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { echarts, type EChartsOption } from "@/lib/echarts";
import { formatNumberVi } from "@/locales/vi-VN";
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
            const header = `<div style="font-weight:600;margin-bottom:4px">${list[0].axisValue}</div>`;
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
          axisLabel: { color: t.muted, fontSize: 12, formatter: (v: number) => formatNumberVi(v) },
          splitNumber: 4,
          splitLine: { lineStyle: { color: t.splitLine } },
        },
        series: [
          {
            name: VI_WORKSPACE.overview.legendItems,
            type: series.length === 1 ? "bar" : "line",
            barMaxWidth: 42,
            symbol: "circle",
            symbolSize: 8,
            data: series.map((d) => d.items),
            lineStyle: { width: 2.5, color: "#0EA5E9" },
            itemStyle: { color: "#0EA5E9" },
          },
          {
            name: VI_WORKSPACE.overview.legendPos,
            type: series.length === 1 ? "bar" : "line",
            barMaxWidth: 42,
            symbol: "circle",
            symbolSize: 7,
            data: series.map((d) => d.positive),
            lineStyle: { width: 2.2, color: "#10B981" },
            itemStyle: { color: "#10B981" },
          },
          {
            name: VI_WORKSPACE.overview.legendNeg,
            type: series.length === 1 ? "bar" : "line",
            barMaxWidth: 42,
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
        <div className="mt-1.5 text-center text-xs text-soft">
          Hiện mới có 1 kỳ dữ liệu — cần ít nhất 2 kỳ để so sánh xu hướng.
        </div>
      )}
    </div>
  );
}
