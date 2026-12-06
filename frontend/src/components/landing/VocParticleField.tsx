import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

interface VocParticleFieldProps {
  sectionIds: readonly string[];
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  size: number;
  color: string;
  alpha: number;
  phase: number;
  f: [Vec3, Vec3, Vec3, Vec3, Vec3, Vec3];
}

const PALETTE = [
  "#10B981", // Song Nhật Emerald
  "#10B981",
  "#34D399", // Luminous Mint
  "#2DD4BF", // Teal
  "#E2E8F0", // Archival White
  "#F59E0B", // Sparse Priority Amber
];

function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function buildParticles(count: number): Particle[] {
  const particles: Particle[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const r0 = seeded(i, 1);
    const r1 = seeded(i, 2);
    const r2 = seeded(i, 3);

    // 0: Hero — Harmonic Voice Signal Globe (positioned right on desktop)
    const yS = 1 - t * 2;
    const radAtY = Math.sqrt(Math.max(0, 1 - yS * yS));
    const theta = goldenAngle * i;
    const shellScale = 225 + (r0 - 0.5) * 30;
    const f0: Vec3 = {
      x: Math.cos(theta) * radAtY * shellScale + 245,
      y: yS * shellScale - 8,
      z: Math.sin(theta) * radAtY * shellScale,
    };

    // 1: Problem — 3 Scattered Signal Clusters matching the 3 problem cards
    const cluster = i % 3;
    const clusterCenterX = (cluster - 1) * 340;
    const clusterCenterY = (cluster === 1 ? -40 : 45) + (r1 - 0.5) * 20;
    const cAngle = r0 * Math.PI * 2;
    const cRad = 30 + Math.pow(r2, 0.7) * 115;
    const f1: Vec3 = {
      x: clusterCenterX + Math.cos(cAngle) * cRad,
      y: clusterCenterY + Math.sin(cAngle) * cRad * 0.75,
      z: (r1 - 0.5) * 160,
    };

    // 2: Showcase — Quiet Perimeter Frame (leaves center crisp for real Console UI)
    const pAngle = r0 * Math.PI * 2;
    const pRx = 560 + r1 * 220;
    const pRy = 340 + r2 * 140;
    const f2: Vec3 = {
      x: Math.cos(pAngle) * pRx,
      y: Math.sin(pAngle) * pRy,
      z: (r2 - 0.5) * 240,
    };

    // 3: 5-Layer Architecture Planes (5 stacked horizontal sheets)
    const layer = i % 5;
    const layerY = (layer - 2) * 82;
    const lx = (r0 - 0.5) * 500;
    const lz = (r1 - 0.5) * 300;
    const f3: Vec3 = {
      x: lx + (layer - 2) * 16,
      y: layerY + lz * 0.14,
      z: lz,
    };

    // 4: Pillars — Precision Evidence Aperture (3 concentric rings + bright core)
    const isCore = i < count * 0.14;
    const ringRadius = isCore ? r0 * 44 : 180 + (i % 3) * 52 + (r0 - 0.5) * 14;
    const ringAngle = r1 * Math.PI * 2;
    const f4: Vec3 = {
      x: Math.cos(ringAngle) * ringRadius,
      y: Math.sin(ringAngle) * ringRadius,
      z: (r2 - 0.5) * (isCore ? 36 : 110),
    };

    // 5: Finale — Calm Emerald Horizon wave beneath CTA
    const hx = (r0 - 0.5) * 980;
    const hz = (r1 - 0.5) * 400;
    const hy = 155 + Math.sin(hx * 0.012) * 26 + Math.cos(hz * 0.015) * 16;
    const f5: Vec3 = { x: hx, y: hy, z: hz };

    const colorIdx =
      r2 > 0.94 ? 5 : r1 > 0.78 ? 4 : Math.floor(r0 * 4);

    particles.push({
      x: f0.x,
      y: f0.y,
      z: f0.z,
      size: r2 > 0.85 ? 2.35 : 1.35 + r0 * 0.85,
      color: PALETTE[colorIdx],
      alpha: 0.36 + r1 * 0.54,
      phase: r0 * Math.PI * 2,
      f: [f0, f1, f2, f3, f4, f5],
    });
  }
  return particles;
}

function lerpStage(p: Particle, stage: number): Vec3 {
  const maxIdx = p.f.length - 1;
  const clamped = Math.max(0, Math.min(maxIdx, stage));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(maxIdx, i0 + 1);
  const local = clamped - i0;
  const ease = local * local * (3 - 2 * local);
  const a = p.f[i0];
  const b = p.f[i1];
  return {
    x: a.x + (b.x - a.x) * ease,
    y: a.y + (b.y - a.y) * ease,
    z: a.z + (b.z - a.z) * ease,
  };
}

export function VocParticleField({ sectionIds }: VocParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();
  const mouseRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const particlesRef = useRef<Particle[] | null>(null);
  const centersRef = useRef<number[]>([]);
  const stageRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!particlesRef.current) {
      particlesRef.current = buildParticles(1450);
    }
    const particles = particlesRef.current;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const measureSections = () => {
      centersRef.current = sectionIds.map((id, idx) => {
        const el = document.getElementById(id);
        if (!el) return idx * height;
        const rect = el.getBoundingClientRect();
        return rect.top + window.scrollY + rect.height * 0.5;
      });
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      measureSections();
    };
    resize();

    const ro = new ResizeObserver(() => measureSections());
    ro.observe(document.body);

    const onPointerMove = (e: PointerEvent) => {
      mouseRef.current.tx = (e.clientX / width - 0.5) * 2;
      mouseRef.current.ty = (e.clientY / height - 0.5) * 2;
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const computeTargetStage = (): number => {
      const centers = centersRef.current;
      if (centers.length < 2) return 0;
      const viewCenter = window.scrollY + height * 0.5;
      if (viewCenter <= centers[0]) return 0;
      const last = centers.length - 1;
      if (viewCenter >= centers[last]) return last;
      for (let i = 0; i < last; i++) {
        if (viewCenter >= centers[i] && viewCenter <= centers[i + 1]) {
          const span = Math.max(1, centers[i + 1] - centers[i]);
          return i + (viewCenter - centers[i]) / span;
        }
      }
      return 0;
    };

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const elapsed = (now - startTime) * 0.001;
      const targetStage = computeTargetStage();
      if (reducedMotion) {
        stageRef.current = targetStage;
      } else {
        stageRef.current += (targetStage - stageRef.current) * 0.1;
      }
      const stage = stageRef.current;

      // Gently dim particles when stage is near 2 (Console Showcase) so real UI stays crystal clear
      const distFromShowcase = Math.min(1, Math.abs(stage - 2));
      const stageAlphaMult = 0.36 + distFromShowcase * 0.42;

      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.05;

      ctx.clearRect(0, 0, width, height);

      const fov = 720;
      const rotY = reducedMotion
        ? 0.14
        : elapsed * 0.14 + mouseRef.current.x * 0.2;
      const rotX = reducedMotion ? 0.08 : mouseRef.current.y * 0.12;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const mobileScale = width < 768 ? 0.62 : 1.0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const target = lerpStage(p, stage);

        if (reducedMotion) {
          p.x = target.x;
          p.y = target.y;
          p.z = target.z;
        } else {
          p.x += (target.x - p.x) * 0.085;
          p.y += (target.y - p.y) * 0.085;
          p.z += (target.z - p.z) * 0.085;
        }

        const wave = reducedMotion ? 0 : Math.sin(elapsed * 1.4 + p.phase) * 3.2;
        const px =
          (p.x + (width < 1024 && stage < 0.6 ? -180 : 0)) * mobileScale;
        const py = (p.y + wave) * mobileScale;
        const pz = p.z * mobileScale;

        const x1 = px * cosY - pz * sinY;
        const z1 = pz * cosY + px * sinY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = z1 * cosX + py * sinX + 460;

        if (z2 <= 40) continue;
        const scale = fov / z2;
        const sx = cx + x1 * scale;
        const sy = cy + y2 * scale;

        if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

        const depthAlpha = Math.max(0.12, Math.min(1, (900 - z2) / 620));
        ctx.globalAlpha = p.alpha * depthAlpha * stageAlphaMult;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.8, p.size * scale), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    const onScrollStatic = () => {
      if (reducedMotion) renderFrame(performance.now());
    };
    window.addEventListener("scroll", onScrollStatic, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScrollStatic);
    };
  }, [reducedMotion, sectionIds]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
