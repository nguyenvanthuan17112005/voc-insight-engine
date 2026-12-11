import React, { useState } from "react";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { ThemeMetric } from "@/types/voc";

export function SentimentDonut({ data }: { data: Record<string, number> }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const entries = [
    { key: "positive", label: VI_WORKSPACE.charts.sentiments.positive, val: data.positive || 0, color: "#45B376" },
    { key: "neutral", label: VI_WORKSPACE.charts.sentiments.neutral, val: data.neutral || 0, color: "#94A3B8" },
    { key: "mixed", label: VI_WORKSPACE.charts.sentiments.mixed, val: data.mixed || 0, color: "#F59E0B" },
    { key: "negative", label: VI_WORKSPACE.charts.sentiments.negative, val: data.negative || 0, color: "#E14B4B" },
  ];
  const total = entries.reduce((acc, e) => acc + e.val, 0);
  if (total === 0) {
    return <div className="py-12 text-center text-xs text-slate-400">{VI_WORKSPACE.charts.noAspectData}</div>;
  }

  const r = 64;
  const cx = 110;
  const cy = 96;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const active = entries.find((e) => e.key === hovered);

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 220 192" className="h-48 w-full" role="img" aria-label={VI_WORKSPACE.charts.donutAria}>
        {entries
          .filter((e) => e.val > 0)
          .map((e) => {
            const dash = (e.val / total) * circ;
            const isHot = hovered === e.key;
            const el = (
              <circle
                key={e.key}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={e.color}
                strokeWidth={isHot ? 28 : 24}
                strokeDasharray={`${dash.toFixed(2)} ${(circ - dash).toFixed(2)}`}
                strokeDashoffset={(-offset).toFixed(2)}
                transform={`rotate(-90 ${cx} ${cy})`}
                className="cursor-pointer transition-all duration-150"
                opacity={hovered && !isHot ? 0.45 : 1}
                onMouseEnter={() => setHovered(e.key)}
                onMouseLeave={() => setHovered(null)}
              />
            );
            offset += dash;
            return el;
          })}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="20" fontWeight="700" className="fill-slate-900 dark:fill-slate-100">
          {active ? active.val : total}
        </text>
        <text x={cx} y={cy + 15} textAnchor="middle" fontSize="11" className="fill-slate-500 dark:fill-slate-400">
          {active ? `${active.label} (${((active.val / total) * 100).toFixed(1)}%)` : VI_WORKSPACE.charts.aspectLabelsCenter}
        </text>
      </svg>
    </div>
  );
}

function smoothCatmullRom(pts: Array<[number, number]>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function TrendLineChart({
  series,
}: {
  series: Array<{ date: string; items: number; positive: number; negative: number }>;
}) {
  if (!series.length) {
    return <div className="py-12 text-center text-xs text-slate-400">{VI_WORKSPACE.charts.noTrendData}</div>;
  }
  const w = 360;
  const h = 192;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(1, ...series.map((d) => Math.max(d.positive, d.negative, d.items)));

  const xAt = (i: number) => (series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW);
  const yAt = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const ptsFor = (key: "items" | "positive" | "negative"): Array<[number, number]> =>
    series.map((d, i) => [xAt(i), yAt(d[key])]);

  const itemsPts = ptsFor("items");
  const itemsPath = smoothCatmullRom(itemsPts);
  const areaPath =
    itemsPts.length > 1
      ? `${itemsPath} L${itemsPts[itemsPts.length - 1][0].toFixed(1)},${padT + plotH} L${itemsPts[0][0].toFixed(1)},${padT + plotH} Z`
      : "";

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full" role="img" aria-label={VI_WORKSPACE.charts.trendAria}>
      <defs>
        <linearGradient id="trendAreaBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B5BDB" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#3B5BDB" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((f) => {
        const y = padT + plotH * (1 - f);
        return (
          <g key={f}>
            <line x1={padL} y1={y} x2={w - padR} y2={y} className="stroke-slate-200 dark:stroke-slate-700" strokeDasharray="3 3" />
            <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" className="fill-slate-400">
              {Math.round(maxVal * f)}
            </text>
          </g>
        );
      })}
      {areaPath && <path d={areaPath} fill="url(#trendAreaBlue)" />}
      <path d={itemsPath} fill="none" stroke="#3B5BDB" strokeWidth="2.3" />
      <path d={smoothCatmullRom(ptsFor("positive"))} fill="none" stroke="#45B376" strokeWidth="2" />
      <path d={smoothCatmullRom(ptsFor("negative"))} fill="none" stroke="#E14B4B" strokeWidth="2" />
      {series.map((d, i) => (
        <text key={d.date} x={xAt(i)} y={h - 10} textAnchor="middle" fontSize="10" className="fill-slate-400">
          {d.date.slice(5)}
        </text>
      ))}
    </svg>
  );
}

export function ChannelBarChart({ counts }: { counts: Record<string, number> }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <div className="py-12 text-center text-xs text-slate-400">{VI_WORKSPACE.charts.noChannelData}</div>;

  const w = 360;
  const h = 192;
  const padL = 36;
  const padR = 12;
  const padT = 16;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(1, ...entries.map((e) => e[1]));
  const slotW = plotW / entries.length;
  const barW = Math.min(44, slotW * 0.58);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full" role="img" aria-label={VI_WORKSPACE.charts.channelAria}>
      <line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} className="stroke-slate-200 dark:stroke-slate-700" />
      {entries.map(([name, val], i) => {
        const bh = (val / maxVal) * plotH;
        const x = padL + i * slotW + (slotW - barW) / 2;
        const y = padT + plotH - bh;
        const isHot = hovered === name;
        return (
          <g
            key={name}
            className="cursor-pointer"
            onMouseEnter={() => setHovered(name)}
            onMouseLeave={() => setHovered(null)}
          >
            <rect
              x={x}
              y={y}
              width={barW}
              height={bh}
              rx={6}
              fill={isHot ? "#6D28D9" : "#7C5CFA"}
              className="transition-colors duration-150"
            />
            <text x={x + barW / 2} y={y - 4} textAnchor="middle" fontSize="10" fontWeight="600" className="fill-slate-600 dark:fill-slate-300">
              {val}
            </text>
            <text x={x + barW / 2} y={h - 10} textAnchor="middle" fontSize="10" className="fill-slate-400">
              {name.length > 10 ? name.slice(0, 9) + "…" : name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function StackedSentimentChart({
  items,
}: {
  items: Array<{ site: string; total: number; positive: number; neutral: number; mixed: number; negative: number }>;
}) {
  const slice = items.slice(0, 5);
  if (!slice.length) return <div className="py-12 text-center text-xs text-slate-400">{VI_WORKSPACE.charts.noSentimentBreakdown}</div>;

  const w = 360;
  const h = 192;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const slotW = plotW / slice.length;
  const barW = Math.min(44, slotW * 0.62);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full" role="img" aria-label={VI_WORKSPACE.charts.stackedAria}>
      <text x="28" y={padT + 8} textAnchor="end" fontSize="10" className="fill-slate-400">100%</text>
      <text x="28" y={padT + plotH / 2 + 4} textAnchor="end" fontSize="10" className="fill-slate-400">50%</text>
      <text x="28" y={padT + plotH} textAnchor="end" fontSize="10" className="fill-slate-400">0%</text>
      {slice.map((st, i) => {
        const total = Math.max(1, st.total);
        const x = padL + i * slotW + (slotW - barW) / 2;
        let curY = padT + plotH;
        const segs = [
          { key: "pos", val: st.positive, color: "#45B376" },
          { key: "neu", val: st.neutral, color: "#94A3B8" },
          { key: "mix", val: st.mixed, color: "#F59E0B" },
          { key: "neg", val: st.negative, color: "#E14B4B" },
        ];
        return (
          <g key={st.site}>
            <title>{VI_WORKSPACE.charts.stackedTooltip(st.site, st.positive, st.neutral, st.mixed, st.negative)}</title>
            {segs.map((seg) => {
              const sh = (seg.val / total) * plotH;
              curY -= sh;
              return <rect key={seg.key} x={x} y={curY} width={barW} height={sh} fill={seg.color} />;
            })}
            <text x={x + barW / 2} y={h - 10} textAnchor="middle" fontSize="10" className="fill-slate-400">
              {st.site.length > 9 ? st.site.slice(0, 8) + "…" : st.site}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const TILE_PALETTE = [
  { bg: "#4F7CF6", fg: "#FFFFFF" },
  { bg: "#6F94F8", fg: "#FFFFFF" },
  { bg: "#96B2FA", fg: "#0F172A" },
  { bg: "#BFD0FC", fg: "#0F172A" },
  { bg: "#D8E3FE", fg: "#0F172A" },
  { bg: "#E9EFFD", fg: "#0F172A" },
];

export function TopThemesGrid({
  themes,
  onSelectTheme,
}: {
  themes: ThemeMetric[];
  onSelectTheme: (themeId: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {themes.slice(0, 6).map((t, idx) => {
        const pal = TILE_PALETTE[idx] || TILE_PALETTE[TILE_PALETTE.length - 1];
        return (
          <button
            key={t.theme_id}
            onClick={() => onSelectTheme(t.theme_id)}
            style={{ backgroundColor: pal.bg, color: pal.fg }}
            className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center rounded-xl p-3 text-center transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
          >
            <span className="mb-1 text-xs font-semibold leading-snug">{t.theme_label}</span>
            <span className="text-sm font-bold tabular-nums">
              {t.item_count} <span className="text-xs font-normal">({t.item_share_pct}%)</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
