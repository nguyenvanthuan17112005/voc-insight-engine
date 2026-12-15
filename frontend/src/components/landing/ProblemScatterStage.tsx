import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { RotateCcw } from "lucide-react";
import { PROBLEM_SCATTER_ITEMS, PROBLEM_SUMMARY_CARDS } from "@/data/landingSample";
import { PUB_EASE } from "./GridShell";

const COLUMNS: ("Email" | "Khảo sát" | "Phiếu hỗ trợ")[] = [
  "Email",
  "Khảo sát",
  "Phiếu hỗ trợ",
];

export function ProblemScatterStage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(rootRef, { once: true, amount: 0.25 });
  const reducedMotion = Boolean(useReducedMotion());

  const [phase, setPhase] = useState<"scattered" | "converged">(
    reducedMotion ? "converged" : "scattered"
  );
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      setPhase("converged");
      return;
    }
    if (!inView && runId === 0) return;

    setPhase("scattered");
    const timer = window.setTimeout(() => {
      setPhase("converged");
    }, 850);
    return () => window.clearTimeout(timer);
  }, [inView, runId, reducedMotion]);

  const isConverged = reducedMotion || phase === "converged";

  return (
    <div
      ref={rootRef}
      className="mt-10 w-full rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface-2)] p-5 sm:p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-base font-medium text-[var(--pub-text)]">
          {isConverged
            ? "Gom thành một tín hiệu: Biến tần · Phản ánh về sản phẩm / thiết bị."
            : "Phản hồi nằm rời rạc ở nhiều kênh và thời điểm khác nhau…"}
        </p>

        {!reducedMotion && (
          <button
            type="button"
            onClick={() => setRunId((n) => n + 1)}
            aria-label="Xem lại minh họa gom tín hiệu"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--pub-text)] transition duration-150 hover:bg-[var(--pub-surface-2)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Xem lại
          </button>
        )}
      </div>

      {/* 3 Converged Summary Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        {PROBLEM_SUMMARY_CARDS.map((card, i) => (
          <motion.div
            key={card.id}
            initial={false}
            animate={isConverged ? { opacity: 1, y: 0 } : { opacity: 1, y: 4 }}
            transition={{ duration: 0.3, delay: i * 0.06, ease: PUB_EASE }}
            className="rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-[var(--pub-text)]">
                {card.code}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--pub-border)] bg-[var(--pub-surface-2)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--pub-text)]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      card.badgeTone === "negative"
                        ? "var(--pub-negative)"
                        : card.badgeTone === "mixed"
                          ? "var(--pub-priority)"
                          : "var(--pub-positive)",
                  }}
                />
                {card.badge}
              </span>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--pub-text-secondary)]">
              {card.summary}
            </p>
            <div className="mt-3 text-[13px] font-medium text-[var(--pub-accent)]">
              {card.note}
            </div>
          </motion.div>
        ))}
      </div>

      {/* 3 Channel Columns */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {COLUMNS.map((colName) => {
          const items = PROBLEM_SCATTER_ITEMS.filter((it) => it.channel === colName);
          return (
            <div
              key={colName}
              className="rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)] p-4"
            >
              <div className="mb-3 flex items-center justify-between border-b border-[var(--pub-border)] pb-2 text-[13px]">
                <span className="font-display font-semibold text-[var(--pub-text)]">
                  {colName}
                </span>
                <span className="text-[var(--pub-text-secondary)]">Minh họa</span>
              </div>
              <div className="space-y-2.5">
                {items.map((item) => {
                  const isInverter = item.group === "inverter";
                  return (
                    <motion.div
                      key={item.id}
                      animate={
                        reducedMotion
                          ? undefined
                          : isConverged
                            ? { rotate: 0, x: 0, y: 0 }
                            : { rotate: item.tiltDeg, x: item.tiltDeg * 2, y: 2 }
                      }
                      transition={{ duration: 0.35, ease: PUB_EASE }}
                      style={
                        isConverged && isInverter
                          ? { borderColor: "var(--pub-negative)" }
                          : undefined
                      }
                      className={`rounded-lg border p-3 text-sm leading-relaxed ${
                        isConverged && isInverter
                          ? "bg-[var(--pub-surface)] text-[var(--pub-text)]"
                          : "border-[var(--pub-border)] bg-[var(--pub-surface-2)] text-[var(--pub-text-secondary)]"
                      }`}
                    >
                      {item.text}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
