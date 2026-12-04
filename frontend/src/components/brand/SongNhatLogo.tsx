import React from "react";

export type SongNhatLogoVariant = "obsidian" | "emerald" | "minimal";

interface SongNhatMarkProps {
  size?: number;
  variant?: SongNhatLogoVariant;
  className?: string;
}

/**
 * Song Nhật — Architectural SN Monogram
 * Geometric S + N on a 32×32 optical grid with an emerald diagonal bridge.
 */
export function SongNhatMark({
  size = 36,
  variant = "obsidian",
  className = "",
}: SongNhatMarkProps) {
  const isMinimal = variant === "minimal";
  const isEmerald = variant === "emerald";

  const bgFill = isEmerald ? "#059669" : "#071A14";
  const bgStroke = isEmerald
    ? "rgba(255, 255, 255, 0.18)"
    : "rgba(52, 211, 153, 0.24)";

  const letterStroke = isMinimal ? "currentColor" : "#FFFFFF";
  const accentStroke = isEmerald
    ? "#A7F3D0"
    : isMinimal
      ? "#10B981"
      : "#34D399";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {!isMinimal && (
        <rect
          x="0.5"
          y="0.5"
          width="31"
          height="31"
          rx="8.5"
          fill={bgFill}
          stroke={bgStroke}
          strokeWidth="1"
        />
      )}

      {/* Sculpted Geometric S */}
      <path
        d="M 14.2 11.4 C 13.7 10.0 12.2 9.5 10.6 9.5 C 8.4 9.5 7.0 10.7 7.0 12.6 C 7.0 14.5 8.6 15.3 10.8 15.9 C 13.0 16.5 14.5 17.3 14.5 19.4 C 14.5 21.4 13.0 22.5 10.6 22.5 C 8.7 22.5 7.3 21.8 6.8 20.4"
        stroke={letterStroke}
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Emerald Diagonal Bridge of N */}
      <path
        d="M 17.6 9.5 L 25.0 22.5"
        stroke={accentStroke}
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Architectural Vertical Stems of N */}
      <path
        d="M 17.6 22.5 L 17.6 9.5 M 25.0 22.5 L 25.0 9.5"
        stroke={letterStroke}
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface SongNhatLogoProps {
  size?: number;
  variant?: SongNhatLogoVariant;
  tone?: "light" | "dark" | "auto";
  subtitle?: string;
  showBadge?: boolean;
  className?: string;
}

export function SongNhatLogo({
  size = 36,
  variant = "obsidian",
  tone = "auto",
  subtitle,
  showBadge = false,
  className = "",
}: SongNhatLogoProps) {
  const titleColor =
    tone === "dark"
      ? "text-white"
      : tone === "light"
        ? "text-slate-900"
        : "text-slate-900 dark:text-zinc-50";

  const subColor =
    tone === "dark"
      ? "text-zinc-400"
      : tone === "light"
        ? "text-slate-500"
        : "text-emerald-700 dark:text-emerald-400";

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <SongNhatMark size={size} variant={variant} />
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-2">
          <span
            className={`font-display text-[15px] font-semibold tracking-tight ${titleColor}`}
          >
            Song Nhật
          </span>
          {showBadge && (
            <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
              VoC
            </span>
          )}
        </div>
        {subtitle && (
          <div className={`truncate text-[11px] font-medium ${subColor}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
