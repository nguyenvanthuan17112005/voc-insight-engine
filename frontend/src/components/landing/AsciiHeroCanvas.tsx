import React, { useEffect, useRef, useState } from "react";

export type RenderMode = "ascii" | "dither" | "dots" | "binary" | "squares";

const MODES: Array<{ id: RenderMode; label: string }> = [
  { id: "ascii", label: "ASCII Typography" },
  { id: "dither", label: "Bayer Dither" },
  { id: "dots", label: "Halftone Dots" },
  { id: "binary", label: "Binary" },
  { id: "squares", label: "Pixel Grid" },
];

const RAW_FEEDBACK_LINES = [
  { text: "“Biến tần báo lỗi quá nhiệt khi chạy ca đêm, cần hỗ trợ gấp...”", y: 0.22, x: 0.04 },
  { text: "“Báo giá rõ ràng nhưng giao hàng kho Đồng Nai hơi chậm.”", y: 0.41, x: 0.06 },
  { text: "“Đội kỹ thuật hỗ trợ cân chỉnh đồng tâm rất nhiệt tình.”", y: 0.61, x: 0.04 },
  { text: "“Đề nghị kiểm tra lại tiến độ bảo hành đơn hàng quý 4.”", y: 0.80, x: 0.07 },
];

const INSIGHT_CALLOUTS = [
  {
    tag: "An toàn · Ưu tiên",
    span: "“quá nhiệt · dừng dây chuyền”",
    id: "REC_0842",
    color: "#F87171",
    x: 0.67,
    y: 0.23,
  },
  {
    tag: "Tiến độ giao hàng",
    span: "“giao kho Đồng Nai chậm”",
    id: "REC_0119",
    color: "#FBBF24",
    x: 0.69,
    y: 0.50,
  },
  {
    tag: "Hỗ trợ kỹ thuật",
    span: "“cân chỉnh đồng tâm nhiệt tình”",
    id: "REC_0405",
    color: "#34D399",
    x: 0.67,
    y: 0.77,
  },
];

const ASCII_RAMP = " .:-=+*#%@";

/**
 * Signed density of an abstract human head-and-shoulders silhouette centered at (0.5, 0.52).
 * Purely geometric & typographic — no machinery, no audio/microphone imagery.
 */
function humanSilhouetteDensity(nx: number, ny: number): number {
  // Head (centered at x=0.50, y=0.33)
  const hdx = (nx - 0.5) / 0.082;
  const hdy = (ny - 0.33) / 0.145;
  const headDist = Math.sqrt(hdx * hdx + hdy * hdy);
  const head = Math.max(0, 1 - headDist);

  // Neck
  const neckX = Math.abs(nx - 0.5) / 0.036;
  const neckY = ny > 0.44 && ny < 0.56 ? 1 : 0;
  const neck = neckY ? Math.max(0, 1 - neckX) * 0.85 : 0;

  // Shoulders / Torso arc (centered at x=0.50, y=0.84)
  const sdx = (nx - 0.5) / 0.21;
  const sdy = (ny - 0.84) / 0.31;
  const shDist = Math.sqrt(sdx * sdx + sdy * sdy);
  const shoulders = ny >= 0.50 ? Math.max(0, 1 - shDist) : 0;

  return Math.min(1, Math.max(head, neck, shoulders));
}

export function AsciiHeroCanvas({
  mode,
  onChangeMode,
}: {
  mode: RenderMode;
  onChangeMode: (m: RenderMode) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [splitPct, setSplitPct] = useState(48);
  const [dragging, setDragging] = useState(false);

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

    // Data particles flowing gently into the human silhouette
    const particles = Array.from({ length: 90 }, (_, i) => ({
      x: ((i * 137.5) % 100) / 100,
      y: ((i * 61.3) % 100) / 100,
      speed: 0.00028 + (i % 6) * 0.00009,
      size: 1.5 + (i % 3) * 0.6,
    }));

    const render = () => {
      if (!reducedMotion) frame += 1;
      const w = canvas.width;
      const h = canvas.height;
      const splitX = Math.floor((splitPct / 100) * w);

      // Deep editorial obsidian background with subtle ambient depth
      ctx.fillStyle = "#040406";
      ctx.fillRect(0, 0, w, h);

      const ambient = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.48, w * 0.48);
      ambient.addColorStop(0, "rgba(16, 185, 129, 0.14)");
      ambient.addColorStop(0.55, "rgba(15, 23, 42, 0.18)");
      ambient.addColorStop(1, "rgba(4, 4, 6, 0)");
      ctx.fillStyle = ambient;
      ctx.fillRect(0, 0, w, h);

      // =====================================================
      // LEFT HALF: BEFORE — Raw Vietnamese Customer Voice + Data Particles
      // =====================================================
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, h);
      ctx.clip();

      // Subtle data particles
      for (const p of particles) {
        const px = ((p.x + frame * p.speed) % 1) * w;
        const py = p.y * h + Math.sin(frame * 0.015 + p.x * 8) * 5;
        ctx.fillStyle = "rgba(161, 161, 170, 0.32)";
        ctx.fillRect(px, py, p.size, p.size);
      }

      // Soft ghost of human silhouette in raw data particles
      for (let y = 24; y < h - 20; y += 14) {
        for (let x = 24; x < splitX; x += 14) {
          const d = humanSilhouetteDensity(x / w, y / h);
          if (d > 0.18) {
            ctx.fillStyle = `rgba(212, 212, 216, ${d * 0.24})`;
            ctx.fillRect(x, y, 2, 2);
          }
        }
      }

      // Raw Vietnamese feedback lines
      ctx.font = '400 13.5px "Inter", sans-serif';
      RAW_FEEDBACK_LINES.forEach((line, idx) => {
        const drift = reducedMotion ? 0 : Math.sin(frame * 0.012 + idx * 1.4) * 6;
        const lx = line.x * w + drift;
        const ly = line.y * h;
        ctx.fillStyle = idx % 2 === 0 ? "rgba(244, 244, 245, 0.84)" : "rgba(161, 161, 170, 0.64)";
        ctx.fillText(line.text, lx, ly);
      });

      ctx.restore();

      // =====================================================
      // RIGHT HALF: AFTER — Abstract Human Silhouette in ASCII / Dither + Structured VoC
      // =====================================================
      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, w - splitX, h);
      ctx.clip();

      const cellW = mode === "dither" ? 7 : mode === "dots" ? 10 : 9;
      const cellH = mode === "dither" ? 7 : mode === "dots" ? 10 : 12;

      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      for (let y = 18; y < h - 18; y += cellH) {
        for (let x = Math.max(16, splitX - 12); x < w - 16; x += cellW) {
          const nx = x / w;
          const ny = y / h;
          const sil = humanSilhouetteDensity(nx, ny);
          const wave = Math.sin(ny * 16 - frame * 0.03) * 0.08;
          const val = Math.min(1, sil + (sil > 0.08 ? wave : 0));

          if (val < 0.14) continue;

          // Color gradient across the abstract human silhouette (emerald -> cyan/white rim)
          const isCore = val > 0.55;
          const color = isCore ? "#34D399" : ny < 0.45 ? "#A7F3D0" : "rgba(228, 228, 231, 0.72)";

          if (mode === "ascii") {
            const ch = ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor(val * ASCII_RAMP.length))];
            ctx.fillStyle = color;
            ctx.fillText(ch, x, y);
          } else if (mode === "dither") {
            const bayer = (((x / cellW) % 2) + ((y / cellH) % 2) * 2) / 4;
            if (val > bayer * 0.72) {
              ctx.fillStyle = isCore ? "#10B981" : "#E4E4E7";
              ctx.fillRect(x, y, 4.5, 4.5);
            }
          } else if (mode === "dots") {
            const rad = Math.max(1, val * 4.4);
            ctx.beginPath();
            ctx.arc(x + cellW / 2, y + cellH / 2, rad, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
          } else if (mode === "binary") {
            const bit = (x + y + (reducedMotion ? 0 : Math.floor(frame / 14))) % 2 === 0 ? "1" : "0";
            ctx.fillStyle = isCore ? "#34D399" : "rgba(16, 185, 129, 0.45)";
            ctx.fillText(bit, x, y);
          } else {
            ctx.fillStyle = color;
            ctx.fillRect(x + 1, y + 1, cellW - 2.5, cellH - 3.5);
          }
        }
      }

      // Structured VoC Insight Callouts positioned cleanly on right
      for (const c of INSIGHT_CALLOUTS) {
        const cx = c.x * w;
        const cy = c.y * h - 28;
        const bw = 340;
        const bh = 56;

        ctx.fillStyle = "rgba(8, 10, 14, 0.92)";
        ctx.fillRect(cx, cy, bw, bh);
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, cy, bw, bh);

        ctx.font = '600 10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = c.color;
        ctx.fillText(`${c.tag.toUpperCase()}  ·  ${c.id}`, cx + 14, cy + 20);

        ctx.font = '500 12.5px "Inter", sans-serif';
        ctx.fillStyle = "#F4F4F5";
        ctx.fillText(c.span, cx + 14, cy + 42);
      }

      ctx.restore();

      // Split Divider Line
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, h);
      ctx.stroke();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, [splitPct, mode]);

  const handleMove = (clientX: number) => {
    if (!dragging) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(14, Math.min(86, ((clientX - rect.left) / rect.width) * 100));
    setSplitPct(pct);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={(e) => handleMove(e.clientX)}
      onMouseUp={() => setDragging(false)}
      onMouseLeave={() => setDragging(false)}
      onTouchMove={(e) => {
        if (e.touches[0]) {
          const el = containerRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          setSplitPct(Math.max(14, Math.min(86, ((e.touches[0].clientX - rect.left) / rect.width) * 100)));
        }
      }}
      className="relative overflow-hidden border border-white/15 bg-[#040406] select-none"
    >
      {/* Clean Editorial BEFORE / AFTER labels */}
      <div className="pointer-events-none absolute top-4 left-4 z-20 border border-white/15 bg-black/80 px-2.5 py-1 font-mono text-[10px] tracking-widest text-zinc-200 backdrop-blur-xs">
        PHẢN HỒI THÔ ĐA KÊNH
      </div>
      <div className="pointer-events-none absolute top-4 right-4 z-20 border border-emerald-500/40 bg-black/80 px-2.5 py-1 font-mono text-[10px] tracking-widest text-emerald-400 backdrop-blur-xs">
        CHỦ ĐỀ · CẢM XÚC · MINH CHỨNG
      </div>

      {/* Interactive Split Stage */}
      <div className="relative flex w-full items-center justify-center overflow-hidden bg-[#040406] aspect-[16/10] sm:aspect-[16/7] lg:h-[460px] lg:aspect-auto">
        <canvas ref={canvasRef} width={1280} height={460} className="h-full w-full object-contain lg:object-cover" />

        <button
          type="button"
          aria-label="Kéo để so sánh phản hồi thô và trí tuệ khách hàng"
          onMouseDown={() => setDragging(true)}
          onTouchStart={() => setDragging(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSplitPct((p) => Math.max(14, p - 4));
            if (e.key === "ArrowRight") setSplitPct((p) => Math.min(86, p + 4));
          }}
          style={{ left: `${splitPct}%` }}
          className="absolute top-1/2 z-20 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border border-white/75 bg-[#040406]/95 font-mono text-xs text-white shadow-lg transition hover:scale-105 hover:border-emerald-400 hover:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          &lt; &gt;
        </button>
      </div>

      {/* Bottom Visual Mode Strip */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#07070A]/95 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeMode(m.id)}
              className={`cursor-pointer border px-2.5 py-1 font-mono text-[11px] transition-all ${
                mode === m.id
                  ? "border-white bg-white font-semibold text-black"
                  : "border-white/15 bg-transparent text-zinc-300 hover:border-white/45 hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <span className="hidden font-mono text-[10.5px] uppercase tracking-widest text-zinc-400 md:inline">
          KÉO THANH &lt; &gt; ĐỂ XEM PHẢN HỒI THÔ CHUYỂN THÀNH CHỦ ĐỀ &amp; MINH CHỨNG
        </span>
      </div>
    </div>
  );
}
