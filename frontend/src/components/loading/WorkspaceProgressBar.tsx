import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useDelayedLoading } from "./useDelayedLoading";

export function WorkspaceProgressBar({ loading }: { loading: boolean }) {
  const visible = useDelayedLoading(loading, 150, 300);
  const reducedMotion = Boolean(useReducedMotion());
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (!loading && visible) {
      setFinishing(true);
      const t = window.setTimeout(() => setFinishing(false), 150);
      return () => window.clearTimeout(t);
    }
    setFinishing(false);
  }, [loading, visible]);

  if (!visible && !finishing) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Đang tải dữ liệu không gian làm việc"
      className={`pointer-events-none relative h-[2px] w-full overflow-hidden bg-emerald-500/15 transition-opacity duration-150 ${
        finishing ? "opacity-0" : "opacity-100"
      }`}
    >
      <div
        className={`h-full bg-emerald-500 ${
          reducedMotion
            ? "w-full"
            : finishing
              ? "w-full transition-transform duration-150"
              : "voc-progress-wave w-1/3"
        }`}
      />
    </div>
  );
}
