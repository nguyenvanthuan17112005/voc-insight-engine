import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { RotateCcw } from "lucide-react";
import {
  PROBLEM_SCATTER_ITEMS,
  PROBLEM_SUMMARY_CARDS,
} from "@/data/landingSample";

const CHANNELS = ["Email", "Khảo sát", "Phiếu hỗ trợ"] as const;

type Phase = 0 | 1 | 2 | 3 | 4;

/**
 * ② Problem section: "Tín hiệu rủi ro không biến mất. Chúng chỉ nằm rải rác."
 * Plays once when >= 40% in view (~3.4s). Renders 3 summary cards ABOVE the collapsed
 * channel columns in final state so the full section fits inside 1440x900 cleanly.
 */
export function ProblemScatterStage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(containerRef, { once: true, amount: 0.4 });
  const reducedMotion = Boolean(useReducedMotion());

  const [phase, setPhase] = useState<Phase>(reducedMotion ? 4 : 0);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      setPhase(4);
      return;
    }
    if (!inView && runId === 0) return;

    setPhase(0);
    const t1 = window.setTimeout(() => setPhase(1), 600);
    const t2 = window.setTimeout(() => setPhase(2), 1450);
    const t3 = window.setTimeout(() => setPhase(3), 2300);
    const t4 = window.setTimeout(() => setPhase(4), 3150);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [inView, runId, reducedMotion]);

  const showAbbHighlight = phase === 1;
  const showBaldorHighlight = phase === 3;
  const showSummary = phase >= 2;
  const isFinal = phase === 4;

  const badgeClass = (tone: "negative" | "mixed" | "positive") => {
    if (tone === "negative") return "bg-rose-500/20 text-rose-200 border border-rose-400/40";
    if (tone === "mixed") return "bg-amber-500/20 text-amber-200 border border-amber-400/40";
    return "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40";
  };

  return (
    <div ref={containerRef} className="mt-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] font-medium text-zinc-200">
          {phase === 0 && "Phản hồi nằm rời rạc ở Email, Khảo sát và Phiếu hỗ trợ (Ví dụ minh hoạ)."}
          {phase === 1 && "Phát hiện nhiều phản ánh cùng nhắc tới ABB-ACH580 quá dòng ở cả 3 kênh."}
          {phase === 2 && "Gom thành một tín hiệu: ABB-ACH580 · 8 ưu tiên · 40 phản ánh."}
          {phase === 3 && "Tiếp tục gom nhóm sự cố giao hàng BALDOR-NEMA từ 3 kênh."}
          {phase === 4 && "Các sự cố lặp lại từ nhiều kênh được gom thành 3 tín hiệu ưu tiên rõ ràng."}
        </p>

        <button
          type="button"
          onClick={() => setRunId((n) => n + 1)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-400/40 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Xem lại
        </button>
      </div>

      <div className="relative rounded-2xl border border-white/10 bg-[#070B09] p-4 sm:p-5">
        {/* Summary coalesced cards placed cleanly at top so 1440x900 never clips them */}
        {showSummary && (
          <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {PROBLEM_SUMMARY_CARDS.map((card, idx) => {
              const visible =
                reducedMotion ||
                phase === 4 ||
                (idx === 0 && phase >= 2) ||
                (idx === 1 && phase >= 3);

              if (!visible) return <div key={card.id} className="hidden md:block" />;

              return (
                <motion.div
                  key={card.id}
                  initial={reducedMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }}
                  animate={reducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-2xl border border-emerald-400/35 bg-[#0D1612] p-4 shadow-[0_14px_36px_rgba(0,0,0,0.55)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-emerald-300">
                      {card.code}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${badgeClass(
                        card.badgeTone
                      )}`}
                    >
                      {card.badge}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-zinc-100">
                    {card.summary}
                  </p>
                  <div className="mt-2 text-xs text-zinc-400">{card.note}</div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* 3 scattered channel columns: compact in final state, unrelated cards dimmed yet >= 3:1 readable */}
        <div
          className={`grid grid-cols-1 gap-3.5 transition-all duration-500 md:grid-cols-3 ${
            isFinal ? "max-h-[168px] overflow-hidden" : ""
          }`}
        >
          {CHANNELS.map((channel) => {
            const cards = PROBLEM_SCATTER_ITEMS.filter((c) => c.channel === channel);
            return (
              <div
                key={channel}
                className="rounded-xl border border-white/10 bg-[#0B110E] p-3"
              >
                <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-1.5">
                  <span className="text-sm font-semibold text-white">{channel}</span>
                  <span className="text-xs text-zinc-400 tabular-nums">
                    {cards.length} mẫu
                  </span>
                </div>

                <div className="space-y-2">
                  {cards.map((card) => {
                    const isAbb = card.group === "abb";
                    const isBaldor = card.group === "baldor";
                    const highlightedAbb = isAbb && showAbbHighlight;
                    const highlightedBaldor = isBaldor && showBaldorHighlight;
                    const isDimmedOther = isFinal && card.group === "other";

                    return (
                      <motion.div
                        key={card.id}
                        animate={
                          reducedMotion
                            ? undefined
                            : {
                                rotate: highlightedAbb || highlightedBaldor || isFinal ? 0 : card.tiltDeg,
                                scale: highlightedAbb || highlightedBaldor ? 1.02 : 1,
                                opacity: isDimmedOther ? 0.62 : 1,
                              }
                        }
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        className={`rounded-lg border p-2.5 text-sm leading-snug ${
                          highlightedAbb
                            ? "border-rose-400 bg-rose-500/15 text-white"
                            : highlightedBaldor
                            ? "border-amber-400 bg-amber-500/15 text-white"
                            : isDimmedOther
                            ? "border-white/10 bg-[#0F1512] text-zinc-300"
                            : "border-white/10 bg-[#101714] text-zinc-100"
                        }`}
                      >
                        {(highlightedAbb || highlightedBaldor) && (
                          <div className="mb-1 inline-block rounded bg-rose-500/25 px-2 py-0.5 text-xs font-semibold text-rose-200">
                            cùng một sự cố
                          </div>
                        )}
                        <p>{card.text}</p>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
