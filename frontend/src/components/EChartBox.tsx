import { useEffect, useRef, useState } from "react";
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
  const [relayout, setRelayout] = useState(0);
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

    // Names that would run into each other under the bars get a row each instead, at the height they need.
    const isSideways = () => spec.type === "bar" && cats.length > 1 && el.clientWidth / cats.length < 96;
    const sideways = isSideways();
    const legendSpace = spec.series.length > 1 ? 58 : 28;
    el.style.height = `${sideways ? Math.max(height, cats.length * (spec.series.length > 1 ? 40 : 30) + legendSpace + 24) : height}px`;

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
      const nameAxis = {
        type: "category" as const,
        data: cats,
        axisLabel: {
          color: textColor,
          fontSize: 11,
          interval: 0,
          formatter: (v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v),
        },
        axisLine: { lineStyle: { color: splitColor } },
      };
      const valueAxis = {
        type: "value" as const,
        axisLabel: { color: textColor, fontSize: 11, hideOverlap: true },
        splitLine: { lineStyle: { color: splitColor } },
      };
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
        grid: { top: sideways ? 8 : 24, left: sideways ? 132 : 42, right: 16, bottom: legendSpace },
        ...(sideways ? { xAxis: valueAxis, yAxis: { ...nameAxis, inverse: true } } : { xAxis: nameAxis, yAxis: valueAxis }),
        series: spec.series.map((s, idx) => ({
          name: s.name,
          type: spec.type,
          data: s.data,
          barMaxWidth: sideways ? 14 : 32,
          itemStyle: {
            color: s.color || palette[idx % palette.length],
            borderRadius: spec.type === "bar" ? (sideways ? [0, 4, 4, 0] : [4, 4, 0, 0]) : 0,
          },
        })),
      };
    }

    chart.resize();
    chart.setOption(option);
    const onResize = () => (isSideways() === sideways ? chart.resize() : setRelayout((n) => n + 1));
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
  }, [spec, height, relayout]);

  return (
    <div className="rounded-xl border border-line bg-card p-4 shadow-2xs">
      {spec.title && (
        <div className="mb-3 border-b border-line pb-2">
          <span className="text-sm font-semibold text-ink">
            {spec.title}
          </span>
        </div>
      )}
      <div ref={ref} className="w-full" />
    </div>
  );
}
