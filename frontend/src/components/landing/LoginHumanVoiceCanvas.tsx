import React, { useEffect, useRef } from "react";

const ASCII_RAMP = " .:-=+*#%@";

function silhouetteDensity(nx: number, ny: number): number {
  const hdx = (nx - 0.5) / 0.14;
  const hdy = (ny - 0.34) / 0.15;
  const head = Math.max(0, 1 - Math.sqrt(hdx * hdx + hdy * hdy));

  const neckX = Math.abs(nx - 0.5) / 0.06;
  const neck = ny > 0.45 && ny < 0.57 ? Math.max(0, 1 - neckX) * 0.82 : 0;

  const sdx = (nx - 0.5) / 0.34;
  const sdy = (ny - 0.86) / 0.32;
  const shoulders = ny >= 0.51 ? Math.max(0, 1 - Math.sqrt(sdx * sdx + sdy * sdy)) : 0;

  return Math.min(1, Math.max(head, neck, shoulders));
}

export function LoginHumanVoiceCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let frame = 0;
    let rafId = 0;

    const particles = Array.from({ length: 64 }, (_, i) => ({
      x: ((i * 137.5) % 100) / 100,
      y: ((i * 71.3) % 100) / 100,
      speed: 0.0003 + (i % 5) * 0.0001,
      size: 1.5 + (i % 3) * 0.5,
    }));

    const render = () => {
      if (!reducedMotion) frame += 1;
      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle = "#040406";
      ctx.fillRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.48, w * 0.52);
      glow.addColorStop(0, "rgba(16, 185, 129, 0.16)");
      glow.addColorStop(0.6, "rgba(15, 23, 42, 0.14)");
      glow.addColorStop(1, "rgba(4, 4, 6, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Subtle data particles
      for (const p of particles) {
        const px = ((p.x + frame * p.speed) % 1) * w;
        const py = p.y * h + Math.sin(frame * 0.015 + p.x * 8) * 5;
        ctx.fillStyle = "rgba(161, 161, 170, 0.28)";
        ctx.fillRect(px, py, p.size, p.size);
      }

      // Abstract Human Voice Silhouette in ASCII Typography
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.textBaseline = "top";
      for (let y = 24; y < h - 24; y += 12) {
        for (let x = 24; x < w - 24; x += 9) {
          const d = silhouetteDensity(x / w, y / h);
          const wave = Math.sin((y / h) * 14 - frame * 0.028) * 0.08;
          const val = Math.min(1, d + (d > 0.1 ? wave : 0));
          if (val < 0.15) continue;

          const ch = ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor(val * ASCII_RAMP.length))];
          ctx.fillStyle = val > 0.55 ? "#34D399" : y / h < 0.46 ? "#A7F3D0" : "rgba(228,228,231,0.68)";
          ctx.fillText(ch, x, y);
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={620}
      height={520}
      aria-label="Minh họa hình tượng con người bằng ASCII Typography"
      className="h-full w-full object-contain"
    />
  );
}
