import React from "react";

interface ChatAnswerContentProps {
  text: string;
  onInspectRecord?: (recordId: string) => void | Promise<void>;
}

const TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[A-Za-z0-9_-]{3,}\])/g;

function renderInlineTokens(line: string, onInspectRecord?: (id: string) => void | Promise<void>) {
  return line.split(TOKEN_RE).map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-950 dark:text-zinc-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[12px] font-medium text-emerald-900 dark:bg-zinc-800 dark:text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("[") && part.endsWith("]")) {
      const id = part.slice(1, -1);
      if (onInspectRecord) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onInspectRecord(id)}
            aria-label={`Xem phản hồi ${id}`}
            className="mx-0.5 inline-flex cursor-pointer items-center rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/70 dark:focus-visible:ring-emerald-400"
          >
            {id}
          </button>
        );
      }
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          {id}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const BULLET_RE = /^\s*(?:[-*•])\s+(.*)$/;

export function ChatAnswerContent({ text, onInspectRecord }: ChatAnswerContentProps) {
  const lines = String(text || "").split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (keyPrefix: string) => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="list-disc space-y-1 pl-5">
        {bullets.map((b, i) => (
          <li key={i}>{renderInlineTokens(b, onInspectRecord)}</li>
        ))}
      </ul>
    );
    bullets = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    const bulletMatch = rawLine.match(BULLET_RE);
    if (bulletMatch) {
      bullets.push(bulletMatch[1]);
      return;
    }
    flushBullets(`b-${idx}`);
    if (!trimmed) {
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInlineTokens(rawLine, onInspectRecord)}
      </p>
    );
  });
  flushBullets("b-end");

  return (
    <div className="space-y-2 text-[14px] leading-relaxed text-slate-800 dark:text-zinc-100">
      {blocks}
    </div>
  );
}
