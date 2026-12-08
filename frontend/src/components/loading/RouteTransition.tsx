import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface RouteTransitionProps {
  routeKey: string;
  targetLabel?: string;
  children: React.ReactNode;
}

/**
 * Hiệu ứng chuyển trang công khai khi chunk đã tải:
 * dải sóng màu dày >= 120px có mép hình sóng quét qua màn hình trong <= 450ms,
 * KHÔNG che đen màn hình và KHÔNG hiện loader.
 * Tôn trọng `prefers-reduced-motion` (chuyển tức thì).
 */
export function RouteTransition({ routeKey, children }: RouteTransitionProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const [sweeping, setSweeping] = useState(false);
  const prevKeyRef = useRef(routeKey);

  useEffect(() => {
    if (prevKeyRef.current === routeKey) return;
    prevKeyRef.current = routeKey;
    if (reducedMotion) {
      setSweeping(false);
      return;
    }
    setSweeping(true);
    const tDone = window.setTimeout(() => setSweeping(false), 430);
    return () => window.clearTimeout(tDone);
  }, [routeKey, reducedMotion]);

  return (
    <div className="relative">
      {children}

      {!reducedMotion && sweeping && (
        <motion.div
          key={`wave-band-${routeKey}`}
          aria-hidden="true"
          initial={{ x: "-180px", opacity: 0.95 }}
          animate={{ x: "calc(100vw + 180px)", opacity: 0.9 }}
          transition={{ duration: 0.42, ease: EASE }}
          className="pointer-events-none fixed inset-y-0 left-0 z-[70] w-[180px]"
        >
          <svg
            viewBox="0 0 180 1000"
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            <defs>
              <linearGradient id="vocRouteWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="rgba(16,185,129,0)" />
                <stop offset="55%" stopColor="rgba(16,185,129,0.28)" />
                <stop offset="100%" stopColor="rgba(52,211,153,0.5)" />
              </linearGradient>
            </defs>
            <path
              d="M0,0 L126,0 Q176,250 126,500 T126,1000 L0,1000 Z"
              fill="url(#vocRouteWaveGrad)"
            />
            <path
              d="M126,0 Q176,250 126,500 T126,1000"
              fill="none"
              stroke="#34D399"
              strokeWidth="4"
            />
          </svg>
        </motion.div>
      )}
    </div>
  );
}
