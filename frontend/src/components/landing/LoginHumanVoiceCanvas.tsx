import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { SENTIMENT_COLORS } from "@/lib/sentimentTokens";

interface LoginHumanVoiceCanvasProps {
  activeBoost?: boolean;
  successPulse?: boolean;
  loadingPulse?: boolean;
  errorShake?: number;
  keyPulse?: number;
}

export function LoginHumanVoiceCanvas({
  activeBoost = false,
  successPulse = false,
  loadingPulse = false,
  errorShake = 0,
  keyPulse = 0,
}: LoginHumanVoiceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.52, y: 0.46, active: false });
  const energyRef = useRef({ activeBoost, successPulse, loadingPulse });
  energyRef.current = { activeBoost, successPulse, loadingPulse };
  const keyRippleRef = useRef(0);
  const errorFlashRef = useRef(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (keyPulse > 0 && !reducedMotion) {
      keyRippleRef.current = 1;
    }
  }, [keyPulse, reducedMotion]);

  useEffect(() => {
    if (errorShake > 0 && !reducedMotion) {
      errorFlashRef.current = 1;
    }
  }, [errorShake, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let elapsed = 0;
    let lastTs = performance.now();
    const mountTs = lastTs;
    let smoothPx = 0.52;
    let smoothPy = 0.46;
    let smoothEnergy = 1.0;
    let converge = 0;
    let tabHidden = typeof document !== "undefined" && document.hidden;

    // Adaptive quality: start lighter if <= 4 logical cores, or downgrade if any frame > 20ms in first 1s
    let lowQuality =
      typeof navigator !== "undefined" &&
      (navigator.hardwareConcurrency || 4) <= 4;

    const orbitNodes = Array.from({ length: 12 }, (_, i) => ({
      ring: i % 3,
      angle: (i / 12) * Math.PI * 2,
      speed: (i % 2 === 0 ? 1 : -1) * (0.08 + (i % 4) * 0.025),
      size: 1.8 + (i % 3) * 0.6,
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
      if (tabHidden) {
        rafId = 0;
        return;
      }

      const frameMs = now - lastTs;
      if (!lowQuality && now - mountTs < 1000 && frameMs > 20) {
        lowQuality = true;
      }

      const dt = Math.min(0.05, Math.max(0.001, frameMs / 1000));
      lastTs = now;

      const targetEnergy = energyRef.current.successPulse
        ? 1.75
        : energyRef.current.activeBoost
          ? 1.32
          : 1.0;
      smoothEnergy += (targetEnergy - smoothEnergy) * Math.min(1, dt * 4.5);
      if (energyRef.current.successPulse && !reducedMotion) {
        converge = Math.min(1, converge + dt / 0.3);
      } else {
        converge = Math.max(0, converge - dt * 4);
      }
      keyRippleRef.current = Math.max(0, keyRippleRef.current - dt * 2.2);
      errorFlashRef.current = Math.max(0, errorFlashRef.current - dt * 5);
      const convergeScale = 1 - converge * 0.85;
      const shakeOffsetX =
        errorFlashRef.current > 0
          ? Math.sin(errorFlashRef.current * Math.PI * 4) * 6 * errorFlashRef.current
          : 0;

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
      const cx = w * 0.5 + shakeOffsetX;
      const cy = h * 0.5;

      // 1. Deep Obsidian-Emerald Background
      ctx.fillStyle = "#030706";
      ctx.fillRect(0, 0, w, h);

      if (!lowQuality) {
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
      }

      const baseR = Math.min(w, h) * 0.34 * convergeScale;
      if (!reducedMotion && keyRippleRef.current > 0.02) {
        const kr = (1 - keyRippleRef.current) * baseR * 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, kr, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(110, 231, 183, ${(keyRippleRef.current * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      if (!reducedMotion && energyRef.current.loadingPulse) {
        for (let b = 0; b < 5; b++) {
          const bh = 16 + Math.abs(Math.sin(elapsed * 5 + b * 0.7)) * 34;
          ctx.fillStyle = "rgba(52, 211, 153, 0.55)";
          ctx.fillRect(cx - 28 + b * 12, cy - bh * 0.5, 6, bh);
        }
      }

      // 2. Concentric Orbital Ellipses
      const ringCount = lowQuality ? 2 : 3;
      for (let rIdx = 0; rIdx < ringCount; rIdx++) {
        const rx = baseR * (0.68 + rIdx * 0.28);
        const ry = rx * 0.54;
        const rot = -0.22 + rIdx * 0.14;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle =
          rIdx === 1 ? "rgba(52, 211, 153, 0.22)" : "rgba(16, 185, 129, 0.12)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Harmonic Resonance Ribbons (4 ribbons in lightweight mode, 6 in full mode)
      const layerCount = lowQuality ? 4 : 6;
      const stepX = lowQuality ? 20 : 14;
      for (let layer = 0; layer < layerCount; layer++) {
        const normL = layer / Math.max(1, layerCount - 1);
        const amp = (26 + layer * 9) * (0.9 + (smoothEnergy - 1) * 0.3) * convergeScale;
        const freq = 0.0055 + layer * 0.0008;
        const phase = (reducedMotion ? 1.2 : elapsed * (0.45 + layer * 0.08)) + layer * 0.75;
        const yCenter = cy + (normL - 0.5) * h * 0.26 * convergeScale;

        ctx.beginPath();
        for (let x = 0; x <= w; x += stepX) {
          const env = Math.sin((x / w) * Math.PI);
          const y = yCenter + Math.sin(x * freq + phase) * amp * env;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          layer === 2
            ? "rgba(110, 231, 183, 0.34)"
            : `rgba(16, 185, 129, ${(0.16 + normL * 0.12).toFixed(2)})`;
        ctx.lineWidth = layer === 2 ? 1.6 : 1.1;
        ctx.stroke();
      }

      // 4. Orbiting Data Nodes
      const nodeLimit = lowQuality ? 6 : orbitNodes.length;
      for (let i = 0; i < nodeLimit; i++) {
        const node = orbitNodes[i];
        const rIdx = node.ring;
        const rx = baseR * (0.68 + rIdx * 0.28);
        const ry = rx * 0.54;
        const rot = -0.22 + rIdx * 0.14;
        const ang = node.angle + (reducedMotion ? 0 : elapsed * node.speed);
        const lx = Math.cos(ang) * rx;
        const ly = Math.sin(ang) * ry;
        const px = cx + lx * Math.cos(rot) - ly * Math.sin(rot);
        const py = cy + lx * Math.sin(rot) + ly * Math.cos(rot);

        ctx.fillStyle = rIdx === 1 ? "rgba(167, 243, 208, 0.8)" : "rgba(52, 211, 153, 0.55)";
        ctx.beginPath();
        ctx.arc(px, py, node.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Central Error Flash / Glow
      if (errorFlashRef.current > 0.1) {
        ctx.fillStyle = SENTIMENT_COLORS.negative;
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion && !tabHidden) {
        rafId = requestAnimationFrame(render);
      }
    };

    const onVis = () => {
      tabHidden = document.hidden;
      if (!tabHidden && !reducedMotion && rafId === 0) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener("visibilitychange", onVis);

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVis);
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
