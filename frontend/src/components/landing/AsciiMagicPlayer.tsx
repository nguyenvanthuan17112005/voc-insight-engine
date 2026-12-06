import React, { useEffect, useRef } from "react";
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
  const preRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    const el = preRef.current;
    if (!el || !piece) return;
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
  }, [piece, look, speed]);

  return (
    <div className={`overflow-hidden ${className}`}>
      <pre
        ref={preRef}
        style={{ fontSize: `${fontSize}px`, margin: 0 }}
        className="font-mono leading-none text-zinc-200"
      />
    </div>
  );
}
