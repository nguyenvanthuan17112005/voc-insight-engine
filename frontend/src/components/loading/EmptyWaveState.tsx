import { useReducedMotion } from "motion/react";

export function EmptyWaveState({
  title,
  hint,
  className = "",
}: {
  title: string;
  hint?: string;
  className?: string;
}) {
  const reducedMotion = Boolean(useReducedMotion());
  return (
    <div className={`flex flex-col items-center justify-center px-4 py-10 text-center ${className}`}>
      <svg
        width="120"
        height="28"
        viewBox="0 0 120 28"
        fill="none"
        aria-hidden="true"
        className={`mb-3 text-emerald-500/70 ${reducedMotion ? "" : "voc-empty-wave-once"}`}
      >
        <path
          d="M2 14 Q20 6 38 14 T74 14 T118 14"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <p className="text-sm font-medium text-slate-700 dark:text-zinc-200">{title}</p>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{hint}</p>}
    </div>
  );
}
