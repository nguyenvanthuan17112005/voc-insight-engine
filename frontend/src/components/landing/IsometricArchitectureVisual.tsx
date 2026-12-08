import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { CheckCircle2, MousePointer2, RotateCcw } from "lucide-react";
import { ARCHITECTURE_LAYERS } from "@/data/landingSample";
import { THEME_LABELS } from "@/lib/api";
import { SENTIMENT_COLORS } from "@/lib/sentimentTokens";
import type { PublicRoute } from "./PublicNav";

const CX = 158;
const RX = 114;
const RY = 42;
const DEPTH = 12;
const BASE_YS = [64, 128, 192, 256, 320];

function slabPaths(cx: number, cy: number) {
  const top = `${cx},${cy - RY} ${cx + RX},${cy} ${cx},${cy + RY} ${cx - RX},${cy}`;
  const leftWall = `${cx - RX},${cy} ${cx},${cy + RY} ${cx},${cy + RY + DEPTH} ${cx - RX},${cy + DEPTH}`;
  const rightWall = `${cx},${cy + RY} ${cx + RX},${cy} ${cx + RX},${cy + DEPTH} ${cx},${cy + RY + DEPTH}`;
  return { top, leftWall, rightWall };
}

function CountTo897({ active, instant }: { active: boolean; instant: boolean }) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (instant || !active) {
      el.textContent = "897";
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 700);
      el.textContent = String(Math.round(897 * (1 - Math.pow(1 - p, 3))));
      if (p < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active, instant]);
  return (
    <span ref={spanRef} className="tabular-nums">
      897
    </span>
  );
}

/**
 * ④ Architecture section: "Năm tầng xử lý minh bạch"
 * Places all 5 layer labels cleanly to the right of the isometric slabs with leader lines
 * (zero overlap/clipping, >= 13px), and auto-advances every 4s while in view until clicked.
 */
export function IsometricArchitectureVisual({
  onNavigate,
}: {
  onNavigate?: (route: PublicRoute) => void;
}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inView = useInView(sectionRef, { amount: 0.35 });
  const reducedMotion = Boolean(useReducedMotion());

  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(!reducedMotion);
  const [demoDone, setDemoDone] = useState<boolean>(reducedMotion);
  const [runId, setRunId] = useState<number>(0);
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === "undefined" || !document.hidden
  );

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (reducedMotion || !autoAdvance || !inView || !tabVisible) return;
    const timer = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % ARCHITECTURE_LAYERS.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, autoAdvance, inView, tabVisible]);

  useEffect(() => {
    if (reducedMotion) {
      setDemoDone(true);
      return;
    }
    setDemoDone(false);
    const t = window.setTimeout(() => setDemoDone(true), 700);
    return () => window.clearTimeout(t);
  }, [activeIdx, runId, reducedMotion]);

  const selectLayer = (idx: number) => {
    setAutoAdvance(false);
    setActiveIdx(idx);
  };

  const activeLayer = ARCHITECTURE_LAYERS[activeIdx];

  return (
    <section
      id="pipeline-section"
      ref={sectionRef}
      className="relative mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:py-20"
    >
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
            Kiến trúc 5 tầng
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-5xl">
            Năm tầng xử lý minh bạch.
          </h2>
          <p className="mt-3 max-w-2xl text-base text-zinc-300">
            Tự động chuyển qua từng tầng hoặc bấm chọn để xem dữ liệu đi từ phản hồi thô đến kiểm duyệt.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setRunId((n) => n + 1);
              if (!reducedMotion) setAutoAdvance(true);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-400/40 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Xem lại
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("technology")}
              className="cursor-pointer rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
            >
              Xem chi tiết công nghệ →
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left (~45%): Clean isometric 5-slab stack + external unoccluded labels */}
        <div className="rounded-2xl border border-white/10 bg-[#070B09] p-4 lg:col-span-5 sm:p-5">
          <svg
            viewBox="0 0 510 385"
            className="mx-auto h-auto w-full"
            role="img"
            aria-label="Sơ đồ 5 tầng xử lý"
          >
            {[4, 3, 2, 1, 0].map((idx) => {
              const isActive = idx === activeIdx;
              const cy = BASE_YS[idx] - (isActive ? 6 : 0);
              const { top, leftWall, rightWall } = slabPaths(CX, cy);
              const layer = ARCHITECTURE_LAYERS[idx];
              const labelX = 296;

              return (
                <g
                  key={layer.step}
                  onClick={() => selectLayer(idx)}
                  className="cursor-pointer"
                >
                  <polygon
                    points={leftWall}
                    fill={isActive ? "#064E3B" : "#111614"}
                    stroke={isActive ? "#34D399" : "rgba(255,255,255,0.14)"}
                    strokeWidth={isActive ? 1.5 : 1}
                  />
                  <polygon
                    points={rightWall}
                    fill={isActive ? "#047857" : "#0B0F0E"}
                    stroke={isActive ? "#34D399" : "rgba(255,255,255,0.14)"}
                    strokeWidth={isActive ? 1.5 : 1}
                  />
                  <polygon
                    points={top}
                    fill={isActive ? "#065F46" : "#151B18"}
                    stroke={isActive ? "#6EE7B7" : "rgba(255,255,255,0.2)"}
                    strokeWidth={isActive ? 1.6 : 1}
                  />
                  {/* Short horizontal leader line + external unoccluded label (>= 13px) */}
                  <line
                    x1={CX + RX + 4}
                    y1={cy}
                    x2={labelX - 8}
                    y2={cy}
                    stroke={isActive ? "#34D399" : "rgba(161,161,170,0.4)"}
                    strokeWidth={isActive ? 2 : 1}
                  />
                  <circle
                    cx={labelX - 8}
                    cy={cy}
                    r={isActive ? 3.5 : 2.5}
                    fill={isActive ? "#34D399" : "#71717A"}
                  />
                  <text
                    x={labelX}
                    y={cy + 5}
                    fill={isActive ? "#6EE7B7" : "#E4E4E7"}
                    fontSize="14"
                    fontWeight={isActive ? "700" : "500"}
                  >
                    {layer.step} · {layer.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {ARCHITECTURE_LAYERS.map((layer, idx) => {
              const isActive = idx === activeIdx;
              return (
                <button
                  key={layer.step}
                  type="button"
                  onClick={() => selectLayer(idx)}
                  aria-pressed={isActive}
                  className={`cursor-pointer rounded-lg border px-2 py-2 text-center text-xs font-semibold transition-colors ${
                    isActive
                      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                      : "border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white"
                  }`}
                >
                  Tầng {layer.step}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right (~55%): Large animated demo card per layer */}
        <div className="rounded-2xl border border-white/15 bg-[#070B09] p-5 shadow-[0_24px_70px_rgba(0,0,0,0.65)] lg:col-span-7 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
            <div>
              <span className="font-mono text-xs font-semibold text-emerald-400">
                TẦNG {activeLayer.step} / 05
              </span>
              <h3 className="mt-1 text-xl font-semibold text-white sm:text-2xl">
                {activeLayer.title}
              </h3>
            </div>
            <span className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-xs font-medium text-zinc-200">
              {activeLayer.shortLabel}
            </span>
          </div>

          <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
            {activeLayer.description}
          </p>

          <div className="mt-6 min-h-[250px] rounded-xl border border-white/10 bg-[#0B120F] p-5">
            <AnimatePresence mode="wait">
              {activeIdx === 0 && (
                <motion.div
                  key={`layer-0-${runId}`}
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  className="space-y-3"
                >
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Hàng đợi tiếp nhận chuẩn hóa
                  </div>
                  {[
                    { ch: "Email", msg: "ABB-ACH580 báo lỗi quá dòng khi chạy ca đêm." },
                    { ch: "Khảo sát", msg: "BALDOR-NEMA giao phụ tùng chậm 2 ngày." },
                    { ch: "Phiếu hỗ trợ", msg: "Đầu trục động cơ nóng bất thường sau 4 giờ." },
                  ].map((item, i) => (
                    <motion.div
                      key={item.ch}
                      initial={reducedMotion ? undefined : { opacity: 0, x: -20 }}
                      animate={reducedMotion ? undefined : { opacity: 1, x: 0 }}
                      transition={{ duration: 0.3, delay: reducedMotion ? 0 : i * 0.12 }}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#101915] px-4 py-3"
                    >
                      <span className="shrink-0 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                        {item.ch}
                      </span>
                      <span className="flex-1 text-[15px] text-zinc-100">{item.msg}</span>
                      <span className="text-xs font-medium text-emerald-300">Hợp lệ</span>
                    </motion.div>
                  ))}
                </motion.div>
              )}

              {activeIdx === 1 && (
                <motion.div
                  key={`layer-1-${runId}`}
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  className="space-y-4"
                >
                  <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Quét & ẩn danh trước khi phân tích
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#101915] p-4 text-[15px] leading-relaxed text-zinc-100">
                    <div>
                      Khách hàng:{" "}
                      <span className="rounded bg-zinc-700 px-2 py-0.5 font-mono text-zinc-200">
                        {demoDone ? "███████████" : "Nguyễn Văn A"}
                      </span>
                    </div>
                    <div className="mt-2">
                      Điện thoại:{" "}
                      <span className="rounded bg-zinc-700 px-2 py-0.5 font-mono text-zinc-200">
                        {demoDone ? "████████████" : "0903 412 776"}
                      </span>
                    </div>
                    <div className="mt-2">
                      Email:{" "}
                      <span className="rounded bg-zinc-700 px-2 py-0.5 font-mono text-zinc-200">
                        {demoDone ? "██████████████████" : "an.nv@nhamay.vn"}
                      </span>
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Thông tin cá nhân đã được che thành khối █
                  </div>
                </motion.div>
              )}

              {activeIdx === 2 && (
                <motion.div
                  key={`layer-2-${runId}`}
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  className="space-y-4"
                >
                  <div className="rounded-lg border border-white/10 bg-[#101915] p-4 text-[15px] leading-relaxed text-zinc-100">
                    “Động cơ chạy ổn định nhưng{" "}
                    <mark className="rounded bg-amber-400/30 px-1.5 py-0.5 font-semibold text-amber-200">
                      giao phụ tùng chậm 2 ngày
                    </mark>
                    .”
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                      Chủ đề: {THEME_LABELS.delivery_communication}
                    </span>
                    <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
                      Cảm xúc: Hỗn hợp
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-xs font-semibold text-zinc-200 tabular-nums">
                      Độ tin cậy: 94%
                    </span>
                  </div>
                </motion.div>
              )}

              {activeIdx === 3 && (
                <motion.div
                  key={`layer-3-${runId}`}
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  className="space-y-4"
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-zinc-300">
                      Tổng phản hồi đã kiểm chứng
                    </span>
                    <span className="text-3xl font-bold text-emerald-300 tabular-nums">
                      <CountTo897 active={inView || runId > 0} instant={reducedMotion} />
                    </span>
                  </div>
                  <div className="grid grid-cols-4 items-end gap-3 pt-2" style={{ height: 110 }}>
                    {[
                      { h: 86, c: SENTIMENT_COLORS.positive, l: "Điều phối" },
                      { h: 66, c: SENTIMENT_COLORS.mixed, l: "Phản hồi" },
                      { h: 58, c: SENTIMENT_COLORS.mixed, l: "Giao hàng" },
                      { h: 52, c: SENTIMENT_COLORS.negative, l: "Sản phẩm" },
                    ].map((b, i) => (
                      <div key={b.l} className="flex flex-col items-center gap-1.5">
                        <motion.div
                          initial={reducedMotion ? undefined : { height: 8 }}
                          animate={reducedMotion ? undefined : { height: b.h }}
                          transition={{ duration: 0.45, delay: i * 0.08 }}
                          className="w-full rounded-t-md"
                          style={{ backgroundColor: b.c, height: reducedMotion ? b.h : undefined }}
                        />
                        <span className="text-xs text-zinc-300">{b.l}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-[15px] font-medium text-emerald-200">
                    Số đếm bằng truy vấn, không do AI đoán.
                  </div>
                </motion.div>
              )}

              {activeIdx === 4 && (
                <motion.div
                  key={`layer-4-${runId}`}
                  initial={reducedMotion ? undefined : { opacity: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1 }}
                  exit={reducedMotion ? undefined : { opacity: 0 }}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#101915] p-4">
                    <div>
                      <div className="text-xs text-zinc-400">Bản ghi REC_SC_00009</div>
                      <div className="mt-1 text-[15px] font-medium text-white">
                        Chủ đề: {THEME_LABELS.reported_product_concern} · Ưu tiên
                      </div>
                    </div>
                    <div className="relative inline-flex items-center gap-2 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-200">
                      <CheckCircle2 className="h-4 w-4" />
                      {demoDone ? "Đã phê duyệt ✓" : "Phê duyệt"}
                      {!reducedMotion && !demoDone && (
                        <MousePointer2 className="h-4 w-4 text-white" />
                      )}
                    </div>
                  </div>
                  {demoDone && (
                    <motion.div
                      initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
                      animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                      className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200"
                    >
                      Nhật ký kiểm toán: Kiểm duyệt viên đã phê duyệt nhãn REC_SC_00009 · Lưu vết thành công.
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
