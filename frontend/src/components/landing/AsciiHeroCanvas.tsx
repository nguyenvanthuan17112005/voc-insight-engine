import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { SIGNATURE_EASE } from "./MotionPrimitives";

const LEFT_SIGNALS = [
  { id: "l1", label: "“Giao phụ tùng chậm 2 ngày”", sub: "Phiếu dịch vụ" },
  { id: "l2", label: "“Kỹ thuật hỗ trợ tận tâm”", sub: "Khảo sát B2B" },
  { id: "l3", label: "“Nhiệt độ ca đêm tăng nhẹ”", sub: "Vận hành" },
];

const RIGHT_SIGNALS = [
  { id: "r1", title: "Chủ đề · Đa khía cạnh", sub: "Tách riêng từng nội dung" },
  { id: "r2", title: "Cảm xúc · 92%", sub: "Ưu tiên cảnh báo nhiệt độ" },
  { id: "r3", title: "Minh chứng · Gốc", sub: "Trích đoạn đã che thông tin cá nhân" },
];

const ASCII_RAMP = " .:-=+*#%@";

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function cubicBezier(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number
): [number, number] {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return [
    uuu * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + ttt * p3[0],
    uuu * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + ttt * p3[1],
  ];
}

function sampleSculpture(
  nx: number,
  ny: number,
  lightX: number,
  lightY: number
): { density: number; shade: number } {
  const cx = 0.5;
  const dx = nx - cx;

  const headY = 0.305;
  const jawTaper = ny > headY ? Math.max(0.68, 1 - (ny - headY) * 1.45) : 1;
  const rxHead = 0.082 * jawTaper;
  const ryHead = 0.148;
  const hd = Math.hypot(dx / rxHead, (ny - headY) / ryHead);

  const neckInY = ny >= 0.41 && ny <= 0.545;
  const neckW = 0.035 + Math.max(0, (ny - 0.45) * 0.09);
  const nd = neckInY ? Math.abs(dx) / neckW : 2;

  const shY = 0.805;
  const shd = ny >= 0.485 ? Math.hypot(dx / 0.235, (ny - shY) / 0.325) : 2;

  const minDist = Math.min(hd, nd, shd);
  if (minDist >= 1.12) return { density: 0, shade: 0 };

  const density = Math.max(0, Math.min(1, (1.12 - minDist) / 0.92));
  const nxSurf = Math.max(-1, Math.min(1, dx / 0.14));
  const nySurf = Math.max(-1, Math.min(1, (ny - 0.38) / 0.35));
  const nzSurf = Math.sqrt(Math.max(0.08, 1 - nxSurf * nxSurf * 0.65 - nySurf * nySurf * 0.35));

  const lx = lightX - cx;
  const ly = lightY - 0.38;
  const lLen = Math.hypot(lx, ly, 0.72) || 1;
  const dot = Math.max(0, (nxSurf * lx + nySurf * ly + nzSurf * 0.72) / lLen);
  const rim = density > 0.12 && density < 0.46 ? 0.22 : 0;
  const shade = Math.min(1, density * (0.34 + dot * 0.74) + rim);

  return { density, shade };
}

export function AsciiHeroCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.56, y: 0.36, active: false });
  const reducedMotion = useReducedMotion();

  const [activeIdx, setActiveIdx] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const isFinePointer =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: fine)").matches;

  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % LEFT_SIGNALS.length);
    }, 3000);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let elapsed = 0;
    let lastTs = performance.now();
    let smoothLightX = 0.58;
    let smoothLightY = 0.34;

    const particles = Array.from({ length: 30 }, (_, i) => ({
      lane: i % 3,
      phase: i / 30 + (i % 3) * 0.08,
      speed: 0.11 + (i % 4) * 0.014,
      size: 1.5 + (i % 3) * 0.6,
      glyph: i % 6 === 0 ? "+" : null,
    }));

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const rect = parent.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(320, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!reducedMotion) {
        elapsed += dt;
        const targetX = pointerRef.current.active
          ? pointerRef.current.x
          : 0.56 + Math.sin(elapsed * 0.45) * 0.07;
        const targetY = pointerRef.current.active
          ? pointerRef.current.y
          : 0.34 + Math.cos(elapsed * 0.6) * 0.05;
        const alpha = 1 - Math.exp(-6 * dt);
        smoothLightX += (targetX - smoothLightX) * alpha;
        smoothLightY += (targetY - smoothLightY) * alpha;
      }

      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const isWide = w >= 920;

      ctx.fillStyle = "#030504";
      ctx.fillRect(0, 0, w, h);

      const radial = ctx.createRadialGradient(
        w * smoothLightX,
        h * smoothLightY,
        24,
        w * 0.5,
        h * 0.48,
        w * 0.48
      );
      radial.addColorStop(0, "rgba(16, 185, 129, 0.16)");
      radial.addColorStop(0.5, "rgba(6, 30, 22, 0.18)");
      radial.addColorStop(1, "rgba(3, 5, 4, 0)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, w, h);

      const leftAnchors: [number, number][] = isWide
        ? [
            [w * 0.23, h * 0.25],
            [w * 0.21, h * 0.5],
            [w * 0.23, h * 0.75],
          ]
        : [
            [w * 0.06, h * 0.28],
            [w * 0.05, h * 0.5],
            [w * 0.06, h * 0.72],
          ];

      const rightAnchors: [number, number][] = isWide
        ? [
            [w * 0.77, h * 0.25],
            [w * 0.79, h * 0.5],
            [w * 0.77, h * 0.75],
          ]
        : [
            [w * 0.94, h * 0.28],
            [w * 0.95, h * 0.5],
            [w * 0.94, h * 0.72],
          ];

      const coreIn: [number, number][] = [
        [w * 0.45, h * 0.34],
        [w * 0.44, h * 0.49],
        [w * 0.42, h * 0.66],
      ];
      const coreOut: [number, number][] = [
        [w * 0.55, h * 0.34],
        [w * 0.56, h * 0.49],
        [w * 0.58, h * 0.66],
      ];

      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const la = leftAnchors[i];
        const ci = coreIn[i];
        const co = coreOut[i];
        const ra = rightAnchors[i];

        const gradIn = ctx.createLinearGradient(la[0], la[1], ci[0], ci[1]);
        gradIn.addColorStop(0, "rgba(161, 161, 170, 0.04)");
        gradIn.addColorStop(1, "rgba(16, 185, 129, 0.2)");
        ctx.strokeStyle = gradIn;
        ctx.beginPath();
        ctx.moveTo(la[0], la[1]);
        ctx.bezierCurveTo(la[0] + w * 0.08, la[1], ci[0] - w * 0.07, ci[1], ci[0], ci[1]);
        ctx.stroke();

        const gradOut = ctx.createLinearGradient(co[0], co[1], ra[0], ra[1]);
        gradOut.addColorStop(0, "rgba(52, 211, 153, 0.24)");
        gradOut.addColorStop(1, "rgba(16, 185, 129, 0.04)");
        ctx.strokeStyle = gradOut;
        ctx.beginPath();
        ctx.moveTo(co[0], co[1]);
        ctx.bezierCurveTo(co[0] + w * 0.07, co[1], ra[0] - w * 0.08, ra[1], ra[0], ra[1]);
        ctx.stroke();
      }

      const cellW = isWide ? 8 : 7;
      const cellH = isWide ? 10 : 9;
      const startX = Math.floor(w * (isWide ? 0.25 : 0.14));
      const endX = Math.ceil(w * (isWide ? 0.75 : 0.86));
      const startY = Math.floor(h * 0.08);
      const endY = Math.ceil(h * 0.94);

      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.textBaseline = "middle";

      for (let y = startY; y < endY; y += cellH) {
        const rowIdx = Math.floor(y / cellH) % 4;
        for (let x = startX; x < endX; x += cellW) {
          const nx = x / w;
          const ny = y / h;
          const { density, shade } = sampleSculpture(nx, ny, smoothLightX, smoothLightY);
          if (density <= 0.04) continue;

          const wave = reducedMotion
            ? 0
            : Math.sin(ny * 5.2 - elapsed * 0.75) * 0.032 +
              Math.cos(nx * 4.5 + elapsed * 0.5) * 0.02;
          const val = Math.max(0, Math.min(1, shade + wave));
          if (val < 0.08) continue;

          if (val < 0.28) {
            const radius = Math.max(0.8, ((val - 0.08) / 0.2) * 2.4);
            ctx.beginPath();
            ctx.arc(x + cellW * 0.5, y + cellH * 0.5, radius, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(16, 185, 129, 0.34)";
            ctx.fill();
          } else if (val < 0.54) {
            const colIdx = Math.floor(x / cellW) % 4;
            const threshold = BAYER_4X4[rowIdx][colIdx] / 16;
            if ((val - 0.26) / 0.32 > threshold * 0.85) {
              ctx.fillStyle =
                val > 0.44 ? "rgba(52, 211, 153, 0.68)" : "rgba(16, 185, 129, 0.48)";
              ctx.fillRect(x + 1.5, y + 2, 3.8, 3.8);
            }
          } else {
            const ch =
              ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor(val * ASCII_RAMP.length))];
            ctx.fillStyle =
              val > 0.8 ? "#ECFDF5" : val > 0.66 ? "#A7F3D0" : "#34D399";
            ctx.fillText(ch, x, y + cellH * 0.5);
          }
        }
      }

      const cycleTime = reducedMotion ? 0.35 : elapsed;
      for (const p of particles) {
        const lane = p.lane;
        const progress = (p.phase + cycleTime * p.speed) % 1;
        const la = leftAnchors[lane];
        const ci = coreIn[lane];
        const co = coreOut[lane];
        const ra = rightAnchors[lane];

        let px = 0;
        let py = 0;
        let alpha = 0;
        let isOutput = false;

        if (progress < 0.44) {
          const t = progress / 0.44;
          [px, py] = cubicBezier(
            la,
            [la[0] + w * 0.08, la[1]],
            [ci[0] - w * 0.07, ci[1]],
            ci,
            t
          );
          alpha = Math.sin(t * Math.PI) * 0.78;
        } else if (progress < 0.56) {
          const t = (progress - 0.44) / 0.12;
          px = ci[0] + (co[0] - ci[0]) * t;
          py = ci[1] + (co[1] - ci[1]) * t + Math.sin(t * Math.PI) * -6;
          alpha = 0.85;
          isOutput = t > 0.5;
        } else {
          const t = (progress - 0.56) / 0.44;
          [px, py] = cubicBezier(
            co,
            [co[0] + w * 0.07, co[1]],
            [ra[0] - w * 0.08, ra[1]],
            ra,
            t
          );
          alpha = Math.sin(t * Math.PI) * 0.92;
          isOutput = true;
        }

        if (alpha <= 0.05) continue;

        ctx.fillStyle = isOutput
          ? `rgba(52, 211, 153, ${alpha.toFixed(2)})`
          : `rgba(228, 228, 231, ${(alpha * 0.75).toFixed(2)})`;

        if (p.glyph) {
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText(p.glyph, px, py);
        } else {
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [reducedMotion]);

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    pointerRef.current = { x: nx, y: ny, active: true };

    if (!reducedMotion && isFinePointer) {
      setParallax({
        x: (nx - 0.5) * 8,
        y: (ny - 0.5) * 6,
      });
    }
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
    if (parallax.x !== 0 || parallax.y !== 0) {
      setParallax({ x: 0, y: 0 });
    }
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="relative w-full"
    >
      {/* Borderless Seamless Sculptural Stage */}
      <div
        className="relative h-[340px] w-full sm:h-[430px] lg:h-[520px]"
        style={{
          maskImage:
            "radial-gradient(ellipse 90% 90% at 50% 50%, black 65%, transparent 100%)",
        }}
      >
        <canvas
          ref={canvasRef}
          aria-label="Hình tượng dữ liệu ASCII: Phản hồi chuyển hóa thành chủ đề, cảm xúc và bằng chứng"
          className="block h-full w-full"
        />

        {/* Whisper-quiet Borderless Left Signals (Desktop) */}
        <div
          style={
            reducedMotion || !isFinePointer
              ? undefined
              : {
                  transform: `translate3d(${-parallax.x * 0.45}px, ${-parallax.y * 0.45}px, 0)`,
                  transition: "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
                }
          }
          className="pointer-events-none absolute inset-y-0 left-2 hidden w-[235px] flex-col justify-center gap-10 lg:flex xl:left-6 xl:w-[265px]"
        >
          {LEFT_SIGNALS.map((sig, idx) => {
            const isActive = idx === activeIdx;
            return (
              <motion.div
                key={sig.id}
                animate={
                  reducedMotion
                    ? undefined
                    : { opacity: isActive ? 0.95 : 0.42, x: isActive ? 4 : 0 }
                }
                transition={{ duration: 0.5, ease: SIGNATURE_EASE }}
                className="pl-2"
              >
                <div className="font-mono text-xs tracking-widest text-zinc-500">
                  {sig.sub}
                </div>
                <div className="mt-1 text-sm font-normal text-zinc-200">
                  {sig.label}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Borderless Floating Right Signals (Desktop) */}
        <div
          style={
            reducedMotion || !isFinePointer
              ? undefined
              : {
                  transform: `translate3d(${parallax.x * 0.55}px, ${parallax.y * 0.55}px, 0)`,
                  transition: "transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
                }
          }
          className="pointer-events-none absolute inset-y-0 right-2 hidden w-[235px] flex-col justify-center gap-10 lg:flex xl:right-6 xl:w-[265px]"
        >
          {RIGHT_SIGNALS.map((sig, idx) => {
            const isActive = idx === activeIdx;
            return (
              <motion.div
                key={sig.id}
                animate={
                  reducedMotion
                    ? undefined
                    : { opacity: isActive ? 1 : 0.46, x: isActive ? -4 : 0 }
                }
                transition={{ duration: 0.5, ease: SIGNATURE_EASE }}
                className="border-l border-emerald-400/35 pl-3.5"
              >
                <div className="text-sm font-medium text-emerald-300">
                  {sig.title}
                </div>
                <div className="mt-1 text-xs text-zinc-400">{sig.sub}</div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Tablet & Mobile Minimalist Signal Strip (Zero Cards/Borders) */}
      <div className="mt-4 grid grid-cols-2 gap-6 px-2 lg:hidden">
        <div className="space-y-3">
          {LEFT_SIGNALS.slice(0, 2).map((sig) => (
            <div key={sig.id}>
              <div className="font-mono text-xs text-zinc-500">{sig.sub}</div>
              <div className="mt-0.5 text-xs text-zinc-200">{sig.label}</div>
            </div>
          ))}
        </div>
        <div className="space-y-3">
          {RIGHT_SIGNALS.slice(0, 2).map((sig) => (
            <div key={sig.id} className="border-l border-emerald-400/35 pl-3">
              <div className="text-xs font-medium text-emerald-300">{sig.title}</div>
              <div className="mt-0.5 text-xs text-zinc-400">{sig.sub}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
