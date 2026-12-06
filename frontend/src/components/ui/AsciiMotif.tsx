import React from "react";

export function AsciiSignalStrip({
  label,
  code,
  meta,
}: {
  label: string;
  code: string;
  meta?: string;
}) {
  return (
    <div className="bg-dither-subtle flex flex-wrap items-center justify-between gap-2 border border-zinc-900/20 bg-white/80 px-3.5 py-2 dark:border-zinc-800 dark:bg-[#111115]/90">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="select-none font-mono text-xs tracking-tighter text-zinc-900 dark:text-emerald-400"
        >
          ░▒▓█
        </span>
        <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-zinc-950 dark:text-zinc-100">
          {code}
        </span>
        <span className="text-xs text-zinc-600 dark:text-zinc-400">// {label}</span>
      </div>
      {meta && (
        <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
          {meta}
        </span>
      )}
    </div>
  );
}

export function AsciiEmptyState({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="bg-dither-subtle flex flex-col items-center justify-center gap-2 border border-dashed border-zinc-900/25 px-4 py-10 text-center dark:border-zinc-700">
      <pre
        aria-hidden="true"
        className="select-none font-mono text-[11px] leading-tight text-zinc-500 dark:text-emerald-500/80"
      >{`+-----------------------+
| ░░▒▒▓▓  NO DATA  ▓▓▒▒░░ |
+-----------------------+`}</pre>
      <div className="font-display text-sm font-bold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
        {title}
      </div>
      <p className="max-w-md text-xs text-zinc-600 dark:text-zinc-400">{subtitle}</p>
    </div>
  );
}
