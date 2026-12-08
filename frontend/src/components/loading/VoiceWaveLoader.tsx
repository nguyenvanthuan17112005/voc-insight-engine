import { useReducedMotion } from "motion/react";

export type VoiceWaveSize = "sm" | "md" | "lg";

interface VoiceWaveLoaderProps {
  size?: VoiceWaveSize;
  label?: string;
  done?: boolean;
  announce?: boolean;
  className?: string;
}

const SIZE_MAP: Record<VoiceWaveSize, { barW: number; barH: number; gap: number; logo: number }> = {
  sm: { barW: 2, barH: 14, gap: 1.5, logo: 0 },
  md: { barW: 4, barH: 22, gap: 3, logo: 28 },
  lg: { barW: 6, barH: 40, gap: 5, logo: 48 },
};

const SETTLED_HEIGHTS = [0.45, 0.8, 0.6, 0.95, 0.5];

export function VoiceWaveLoader({
  size = "md",
  label = "Đang tải…",
  done = false,
  announce = false,
  className = "",
}: VoiceWaveLoaderProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const cfg = SIZE_MAP[size];

  return (
    <span
      role={announce ? "status" : undefined}
      aria-live={announce ? "polite" : undefined}
      className={`inline-flex flex-col items-center justify-center gap-2 ${className}`}
    >
      {cfg.logo > 0 && (
        <span
          style={{ width: cfg.logo, height: cfg.logo }}
          className="inline-flex items-center justify-center rounded-xl bg-emerald-600 font-display text-xs font-bold tracking-tight text-white shadow-xs dark:bg-emerald-500 dark:text-zinc-950"
        >
          SN
        </span>
      )}

      <span
        aria-hidden="true"
        style={{ height: cfg.barH, gap: cfg.gap }}
        className="inline-flex items-end justify-center"
      >
        {SETTLED_HEIGHTS.map((settledScale, idx) => (
          <span
            key={idx}
            style={{
              width: cfg.barW,
              height: cfg.barH,
              transform: done || reducedMotion ? `scaleY(${settledScale})` : undefined,
              animationDelay: !done && !reducedMotion ? `${idx * 90}ms` : undefined,
            }}
            className={`origin-bottom rounded-full bg-emerald-500 transition-transform duration-200 ${
              !done && !reducedMotion ? "voc-wave-bar" : ""
            }`}
          />
        ))}
      </span>

      {size === "sm" ? (
        <span className="sr-only">{label}</span>
      ) : (
        <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">{label}</span>
      )}
    </span>
  );
}
