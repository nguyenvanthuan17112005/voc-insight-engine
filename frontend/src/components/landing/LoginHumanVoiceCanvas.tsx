import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

const GLYPHS = ["·", ":", "+", "*"];

interface LoginHumanVoiceCanvasProps {
  activeBoost?: boolean;
  successPulse?: boolean;
}

export function LoginHumanVoiceCanvas({
  activeBoost = false,
  successPulse = false,
}: LoginHumanVoiceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.52, y: 0.46, active: false });
  const energyRef = useRef({ activeBoost, successPulse });
  energyRef.current = { activeBoost, successPulse };
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let elapsed = 0;
    let lastTs = performance.now();
    let smoothPx = 0.52;
    let smoothPy = 0.46;
    let smoothEnergy = 1.0;

    const orbitNodes = Array.from({ length: 18 }, (_, i) => ({
      ring: i % 3,
      angle: (i / 18) * Math.PI * 2,
      speed: (i % 2 === 0 ? 1 : -1) * (0.08 + (i % 4) * 0.025),
      size: 1.8 + (i % 3) * 0.7,
    }));

    const packets = Array.from({ length: 6 }, (_, i) => ({
      layer: 2 + (i % 4),
      offset: i / 6,
      speed: 0.14 + (i % 3) * 0.04,
    }));

    const resize = () => {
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

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const targetEnergy = energyRef.current.successPulse
        ? 1.75
        : energyRef.current.activeBoost
          ? 1.32
          : 1.0;
      smoothEnergy += (targetEnergy - smoothEnergy) * Math.min(1, dt * 4.5);

      if (!reducedMotion) {
        elapsed += dt * (0.95 + (smoothEnergy - 1) * 0.5);
        const tx = pointerRef.current.active
          ? pointerRef.current.x
          : 0.52 + Math.sin(elapsed * 0.35) * 0.06;
        const ty = pointerRef.current.active
          ? pointerRef.current.y
          : 0.46 + Math.cos(elapsed * 0.45) * 0.05;
        const alpha = 1 - Math.exp(-4.5 * dt);
        smoothPx += (tx - smoothPx) * alpha;
        smoothPy += (ty - smoothPy) * alpha;
      }

      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const cx = w * 0.5;
      const cy = h * 0.5;

      // 1. Deep Obsidian-Emerald Studio Background
      ctx.fillStyle = "#030706";
      ctx.fillRect(0, 0, w, h);

      const keyLight = ctx.createRadialGradient(
        w * smoothPx,
        h * smoothPy,
        24,
        cx,
        cy,
        Math.max(w, h) * 0.65
      );
      keyLight.addColorStop(0, `rgba(16, 185, 129, ${(0.22 * smoothEnergy).toFixed(2)})`);
      keyLight.addColorStop(0.42, "rgba(6, 40, 28, 0.24)");
      keyLight.addColorStop(1, "rgba(3, 7, 6, 0)");
      ctx.fillStyle = keyLight;
      ctx.fillRect(0, 0, w, h);

      // 1b. Expanding Concentric Sonar Ripples
      const baseR = Math.min(w, h) * 0.34;
      if (!reducedMotion) {
        for (let s = 0; s < 2; s++) {
          const cycle = ((elapsed / 3.2) + s * 0.5) % 1;
          const r = 18 + cycle * baseR * 1.45;
          const op = (1 - cycle) * 0.22 * smoothEnergy;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(52, 211, 153, ${op.toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }

      // 2. Concentric Orbital Ellipses + Luminous Data Nodes
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const rx = baseR * (0.68 + rIdx * 0.28);
        const ry = rx * 0.54;
        const rot = -0.22 + rIdx * 0.14 + (reducedMotion ? 0 : Math.sin(elapsed * 0.2 + rIdx) * 0.03);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle =
          rIdx === 1 ? "rgba(52, 211, 153, 0.22)" : "rgba(16, 185, 129, 0.11)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Layered Harmonic Resonance Ribbons (8 translucent emerald-teal waves)
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textBaseline = "middle";

      const waveYAt = (layer: number, x: number): number => {
        const normL = layer / 7;
        const amp = (28 + layer * 9) * (0.85 + (smoothPy - 0.5) * 0.25) * (0.92 + (smoothEnergy - 1) * 0.35);
        const freq = 0.0055 + layer * 0.0007;
        const phase = (reducedMotion ? 1.2 : elapsed * (0.45 + layer * 0.07)) + layer * 0.75;
        const yCenter = cy + (normL - 0.5) * h * 0.28;
        const env = Math.sin((x / w) * Math.PI);
        return (
          yCenter +
          Math.sin(x * freq + phase) * amp * env +
          Math.cos(x * freq * 1.7 - phase * 0.6) * (amp * 0.32) * env
        );
      };

      for (let layer = 0; layer < 8; layer++) {
        const normL = layer / 7;
        const amp = (28 + layer * 9) * (0.85 + (smoothPy - 0.5) * 0.25);
        const yCenter = cy + (normL - 0.5) * h * 0.28;

        const grad = ctx.createLinearGradient(0, yCenter - amp, w, yCenter + amp);
        grad.addColorStop(0, "rgba(16, 185, 129, 0)");
        grad.addColorStop(0.25, `rgba(16, 185, 129, ${(0.13 + normL * 0.14).toFixed(2)})`);
        grad.addColorStop(0.5, `rgba(110, 231, 183, ${(0.24 + (1 - Math.abs(normL - 0.5)) * 0.24).toFixed(2)})`);
        grad.addColorStop(0.75, `rgba(52, 211, 153, ${(0.15 + normL * 0.12).toFixed(2)})`);
        grad.addColorStop(1, "rgba(16, 185, 129, 0)");

        ctx.beginPath();
        for (let x = 0; x <= w; x += 10) {
          const y = waveYAt(layer, x);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = layer === 3 || layer === 4 ? 1.65 : 1.05;
        ctx.stroke();

        // Selective subtle ASCII luminance glyphs along wave crests
        if (layer % 2 === 0) {
          for (let x = 48; x < w - 48; x += 42) {
            const env = Math.sin((x / w) * Math.PI);
            if (env < 0.35) continue;
            const y = waveYAt(layer, x);
            const ch = GLYPHS[(Math.floor(x / 42) + layer) % GLYPHS.length];
            ctx.fillStyle = `rgba(167, 243, 208, ${(env * 0.36).toFixed(2)})`;
            ctx.fillText(ch, x, y);
          }
        }
      }

      // 3b. Traveling Luminous Emerald Signal Packets along ribbons
      if (!reducedMotion) {
        for (const pkt of packets) {
          const u = (elapsed * pkt.speed + pkt.offset) % 1;
          const x = u * w;
          const env = Math.sin(u * Math.PI);
          if (env < 0.08) continue;
          const y = waveYAt(pkt.layer, x);

          const glow = ctx.createRadialGradient(x, y, 0.5, x, y, 12);
          glow.addColorStop(0, `rgba(236, 253, 245, ${(0.9 * env).toFixed(2)})`);
          glow.addColorStop(0.4, `rgba(52, 211, 153, ${(0.45 * env).toFixed(2)})`);
          glow.addColorStop(1, "rgba(16, 185, 129, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Orbiting Emerald Data Nodes
      for (const node of orbitNodes) {
        const rIdx = node.ring;
        const rx = baseR * (0.68 + rIdx * 0.28);
        const ry = rx * 0.54;
        const rot = -0.22 + rIdx * 0.14;
        const ang = node.angle + (reducedMotion ? 0 : elapsed * node.speed);
        const lx = Math.cos(ang) * rx;
        const ly = Math.sin(ang) * ry;
        const px = cx + lx * Math.cos(rot) - ly * Math.sin(rot);
        const py = cy + lx * Math.sin(rot) + ly * Math.cos(rot);

        ctx.fillStyle = rIdx === 1 ? "rgba(167, 243, 208, 0.85)" : "rgba(52, 211, 153, 0.6)";
        ctx.beginPath();
        ctx.arc(px, py, node.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Luminous Central Nucleus
      const nucR = 38 * smoothEnergy;
      const nucleus = ctx.createRadialGradient(cx, cy, 2, cx, cy, nucR);
      nucleus.addColorStop(0, "rgba(236, 253, 245, 0.78)");
      nucleus.addColorStop(0.35, "rgba(52, 211, 153, 0.34)");
      nucleus.addColorStop(1, "rgba(16, 185, 129, 0)");
      ctx.fillStyle = nucleus;
      ctx.beginPath();
      ctx.arc(cx, cy, nucR, 0, Math.PI * 2);
      ctx.fill();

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

  return (
    <div
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
          active: true,
        };
      }}
      onMouseLeave={() => {
        pointerRef.current.active = false;
      }}
      className="relative h-full w-full"
    >
      <canvas
        ref={canvasRef}
        aria-label="Nghệ thuật dữ liệu Song Nhật VoC"
        className="block h-full w-full"
      />
    </div>
  );
}
