import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { CheckCircle2, Pause, Play } from "lucide-react";
import { HERO_FEEDBACKS, TOPIC_BASE_COUNTS } from "@/data/landingSample";
import { SENTIMENT_COLORS } from "@/lib/sentimentTokens";

const STEPS = [
  "1. Tiếng nói đến",
  "2. Che thông tin",
  "3. AI gắn nhãn",
  "4. Cộng số chủ đề",
  "5. Đã kiểm duyệt",
] as const;

const TONE_STYLE: Record<string, string> = {
  negative: "border-rose-400/35 bg-rose-500/15 text-rose-200",
  mixed: "border-amber-400/35 bg-amber-500/15 text-amber-200",
  positive: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
  neutral: "border-zinc-500/35 bg-zinc-500/15 text-zinc-200",
};

const BAR_COLOR: Record<string, string> = {
  negative: SENTIMENT_COLORS.negative,
  mixed: SENTIMENT_COLORS.mixed,
  positive: SENTIMENT_COLORS.positive,
  neutral: SENTIMENT_COLORS.neutral,
};

/**
 * ① Hero story stage: shows one real customer feedback flowing through 5 transparent steps
 * alongside the 6-topic integer bar chart. Loops across 3 real samples, pauses off-screen or on user toggle.
 */
export function VocStoryStage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(rootRef, { amount: 0.2 });
  const reducedMotion = Boolean(useReducedMotion());

  const [paused, setPaused] = useState(false);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState<number>(reducedMotion ? 4 : 0);
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === "undefined" || !document.hidden
  );

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setStepIdx(4);
      return;
    }
    if (paused || !inView || !tabVisible) return;

    const delay = stepIdx === 4 ? 1900 : 1050;
    const timer = window.setTimeout(() => {
      if (stepIdx < 4) {
        setStepIdx((s) => s + 1);
      } else {
        setSampleIdx((i) => (i + 1) % HERO_FEEDBACKS.length);
        setStepIdx(0);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [reducedMotion, paused, inView, tabVisible, stepIdx]);

  const item = HERO_FEEDBACKS[sampleIdx];
  const isMasked = reducedMotion || stepIdx >= 1;
  const isTagged = reducedMotion || stepIdx >= 2;
  const isCounted = reducedMotion || stepIdx >= 3;
  const isApproved = reducedMotion || stepIdx >= 4;

  const maxCount = Math.max(...TOPIC_BASE_COUNTS.map((t) => t.count)) + 2;

  const renderBodyText = () => {
    const idx = item.rawSuffix.indexOf(item.evidenceSpan);
    if (!isTagged || idx === -1) {
      return <span>{item.rawSuffix}</span>;
    }
    const before = item.rawSuffix.slice(0, idx);
    const after = item.rawSuffix.slice(idx + item.evidenceSpan.length);
    return (
      <>
        <span>{before}</span>
        <mark className="rounded bg-amber-400/25 px-1.5 py-0.5 font-medium text-amber-200 ring-1 ring-amber-400/40">
          {item.evidenceSpan}
        </mark>
        <span>{after}</span>
      </>
    );
  };

  return (
    <div
      ref={rootRef}
      className="w-full rounded-2xl border border-white/15 bg-[#070B09]/95 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:p-6"
    >
      {/* Top 5-step progress bar + Pause control */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-1.5" role="list" aria-label="5 bước xử lý tiếng nói">
          {STEPS.map((label, idx) => {
            const active = idx === stepIdx;
            const done = idx < stepIdx || reducedMotion;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setStepIdx(idx);
                  setPaused(true);
                }}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                    : done
                    ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-300/80"
                    : "border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {!reducedMotion && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Tiếp tục" : "Tạm dừng"}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-400/40 hover:text-white"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? "Tiếp tục" : "Tạm dừng"}
          </button>
        )}
      </div>

      {/* Main split: Live feedback card (left) + 6-topic chart (right) */}
      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12">
        {/* Feedback card */}
        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B120F] p-4 md:col-span-7 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300">
                {item.channel} · {item.id}
              </span>
              <span className="font-mono text-xs font-semibold text-emerald-300">
                {item.deviceCode}
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.p
                key={item.id}
                initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
                className="mt-4 text-[15px] leading-relaxed text-zinc-100 sm:text-base"
              >
                <span>{item.rawPrefix}</span>
                <span
                  className={
                    isMasked
                      ? "rounded bg-zinc-700/80 px-1.5 py-0.5 font-mono text-sm tracking-wider text-zinc-300"
                      : "rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-200"
                  }
                >
                  {isMasked ? "███████████" : item.piiName}
                </span>
                <span> · </span>
                <span
                  className={
                    isMasked
                      ? "rounded bg-zinc-700/80 px-1.5 py-0.5 font-mono text-sm tracking-wider text-zinc-300"
                      : "rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-sm text-rose-200"
                  }
                >
                  {isMasked ? "████████████" : item.piiPhone}
                </span>
                {renderBodyText()}
              </motion.p>
            </AnimatePresence>

            {/* Step 3: AI topic / sentiment / priority chips */}
            <div className="mt-4 flex min-h-[34px] flex-wrap items-center gap-2">
              {isTagged ? (
                <>
                  <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
                    Chủ đề: {item.theme}
                  </span>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      TONE_STYLE[item.sentimentTone]
                    }`}
                  >
                    {item.sentiment}
                  </span>
                  {item.priority && (
                    <span className="rounded-full border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-200">
                      Cần ưu tiên
                    </span>
                  )}
                </>
              ) : (
                <span className="text-xs text-zinc-400">
                  {isMasked
                    ? "Đã che thông tin cá nhân trước khi phân loại..."
                    : "Đang tiếp nhận phản hồi nguyên văn..."}
                </span>
              )}
            </div>
          </div>

          {/* Step 5: Verified stamp */}
          <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3">
            <span className="text-xs text-zinc-400">
              Mẫu {sampleIdx + 1}/{HERO_FEEDBACKS.length}
            </span>
            {isApproved ? (
              <motion.div
                initial={reducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
                animate={reducedMotion ? undefined : { opacity: 1, scale: 1 }}
                transition={{ duration: 0.25 }}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                Đã kiểm duyệt · có trích nguồn gốc
              </motion.div>
            ) : (
              <span className="text-xs text-zinc-500">Chờ kiểm duyệt & đối soát nguồn</span>
            )}
          </div>
        </div>

        {/* Right: 6-topic bar chart */}
        <div className="rounded-xl border border-white/10 bg-[#0B120F] p-4 md:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              6 nhóm chủ đề
            </span>
            <span className="text-xs text-zinc-400 tabular-nums">Số phản ánh</span>
          </div>

          <div className="mt-3.5 space-y-3">
            {TOPIC_BASE_COUNTS.map((topic, idx) => {
              const isTarget = idx === item.themeIndex && isCounted;
              const displayCount = topic.count + (isTarget ? 1 : 0);
              const pct = Math.round((displayCount / maxCount) * 100);
              return (
                <div key={topic.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`truncate pr-2 ${
                        isTarget ? "font-semibold text-emerald-200" : "text-zinc-300"
                      }`}
                    >
                      {topic.label}
                    </span>
                    <span className="flex items-center gap-1.5 font-mono font-semibold tabular-nums text-white">
                      {isTarget && (
                        <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-xs text-emerald-300">
                          +1
                        </span>
                      )}
                      {displayCount}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: BAR_COLOR[topic.tone] }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
