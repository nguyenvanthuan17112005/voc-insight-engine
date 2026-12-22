import { SENTIMENT_COLORS } from "@/lib/sentimentTokens";
import { formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";

export type SentimentCounts = Partial<Record<"negative" | "mixed" | "neutral" | "positive", number>>;

/** One order and one colour per sentiment, everywhere on the page. */
export const SENTIMENT_PARTS = (["negative", "mixed", "neutral", "positive"] as const).map((key) => ({
  key,
  label: VI_WORKSPACE.charts.sentiments[key],
  color: SENTIMENT_COLORS[key],
}));

export function sentimentTotal(counts: SentimentCounts): number {
  return SENTIMENT_PARTS.reduce((sum, p) => sum + (counts[p.key] || 0), 0);
}

export function SentimentBar({ counts, className = "h-2.5" }: { counts: SentimentCounts; className?: string }) {
  const total = sentimentTotal(counts);
  const parts = SENTIMENT_PARTS.filter((p) => (counts[p.key] || 0) > 0);
  const describe = (p: (typeof SENTIMENT_PARTS)[number]) =>
    `${p.label}: ${formatNumberVi(counts[p.key] || 0)} (${Math.round(((counts[p.key] || 0) / total) * 100)}%)`;
  if (total === 0) return <div className={`w-full rounded bg-slate-100 dark:bg-zinc-800 ${className}`} />;
  return (
    <div role="img" aria-label={parts.map(describe).join(", ")} className={`ui-grow flex w-full gap-0.5 ${className}`}>
      {parts.map((p) => (
        <span
          key={p.key}
          title={describe(p)}
          className="h-full min-w-[3px] first:rounded-l last:rounded-r"
          style={{ flexGrow: counts[p.key] || 0, flexBasis: 0, backgroundColor: p.color }}
        />
      ))}
    </div>
  );
}
