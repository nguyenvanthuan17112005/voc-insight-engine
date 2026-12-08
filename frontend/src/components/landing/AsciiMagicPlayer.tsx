import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { play } from "ascii-magic-art/runtime/player.js";

export function AsciiMagicPlayer({
  piece,
  look = "original",
  fontSize = 11,
  className = "",
  speed = 1,
}: {
  piece: any;
  look?: string;
  fontSize?: number;
  className?: string;
  speed?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = preRef.current;
    if (!el || !piece) return;

    if (reducedMotion || !inView) {
      // Render a single static frame when reduced motion is enabled or off-screen
      const stopOnce = play(el, piece, {
        speed: 0,
        look: look === "original" ? {} : { look },
      });
      const raf = requestAnimationFrame(() => {
        stopOnce?.();
      });
      return () => {
        cancelAnimationFrame(raf);
        stopOnce?.();
        if ((el as any)._canvas) {
          (el as any)._canvas.remove();
          (el as any)._canvas = null;
        }
        el.style.display = "";
      };
    }

    const stop = play(el, piece, {
      speed,
      look: look === "original" ? {} : { look },
    });
    return () => {
      stop?.();
      if ((el as any)._canvas) {
        (el as any)._canvas.remove();
        (el as any)._canvas = null;
      }
      el.style.display = "";
    };
  }, [piece, look, speed, reducedMotion, inView]);

  return (
    <div ref={containerRef} className={`overflow-hidden ${className}`}>
      <pre
        ref={preRef}
        style={{ fontSize: `${fontSize}px`, margin: 0 }}
        className="font-mono leading-none text-zinc-200"
      />
    </div>
  );
}
