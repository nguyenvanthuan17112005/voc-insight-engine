import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { THEME_LABELS } from "@/lib/api";
import "./HeroFeedbackBubbles.css";

interface BubbleCase {
  label: string;
  line1: string;
  line2: string;
  posTheme: string;
  posQuote: string;
  negTheme: string;
  negQuote: string;
  bottomTone?: "negative" | "review";
}

const CASES: BubbleCase[] = [
  {
    label: "Khảo sát",
    line1: "Báo giá rõ ràng,",
    line2: "nhưng tôi phải chờ quá lâu.",
    posTheme: THEME_LABELS.quotation_clarity,
    posQuote: "rõ ràng",
    negTheme: THEME_LABELS.response_time,
    negQuote: "chờ quá lâu",
  },
  {
    label: "Thư trao đổi",
    line1: "Giao hàng đúng hẹn,",
    line2: "nhưng thiếu tài liệu kỹ thuật.",
    posTheme: THEME_LABELS.delivery_communication,
    posQuote: "đúng hẹn",
    negTheme: THEME_LABELS.product_documentation,
    negQuote: "thiếu tài liệu kỹ thuật",
  },
  {
    label: "Phiếu dịch vụ",
    line1: "Kỹ thuật viên hỗ trợ tận tình,",
    line2: "nhưng phần còn lại cần trao đổi thêm.",
    posTheme: THEME_LABELS.service_coordination,
    posQuote: "hỗ trợ tận tình",
    negTheme: "Ý chưa rõ chủ đề",
    negQuote: "cần trao đổi thêm",
    bottomTone: "review",
  },
];

const BUBBLE_PATH =
  "M40 2H400Q438 2 438 40V139Q438 177 400 177H130L79 214Q69 221 69 209V177H40Q2 177 2 139V40Q2 2 40 2Z";

const EXTRUDE_DEPTH = 14;
const EXTRUDE_LAYERS = Array.from({ length: EXTRUDE_DEPTH }, (_, i) => i - EXTRUDE_DEPTH);

function fitFontSize(text: string, base: number): number {
  if (text.length > 29) return Math.min(base, 19);
  if (text.length > 22) return Math.min(base, 21);
  return base;
}

export interface BubbleStack3DProps {
  caseIndex?: number;
  yaw?: number;
  pitch?: number;
  spread?: number;
  stage?: "collect" | "filter" | "understand";
  dark?: boolean;
  interactive?: boolean;
  compact?: boolean;
  moving?: boolean;
  idPrefix?: string;
  onYawChange?: (yaw: number) => void;
  onInteract?: () => void;
}

export function BubbleStack3D({
  caseIndex = 0,
  yaw = -13,
  pitch,
  spread = 1,
  stage = "understand",
  dark = false,
  interactive = true,
  compact = false,
  moving = false,
  idPrefix = "hero",
  onYawChange,
  onInteract,
}: BubbleStack3DProps) {
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startYaw: number } | null>(null);
  const [localMoving, setLocalMoving] = useState(false);

  const current = CASES[caseIndex % CASES.length];
  const isFolded = spread <= 0.05;
  const clampYaw = (v: number) => Math.min(32, Math.max(-32, v));

  const isNeutralCollect = stage === "collect";
  const isReviewBottom = !isNeutralCollect && current.bottomTone === "review";
  const showThemes = stage === "understand";

  const sheets = [
    // j = 0: Tiêu cực hoặc Cần xem xét (bottom/back layer)
    {
      lo: isNeutralCollect ? "#334155" : isReviewBottom ? "#475569" : "#FB7185",
      hi: isNeutralCollect ? "#1E293B" : isReviewBottom ? "#334155" : "#E11D48",
      edge: isNeutralCollect ? "#0F172A" : isReviewBottom ? "#1E293B" : "#9F1239",
      ink: "#FFFFFF",
      stroke: "rgba(255,255,255,0.45)",
      kind: isNeutralCollect ? "Phiếu & phản hồi" : isReviewBottom ? "Cần xem xét" : "Tiêu cực",
      primary: showThemes ? current.negTheme : isNeutralCollect ? "Dữ liệu chưa phân loại" : "Ghi nhận góp ý",
      secondary: `“${current.negQuote}”`,
      isRoot: false,
    },
    // j = 1: Tích cực (middle layer)
    {
      lo: isNeutralCollect ? "#475569" : "#10B981",
      hi: isNeutralCollect ? "#334155" : "#047857",
      edge: isNeutralCollect ? "#1E293B" : "#065F46",
      ink: "#FFFFFF",
      stroke: "rgba(255,255,255,0.45)",
      kind: isNeutralCollect ? "Email & khảo sát" : "Tích cực",
      primary: showThemes ? current.posTheme : isNeutralCollect ? "Đã che [PHONE] / [EMAIL]" : "Ghi nhận điểm tốt",
      secondary: `“${current.posQuote}”`,
      isRoot: false,
    },
    // j = 2: Phản hồi gốc (front layer)
    {
      lo: dark ? "#1B1F27" : "#FFFFFF",
      hi: dark ? "#111318" : "#F1F5F9",
      edge: dark ? "#3F3F46" : "#94A3B8",
      ink: dark ? "#F4F4F5" : "#0F172A",
      stroke: dark ? "rgba(255,255,255,0.22)" : "rgba(15,23,42,0.14)",
      kind: "Phản hồi gốc",
      primary: current.line1,
      secondary: current.line2,
      isRoot: true,
    },
  ];

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    sceneRef.current?.setPointerCapture(e.pointerId);
    onInteract?.();
    setLocalMoving(true);
    dragRef.current = { startX: e.clientX, startYaw: yaw };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !dragRef.current) return;
    const next = dragRef.current.startYaw + (e.clientX - dragRef.current.startX) * 0.22;
    onYawChange?.(clampYaw(next));
  };

  const handleLostPointerCapture = () => {
    dragRef.current = null;
    setLocalMoving(false);
  };

  const handleSceneKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onInteract?.();
      onYawChange?.(clampYaw(yaw - 8));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onInteract?.();
      onYawChange?.(clampYaw(yaw + 8));
    }
  };

  const bottomAriaKind = current.bottomTone === "review" ? "Cần xem xét" : "Tiêu cực";
  const ariaSummary = `${current.label}: ${current.line1} ${current.line2} Tích cực: ${current.posTheme} (${current.posQuote}). ${bottomAriaKind}: ${current.negTheme} (${current.negQuote}).`;

  return (
    <div
      ref={sceneRef}
      role="img"
      tabIndex={interactive ? 0 : undefined}
      aria-live={interactive ? "polite" : undefined}
      aria-label={ariaSummary}
      onPointerDown={interactive ? handlePointerDown : undefined}
      onPointerMove={interactive ? handlePointerMove : undefined}
      onLostPointerCapture={interactive ? handleLostPointerCapture : undefined}
      onKeyDown={interactive ? handleSceneKeyDown : undefined}
      className={`hfb-scene ${compact ? "hfb-scene--compact" : ""} ${
        interactive ? "" : "hfb-scene--static"
      } ${isFolded ? "hfb-fold" : ""} ${moving || localMoving ? "hfb-moving" : ""} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)]`}
    >
      <div
        className="hfb-form"
        style={
          {
            "--hfb-y": `${yaw}deg`,
            "--hfb-x": pitch !== undefined ? `${pitch}deg` : undefined,
            "--hfb-spread": spread,
          } as CSSProperties
        }
      >
        {sheets.map((sheet, j) => {
          const gradId = `hfb-g-${idPrefix}-${caseIndex}-${j}-${dark ? "d" : "l"}`;
          const primarySize = fitFontSize(sheet.primary, sheet.isRoot ? 25 : 26);
          const secondarySize = fitFontSize(sheet.secondary, sheet.isRoot ? 23 : 22);

          return (
            <div
              key={`${caseIndex}-${j}`}
              className="hfb-sheet"
              style={{ "--i": j - 1, "--j": j } as CSSProperties}
            >
              {/* 14 Extruded depth layers */}
              {EXTRUDE_LAYERS.map((z, k) => (
                <svg
                  key={z}
                  viewBox="0 0 440 220"
                  aria-hidden="true"
                  style={{ transform: `translateZ(${z}px)` }}
                >
                  <path
                    d={BUBBLE_PATH}
                    fill={sheet.edge}
                    stroke={k === 0 ? "rgba(16,46,38,0.28)" : sheet.edge}
                  />
                </svg>
              ))}

              {/* Top face with gradient + crisp Vietnamese SVG labels */}
              <svg viewBox="0 0 440 220" aria-hidden="true">
                <defs>
                  <linearGradient id={gradId} x2="0.8" y2="1">
                    <stop stopColor={sheet.lo} />
                    <stop offset="1" stopColor={sheet.hi} />
                  </linearGradient>
                </defs>
                <path
                  d={BUBBLE_PATH}
                  fill={`url(#${gradId})`}
                  stroke={sheet.stroke}
                  strokeWidth="2"
                />
                <g fill={sheet.ink}>
                  <text
                    x="32"
                    y="44"
                    fontSize="17"
                    fontWeight="700"
                    letterSpacing="-0.3"
                  >
                    {sheet.kind}
                  </text>
                  <text
                    x="32"
                    y="95"
                    fontSize={primarySize}
                    fontWeight="700"
                    letterSpacing="-0.45"
                  >
                    {sheet.primary}
                  </text>
                  <text
                    x="32"
                    y="133"
                    fontSize={secondarySize}
                    fontWeight={sheet.isRoot ? 700 : 400}
                    letterSpacing="-0.35"
                  >
                    {sheet.secondary}
                  </text>
                  <path
                    transform="translate(375 23) scale(1.3)"
                    opacity="0.7"
                    d="M0 0H14V12L7 20H2L7 12H0ZM19 0H33V12L26 20H21L26 12H19Z"
                  />
                </g>
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HeroFeedbackBubbles({
  dark = false,
  onExplore,
}: {
  dark?: boolean;
  onExplore?: () => void;
}) {
  const [activeCase, setActiveCase] = useState<number>(0);
  const [folded, setFolded] = useState<boolean>(false);
  const [yaw, setYaw] = useState<number>(-13);

  const handleToggleFold = () => {
    setFolded((f) => !f);
  };

  const handleSwapAngle = () => {
    if (folded) setFolded(false);
    setYaw((y) => (y < 0 ? 22 : -13));
  };

  return (
    <div className="hfb-wrap px-5 pt-8 pb-6 sm:px-8 sm:pt-12 sm:pb-8">
      <div className="flex flex-col items-stretch gap-8 lg:flex-row lg:items-center lg:gap-10">
        {/* Left editorial copy & controls */}
        <div className="relative z-10 w-full lg:w-[46%]">
          <div className="text-[13px] font-medium text-[var(--pub-accent)]">
            Voice of Customer
          </div>

          <h1 className="font-display mt-4 text-4xl leading-[1.02] font-bold tracking-[-0.04em] text-[var(--pub-text)] sm:text-6xl lg:text-[68px]">
            VoC{" "}
            <span className="block text-[0.82em] font-semibold text-[var(--pub-text-secondary)]">
              Insight Engine
            </span>
          </h1>

          <p className="mt-5 max-w-[28em] text-base leading-relaxed text-[var(--pub-text-secondary)] sm:text-lg">
            Một phản hồi có thể vừa khen, vừa góp ý. Song Nhật tách từng ý theo chủ đề và giữ lại câu gốc để nhân viên đối chiếu.
          </p>

          {/* 3 Example selector tabs */}
          <div
            role="group"
            aria-label="Chọn ví dụ phản hồi"
            className="mt-7 flex flex-wrap gap-5"
          >
            {CASES.map((c, idx) => {
              const pressed = activeCase === idx;
              return (
                <button
                  key={c.label}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setActiveCase(idx)}
                  className={`min-h-11 cursor-pointer border-b-2 py-1.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0 ${
                    pressed
                      ? "border-[var(--pub-accent)] font-semibold text-[var(--pub-accent)]"
                      : "border-transparent text-[var(--pub-text-secondary)] hover:text-[var(--pub-text)]"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          {/* Fold / Unfold & Angle Controls */}
          <div className="mt-5 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={handleToggleFold}
              className="min-h-11 cursor-pointer rounded-lg bg-[var(--pub-accent)] px-5 py-3 text-sm font-semibold text-[var(--pub-accent-ink)] transition duration-150 hover:bg-[var(--pub-accent-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] focus-visible:ring-offset-2"
            >
              {folded ? "Tách từng ý" : "Gộp về câu gốc"}
            </button>

            <button
              type="button"
              onClick={handleSwapAngle}
              className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-[var(--pub-text)] underline underline-offset-4 transition-colors hover:text-[var(--pub-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0"
            >
              Đổi góc nhìn
            </button>
          </div>
        </div>

        {/* Right 3D Interactive Bubble Scene */}
        <div className="w-full lg:w-[54%]">
          <BubbleStack3D
            caseIndex={activeCase}
            yaw={yaw}
            spread={folded ? 0 : 1}
            stage="understand"
            dark={dark}
            interactive
            idPrefix="hero"
            onYawChange={setYaw}
            onInteract={() => {
              if (folded) setFolded(false);
            }}
          />

          <div className="mt-2 flex items-center justify-end text-[13px] text-[var(--pub-text-secondary)]">
            <span>Dữ liệu minh họa</span>
          </div>
        </div>
      </div>

      {/* Scene 0 bottom bar */}
      <div className="mt-6 flex items-center justify-between border-t border-[var(--pub-border)] pt-4 text-[13px] text-[var(--pub-text-secondary)]">
        <button
          type="button"
          onClick={onExplore}
          className="inline-flex min-h-11 cursor-pointer items-center font-medium text-[var(--pub-text)] transition-colors hover:text-[var(--pub-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0"
        >
          Khám phá ↓
        </button>
        <span>Kéo để xoay mô hình</span>
      </div>
    </div>
  );
}
