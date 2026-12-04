import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "motion/react";
import { SIGNATURE_EASE } from "./MotionPrimitives";
import type { PublicRoute } from "./PublicNav";

export interface ArchitectureLayer {
  step: string;
  title: string;
  shortLabel: string;
  description: string;
}

const LAYERS: ArchitectureLayer[] = [
  {
    step: "01",
    title: "Tiếp nhận có kiểm soát",
    shortLabel: "Tiếp nhận & Che PII",
    description:
      "Chuẩn hóa dữ liệu đa kênh, cách ly bản ghi lỗi vào hàng đợi riêng và tự động ẩn thông tin cá nhân trước khi phân tích.",
  },
  {
    step: "02",
    title: "Phân loại NLP & ABSA",
    shortLabel: "Phân loại khía cạnh",
    description:
      "Tách bạch từng chủ đề, cảm xúc, độ tin cậy và giữ nguyên đoạn trích bằng chứng theo bộ phân loại chuẩn.",
  },
  {
    step: "03",
    title: "Đo lường xác định",
    shortLabel: "Đo lường SQL",
    description:
      "Tính toán mọi chỉ số KPI, phân bổ và xu hướng trực tiếp trên PostgreSQL, loại bỏ hoàn toàn ảo giác số liệu.",
  },
  {
    step: "04",
    title: "Không gian phân tích",
    shortLabel: "Phân tích & Copilot",
    description:
      "Trực quan hóa biểu đồ điều hành, tra cứu phản hồi, ngăn kéo bằng chứng và trợ lý phân tích dữ liệu.",
  },
  {
    step: "05",
    title: "Kiểm duyệt & Quản trị",
    shortLabel: "Kiểm duyệt & RBAC",
    description:
      "Nhân sự doanh nghiệp phê duyệt, hiệu chỉnh nhãn AI và lưu vết kiểm toán đầy đủ theo phân quyền.",
  },
];

const CX = 310;
const RX = 188;
const RY = 74;
const DEPTH = 17;
const BASE_YS = [112, 182, 252, 322, 392];

function slabPaths(cx: number, cy: number) {
  const top = `${cx},${cy - RY} ${cx + RX},${cy} ${cx},${cy + RY} ${cx - RX},${cy}`;
  const leftWall = `${cx - RX},${cy} ${cx},${cy + RY} ${cx},${cy + RY + DEPTH} ${cx - RX},${cy + DEPTH}`;
  const rightWall = `${cx},${cy + RY} ${cx + RX},${cy} ${cx + RX},${cy + DEPTH} ${cx},${cy + RY + DEPTH}`;
  return { top, leftWall, rightWall };
}

function renderLayerSchematic(idx: number, cx: number, cy: number, isActive: boolean) {
  const stroke = isActive ? "rgba(110, 231, 183, 0.72)" : "rgba(161, 161, 170, 0.2)";
  const fill = isActive ? "rgba(16, 185, 129, 0.22)" : "rgba(255, 255, 255, 0.04)";

  if (idx === 0) {
    // Intake: 3 incoming isometric bars converging to center
    return (
      <g>
        {[-52, 0, 52].map((dx) => (
          <line
            key={dx}
            x1={cx + dx}
            y1={cy - 22}
            x2={cx + dx * 0.35}
            y2={cy + 8}
            stroke={stroke}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
        ))}
        <ellipse cx={cx} cy={cy + 10} rx={26} ry={10} fill={fill} stroke={stroke} strokeWidth={1.2} />
      </g>
    );
  }
  if (idx === 1) {
    // NLP & ABSA: 3 isometric aspect facets
    return (
      <g>
        {[
          [cx - 48, cy - 4],
          [cx, cy - 18],
          [cx + 48, cy - 4],
        ].map(([px, py], i) => (
          <polygon
            key={i}
            points={`${px},${py - 12} ${px + 26},${py} ${px},${py + 12} ${px - 26},${py}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={1.2}
          />
        ))}
      </g>
    );
  }
  if (idx === 2) {
    // Deterministic SQL: isometric grid matrix
    return (
      <g>
        {[-32, 0, 32].map((d) => (
          <line
            key={`a-${d}`}
            x1={cx - 46 + d * 0.5}
            y1={cy - 18 + d * 0.22}
            x2={cx + 12 + d * 0.5}
            y2={cy + 12 + d * 0.22}
            stroke={stroke}
            strokeWidth={1.1}
          />
        ))}
        {[-20, 12].map((d) => (
          <line
            key={`b-${d}`}
            x1={cx - 32 + d}
            y1={cy + 14}
            x2={cx + 26 + d}
            y2={cy - 14}
            stroke={stroke}
            strokeWidth={1.1}
          />
        ))}
      </g>
    );
  }
  if (idx === 3) {
    // Insight Workspace: isometric rising trend contour
    return (
      <g>
        <polyline
          points={`${cx - 64},${cy + 10} ${cx - 22},${cy - 8} ${cx + 14},${cy + 2} ${cx + 58},${cy - 18}`}
          fill="none"
          stroke={stroke}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={cx + 58} cy={cy - 18} r={3.5} fill={isActive ? "#34D399" : "#71717A"} />
      </g>
    );
  }
  // Governance: concentric verified shield ring
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={44} ry={18} fill="none" stroke={stroke} strokeWidth={1.2} />
      <ellipse cx={cx} cy={cy} rx={20} ry={8} fill={fill} stroke={stroke} strokeWidth={1.4} />
    </g>
  );
}

export function IsometricArchitectureVisual({
  onNavigate,
}: {
  onNavigate: (route: PublicRoute) => void;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [activeLayer, setActiveLayer] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 65%", "end 45%"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const idx = Math.min(
      LAYERS.length - 1,
      Math.max(0, Math.floor(latest * LAYERS.length))
    );
    setActiveLayer((prev) => (prev === idx ? prev : idx));
  });

  const current = LAYERS[activeLayer] ?? LAYERS[0];

  return (
    <section
      id="pipeline-section"
      ref={sectionRef}
      className="relative mx-auto max-w-[1320px] px-4 py-24 sm:px-6 lg:py-32"
    >
      <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
        {/* LEFT COLUMN (~35%): Editorial Copy Synced to Active Layer */}
        <div className="lg:col-span-4">
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
            Năm tầng xử lý minh bạch.
          </h2>

          {/* Minimalist 01 -> 05 Selector */}
          <div
            role="tablist"
            aria-label="Chọn tầng kiến trúc"
            className="mt-8 flex items-center gap-2"
          >
            {LAYERS.map((layer, idx) => {
              const selected = idx === activeLayer;
              return (
                <button
                  key={layer.step}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveLayer(idx)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-all duration-300 ${
                    selected
                      ? "bg-emerald-500 text-zinc-950"
                      : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.09] hover:text-white"
                  }`}
                >
                  {layer.step}
                </button>
              );
            })}
          </div>

          {/* Active Layer Title + Single-Sentence Description */}
          <div className="mt-7 min-h-[124px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.step}
                initial={reducedMotion ? undefined : { opacity: 0, y: 10 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: SIGNATURE_EASE }}
              >
                <div className="text-xs font-medium uppercase tracking-widest text-emerald-400">
                  Tầng {current.step}
                </div>
                <h3 className="mt-2 text-2xl font-medium tracking-tight text-white">
                  {current.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
                  {current.description}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("technology")}
            className="mt-6 inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-emerald-400 transition hover:text-emerald-300"
          >
            Chi tiết công nghệ →
          </button>
        </div>

        {/* RIGHT COLUMN (~65%): Isometric 3D Layer Sculpture */}
        <div className="relative lg:col-span-8">
          <svg
            viewBox="0 0 760 540"
            role="img"
            aria-label="Sơ đồ kiến trúc 3D 5 tầng xử lý dữ liệu SONGNHAT VOC"
            className="mx-auto block h-auto w-full select-none"
          >
            <defs>
              <radialGradient id="iso-ambient-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(16, 185, 129, 0.22)" />
                <stop offset="65%" stopColor="rgba(16, 185, 129, 0.05)" />
                <stop offset="100%" stopColor="rgba(3, 5, 4, 0)" />
              </radialGradient>
              <linearGradient id="iso-conduit" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(52, 211, 153, 0.05)" />
                <stop offset="50%" stopColor="rgba(52, 211, 153, 0.45)" />
                <stop offset="100%" stopColor="rgba(52, 211, 153, 0.08)" />
              </linearGradient>
            </defs>

            {/* Soft Studio Glow behind active layer */}
            <motion.ellipse
              cx={CX}
              rx={245}
              ry={110}
              fill="url(#iso-ambient-glow)"
              animate={
                reducedMotion
                  ? { cy: BASE_YS[activeLayer] }
                  : { cy: BASE_YS[activeLayer] }
              }
              transition={{ type: "spring", stiffness: 120, damping: 24 }}
            />

            {/* Central Vertical Data Conduit */}
            <line
              x1={CX}
              y1={56}
              x2={CX}
              y2={474}
              stroke="url(#iso-conduit)"
              strokeWidth={1.5}
              strokeDasharray="3 5"
            />

            {/* Painter's Algorithm: Render Bottom Layer (4) to Top Layer (0) */}
            {[4, 3, 2, 1, 0].map((idx) => {
              const layer = LAYERS[idx];
              const isActive = idx === activeLayer;
              const isPassed = idx <= activeLayer;
              const baseY = BASE_YS[idx];
              const offsetY = isActive ? -10 : idx > activeLayer ? 10 : 0;
              const { top, leftWall, rightWall } = slabPaths(CX, baseY);

              return (
                <motion.g
                  key={layer.step}
                  onClick={() => setActiveLayer(idx)}
                  animate={reducedMotion ? undefined : { y: offsetY }}
                  transition={{ type: "spring", stiffness: 160, damping: 24, mass: 0.6 }}
                  className="cursor-pointer"
                >
                  {/* 3D Left & Right Extruded Walls */}
                  <polygon
                    points={leftWall}
                    fill={isActive ? "#0A1D15" : "#050908"}
                    stroke={isActive ? "rgba(52, 211, 153, 0.45)" : "rgba(255, 255, 255, 0.08)"}
                    strokeWidth={1}
                  />
                  <polygon
                    points={rightWall}
                    fill={isActive ? "#07150F" : "#040706"}
                    stroke={isActive ? "rgba(16, 185, 129, 0.35)" : "rgba(255, 255, 255, 0.06)"}
                    strokeWidth={1}
                  />

                  {/* Top Isometric Face */}
                  <polygon
                    points={top}
                    fill={isActive ? "#0B1E16" : isPassed ? "#07110D" : "#060908"}
                    stroke={
                      isActive
                        ? "rgba(52, 211, 153, 0.85)"
                        : isPassed
                          ? "rgba(16, 185, 129, 0.32)"
                          : "rgba(255, 255, 255, 0.14)"
                    }
                    strokeWidth={isActive ? 1.5 : 1}
                  />

                  {/* Bespoke Isometric Schematic on Top Face */}
                  {renderLayerSchematic(idx, CX, baseY, isActive)}

                  {/* Leader Line + Right-Side Editorial Label */}
                  <line
                    x1={CX + RX + 6}
                    y1={baseY}
                    x2={554}
                    y2={baseY}
                    stroke={isActive ? "rgba(52, 211, 153, 0.75)" : "rgba(255, 255, 255, 0.1)"}
                    strokeWidth={1}
                  />
                  <circle
                    cx={554}
                    cy={baseY}
                    r={isActive ? 3.2 : 2}
                    fill={isActive ? "#34D399" : "rgba(161, 161, 170, 0.35)"}
                  />
                  <text
                    x={566}
                    y={baseY + 4}
                    fill={isActive ? "#ECFDF5" : "rgba(161, 161, 170, 0.55)"}
                    fontSize={13}
                    fontWeight={isActive ? 600 : 400}
                    fontFamily="Inter, sans-serif"
                  >
                    {layer.step} · {layer.shortLabel}
                  </text>
                </motion.g>
              );
            })}

            {/* Flowing Emerald Data Particles along Central Conduit */}
            {!reducedMotion &&
              [0, 1, 2, 3, 4].map((pIdx) => (
                <motion.circle
                  key={`flow-${pIdx}`}
                  cx={CX}
                  r={2.8}
                  fill="#6EE7B7"
                  initial={{ cy: 62, opacity: 0 }}
                  animate={{
                    cy: [62, 464],
                    opacity: [0, 0.9, 0.9, 0],
                  }}
                  transition={{
                    duration: 3.2,
                    repeat: Infinity,
                    delay: pIdx * 0.64,
                    ease: "linear",
                  }}
                />
              ))}
          </svg>
        </div>
      </div>
    </section>
  );
}
