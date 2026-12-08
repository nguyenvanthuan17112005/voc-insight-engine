import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { SENTIMENT_COLORS } from "@/lib/sentimentTokens";

interface VocParticleFieldProps {
  sectionIds?: readonly string[];
}

interface AmbientParticle {
  xRatio: number;
  band: number;
  size: number;
  color: string;
  alpha: number;
  phase: number;
  speed: number;
}

function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function buildAmbientParticles(count: number): AmbientParticle[] {
  const palette = [
    SENTIMENT_COLORS.positive,
    SENTIMENT_COLORS.brandLight,
    SENTIMENT_COLORS.neutral,
    SENTIMENT_COLORS.mixed,
  ];
  const out: AmbientParticle[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      xRatio: seeded(i, 1),
      band: i % 4,
      size: 1.2 + seeded(i, 2) * 1.4,
      color: palette[i % palette.length],
      alpha: 0.25 + seeded(i, 3) * 0.45,
      phase: seeded(i, 4) * Math.PI * 2,
      speed: 0.7 + seeded(i, 5) * 0.6,
    });
  }
  return out;
}

/**
 * Ambient sound-wave particle background strictly scoped to the Hero section.
 * Stays behind Hero content at low opacity (<= 0.28) and never overlaps later sections.
 */
export function VocParticleField(_props: VocParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === "undefined" || !document.hidden
  );

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => setInView(Boolean(entries[0]?.isIntersecting)),
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const particles = buildAmbientParticles(isMobile ? 45 : 80);

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent?.clientWidth || window.innerWidth;
      height = parent?.clientHeight || 640;
      dpr = 1;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    window.addEventListener("resize", resize);

    const drawFrame = (timeSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const px = p.xRatio * width;
        const bandCenter = height * (0.28 + p.band * 0.15);
        const wave = Math.sin(p.xRatio * 7.5 + timeSec * p.speed + p.phase) * 20;
        const py = bandCenter + wave;

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (reducedMotion || !inView || !tabVisible) {
      drawFrame(0);
      return () => {
        window.removeEventListener("resize", resize);
      };
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      drawFrame((now - start) * 0.001);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [reducedMotion, inView, tabVisible]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 opacity-25"
    />
  );
}
