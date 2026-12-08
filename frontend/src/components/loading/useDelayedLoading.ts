import { useEffect, useRef, useState } from "react";

/**
 * Chỉ hiện trạng thái đang tải sau `delayMs` (150ms) để tránh nhấp nháy khi mạng nhanh;
 * một khi đã hiện thì giữ tối thiểu `minVisibleMs` (300ms).
 */
export function useDelayedLoading(active: boolean, delayMs = 150, minVisibleMs = 300): boolean {
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    let showTimer: number | undefined;
    let hideTimer: number | undefined;

    if (active) {
      if (!visible) {
        showTimer = window.setTimeout(() => {
          shownAtRef.current = performance.now();
          setVisible(true);
        }, delayMs);
      }
    } else if (visible) {
      const elapsed = shownAtRef.current ? performance.now() - shownAtRef.current : minVisibleMs;
      const remaining = Math.max(0, minVisibleMs - elapsed);
      hideTimer = window.setTimeout(() => {
        shownAtRef.current = null;
        setVisible(false);
      }, remaining);
    }

    return () => {
      if (showTimer) window.clearTimeout(showTimer);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, [active, visible, delayMs, minVisibleMs]);

  return visible;
}
