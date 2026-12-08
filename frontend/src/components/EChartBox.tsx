import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { echarts, type EChartsOption } from "@/lib/echarts";

export interface ChartSpec {
  type: "bar" | "pie" | "line";
  title?: string;
  labels?: string[];
  categories?: string[];
  series: Array<{
    name: string;
    data: number[];
    color?: string;
  }>;
}

export function EChartBox({
  spec,
  height = 240,
}: {
  spec: ChartSpec;
  height?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.getInstanceByDom(el) || echarts.init(el);
    const isDark = document.documentElement.classList.contains("dark");
    const textColor = isDark ? "#cbd5e1" : "#334155";
    const splitColor = isDark ? "rgba(148,163,184,0.16)" : "rgba(15,23,42,0.08)";
    const palette = ["#4f46e5", "#ef4444", "#10b981", "#f59e0b", "#0ea5e9", "#8b5cf6"];
    const cats = spec.labels || spec.categories || [];

    let option: EChartsOption;
    if (spec.type === "pie") {
      const firstSeries = spec.series[0] || { name: "Count", data: [] };
      option = {
        animation: !reducedMotion,
        animationDuration: 700,
        animationEasing: "cubicOut",
        animationDurationUpdate: 300,
        animationEasingUpdate: "cubicOut",
        backgroundColor: "transparent",
        tooltip: { trigger: "item" },
        legend: { bottom: 0, textStyle: { color: textColor, fontSize: 11 } },
        series: [
          {
            name: firstSeries.name,
            type: "pie",
            radius: ["42%", "70%"],
            label: { color: textColor, fontSize: 11 },
            data: cats.map((label, idx) => ({
              name: label,
              value: firstSeries.data[idx] ?? 0,
              itemStyle: { color: palette[idx % palette.length] },
            })),
          },
        ],
      };
    } else {
      option = {
        animation: !reducedMotion,
        animationDuration: 700,
        animationEasing: "cubicOut",
        animationDurationUpdate: 300,
        animationEasingUpdate: "cubicOut",
        backgroundColor: "transparent",
        tooltip: { trigger: "axis" },
        legend:
          spec.series.length > 1
            ? { bottom: 0, textStyle: { color: textColor, fontSize: 11 } }
            : undefined,
        grid: { top: 24, left: 42, right: 16, bottom: spec.series.length > 1 ? 36 : 28 },
        xAxis: {
          type: "category",
          data: cats,
          axisLabel: {
            color: textColor,
            fontSize: 11,
            interval: 0,
            formatter: (v: string) => (v.length > 16 ? `${v.slice(0, 15)}…` : v),
          },
          axisLine: { lineStyle: { color: splitColor } },
        },
        yAxis: {
          type: "value",
          axisLabel: { color: textColor, fontSize: 11 },
          splitLine: { lineStyle: { color: splitColor } },
        },
        series: spec.series.map((s, idx) => ({
          name: s.name,
          type: spec.type,
          data: s.data,
          barMaxWidth: 32,
          itemStyle: {
            color: s.color || palette[idx % palette.length],
            borderRadius: spec.type === "bar" ? [4, 4, 0, 0] : 0,
          },
        })),
      };
    }

    chart.setOption(option);
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, [spec]);

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-zinc-800 dark:bg-[#181B22]">
      {spec.title && (
        <div className="mb-3 border-b border-slate-100 pb-2 dark:border-zinc-800/80">
          <span className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
            {spec.title}
          </span>
        </div>
      )}
      <div ref={ref} style={{ width: "100%", height: `${height}px` }} />
    </div>
  );
}
