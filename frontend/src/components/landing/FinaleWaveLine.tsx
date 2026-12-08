import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { RotateCcw } from "lucide-react";

function buildWavePath(calmness: number, phase: number): string {
  const points: string[] = [];
  const width = 640;
  const midY = 36;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const t = i / steps;
    const noisy =
      Math.sin(t * Math.PI * 12 + phase * 1.4) * 18 +
      Math.cos(t * Math.PI * 22 - phase) * 9;
    const steady = Math.sin(t * Math.PI * 4 + phase * 0.7) * 6;
    const y = midY + noisy * (1 - calmness) + steady * calmness;
    points.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join(" ");
}

/**
 * ⑥ Finale wave line: horizontal sound wave above heading that calms from noise
 * into a steady rhythm over 1.5s once >= 40% in view.
 */
export function FinaleWaveLine() {
  const ref = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reducedMotion = Boolean(useReducedMotion());

  const [runId, setRunId] = useState(0);

  useEffect(() => {
    const pathEl = pathRef.current;
    if (!pathEl) return;
    if (reducedMotion) {
      pathEl.setAttribute("d", buildWavePath(1, 0));
      return;
    }
    if (!inView && runId === 0) {
      pathEl.setAttribute("d", buildWavePath(0, 0));
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const duration = 1500;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const calmness = 1 - Math.pow(1 - p, 2);
      const phase = (now - start) * 0.004;
      pathEl.setAttribute("d", buildWavePath(calmness, phase));
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, runId, reducedMotion]);

  return (
    <div ref={ref} className="mx-auto mb-6 flex max-w-xl flex-col items-center gap-2">
      <svg
        viewBox="0 0 640 72"
        className="h-14 w-full"
        aria-hidden="true"
      >
        <path
          ref={pathRef}
          d={buildWavePath(reducedMotion ? 1 : 0, 0)}
          fill="none"
          stroke="#34D399"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      {!reducedMotion && (
        <button
          type="button"
          onClick={() => setRunId((n) => n + 1)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-400 transition-colors hover:border-emerald-400/35 hover:text-zinc-200"
        >
          <RotateCcw className="h-3 w-3" />
          Xem lại
        </button>
      )}
    </div>
  );
}
