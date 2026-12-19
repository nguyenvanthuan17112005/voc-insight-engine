import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { formatCount } from "@/locales/vi-VN";

export const WS_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function AnimatedNumber({
  value,
  format = formatCount,
  durationMs = 600,
}: {
  value: number;
  format?: (n: number) => string;
  durationMs?: number;
}) {
  const reducedMotion = Boolean(useReducedMotion());
  const target = Math.round(Number.isFinite(value) ? value : 0);
  const [display, setDisplay] = useState<number>(() => (reducedMotion ? target : 0));
  const prevTargetRef = useRef<number>(reducedMotion ? target : 0);

  useEffect(() => {
    if (reducedMotion) {
      prevTargetRef.current = target;
      setDisplay(target);
      return;
    }

    const from = prevTargetRef.current;
    if (from === target) return;

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const p = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - p, 5);
      // Always round to an integer on every frame so vi-VN never renders decimal commas
      setDisplay(Math.round(from + (target - from) * eased));
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevTargetRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, reducedMotion]);

  const rounded = Math.round(reducedMotion ? target : display);
  return <span className="tabular-nums">{format(rounded)}</span>;
}

export function WorkspacePageShell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reducedMotion = Boolean(useReducedMotion());
  return (
    <motion.div
      initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
      animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: WS_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
