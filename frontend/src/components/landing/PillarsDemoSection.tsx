import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { CheckCircle2, MousePointer2, RotateCcw } from "lucide-react";
import { PILLARS_SAMPLE } from "@/data/landingSample";

function SyncCounter897({ start, instant }: { start: boolean; instant: boolean }) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (instant) {
      el.textContent = "897";
      return;
    }
    if (!start) {
      el.textContent = "0";
      return;
    }
    let rafId = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 850);
      el.textContent = String(Math.round(897 * (1 - Math.pow(1 - p, 3))));
      if (p < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [start, instant]);
  return (
    <span ref={spanRef} className="tabular-nums">
      {instant ? 897 : 0}
    </span>
  );
}

/**
 * ⑤ Standards section ("Chuẩn mực doanh nghiệp"): 3 cards, each with a small
 * self-contained demonstration that runs once when >= 40% in view, plus Replay.
 */
export function PillarsDemoSection() {
  const rootRef = useRef<HTMLElement | null>(null);
  const inView = useInView(rootRef, { once: true, amount: 0.4 });
  const reducedMotion = Boolean(useReducedMotion());

  const [step, setStep] = useState<number>(reducedMotion ? 2 : 0);
  const [runId, setRunId] = useState<number>(0);

  useEffect(() => {
    if (reducedMotion) {
      setStep(2);
      return;
    }
    if (!inView && runId === 0) return;

    setStep(0);
    const t1 = window.setTimeout(() => setStep(1), 650);
    const t2 = window.setTimeout(() => setStep(2), 1450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [inView, runId, reducedMotion]);

  const active = reducedMotion || inView || runId > 0;
  const done = reducedMotion || step >= 2;

  return (
    <section
      id="pillars-section"
      ref={rootRef}
      className="relative mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:py-20"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
          Chuẩn mực doanh nghiệp.
        </h2>

        <button
          type="button"
          onClick={() => setRunId((n) => n + 1)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-400/40 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Xem lại
        </button>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Card 1: Truy vết nguyên văn */}
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-white/10 bg-[#070B09] p-6">
          <div>
            <h3 className="text-xl font-medium text-white">Truy vết nguyên văn</h3>
            <p className="mt-2 text-[15px] text-zinc-300">
              Bấm vào con số tổng hợp để mở ngay câu phản hồi gốc.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B120F] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">Phản ánh chậm giao hàng</span>
              <span className="relative inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-sm font-bold text-emerald-200 tabular-nums">
                {PILLARS_SAMPLE.trace.count}
                {!reducedMotion && step === 1 && (
                  <MousePointer2 className="h-3.5 w-3.5 text-white" />
                )}
              </span>
            </div>

            {done && (
              <motion.p
                initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="rounded-lg border border-white/10 bg-[#070B09] p-3.5 text-[15px] leading-relaxed text-zinc-100"
              >
                “{PILLARS_SAMPLE.trace.prefix}
                <mark className="rounded bg-amber-400/30 px-1.5 py-0.5 font-semibold text-amber-200">
                  {PILLARS_SAMPLE.trace.highlight}
                </mark>
                {PILLARS_SAMPLE.trace.suffix}”
              </motion.p>
            )}
          </div>
        </div>

        {/* Card 2: Đếm số liệu chính xác */}
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-white/10 bg-[#070B09] p-6">
          <div>
            <h3 className="text-xl font-medium text-white">Đếm số liệu chính xác</h3>
            <p className="mt-2 text-[15px] text-zinc-300">
              Mọi con số đều đếm trực tiếp từ dữ liệu, không do AI tự ước lượng.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B120F] p-4">
            <div className="grid grid-cols-3 gap-2">
              {PILLARS_SAMPLE.counting.surfaces.map((name) => (
                <div
                  key={name}
                  className="rounded-lg border border-white/10 bg-[#070B09] p-2.5 text-center"
                >
                  <div className="text-xs text-zinc-400">{name}</div>
                  <div className="mt-1 text-lg font-bold text-white tabular-nums">
                    <SyncCounter897 start={active} instant={reducedMotion} />
                  </div>
                </div>
              ))}
            </div>

            {done && (
              <motion.div
                initial={reducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
                animate={reducedMotion ? undefined : { opacity: 1, scale: 1 }}
                transition={{ duration: 0.28 }}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 py-2 text-xs font-semibold text-emerald-200"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {PILLARS_SAMPLE.counting.badge}
              </motion.div>
            )}
          </div>
        </div>

        {/* Card 3: Bảo mật nội bộ */}
        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-white/10 bg-[#070B09] p-6">
          <div>
            <h3 className="text-xl font-medium text-white">Bảo mật nội bộ</h3>
            <p className="mt-2 text-[15px] text-zinc-300">
              Vận hành tại chỗ và tự động ẩn thông tin liên hệ cá nhân.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-[#0B120F] p-4">
            <div className="rounded-lg border border-white/10 bg-[#070B09] p-3.5 font-mono text-[15px] text-zinc-100">
              {done ? PILLARS_SAMPLE.privacy.masked : PILLARS_SAMPLE.privacy.raw}
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {PILLARS_SAMPLE.privacy.label}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
