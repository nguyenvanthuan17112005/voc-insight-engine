import React from "react";

export function HighlightSpan({ text, span }: { text: string; span?: string }) {
  if (!text) return <span className="italic text-slate-400">(Không có văn bản)</span>;
  if (!span) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(span.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="voc-highlight-sweep inline rounded bg-amber-200/80 px-0.5 font-medium text-slate-900 dark:bg-amber-400/30 dark:text-amber-100">
        {text.slice(idx, idx + span.length)}
      </mark>
      {text.slice(idx + span.length)}
    </>
  );
}
