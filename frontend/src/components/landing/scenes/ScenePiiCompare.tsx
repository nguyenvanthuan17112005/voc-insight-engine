import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { ClipboardList, GripVertical, Mail, Wrench } from "lucide-react";
import { THEME_LABELS } from "@/lib/api";
import { PUB_EASE, PublicPageFrame } from "@/components/landing/GridShell";

interface PiiSample {
  id: string;
  label: string;
  rawParts: { text: string; pii?: "PHONE" | "EMAIL" }[];
  maskedParts: { text: string; badge?: "PHONE" | "EMAIL" }[];
  theme: string;
  sentiment: "Tích cực" | "Tiêu cực";
}

const PII_SAMPLES: (PiiSample & { icon: typeof ClipboardList })[] = [
  {
    id: "survey",
    label: "Khảo sát",
    icon: ClipboardList,
    rawParts: [
      { text: "Anh gọi lại số " },
      { text: "09xx xxx xxx", pii: "PHONE" },
      { text: " giúp tôi, báo giá gửi vào " },
      { text: "ten@congty.vn", pii: "EMAIL" },
      { text: " chờ 3 ngày chưa thấy phản hồi." },
    ],
    maskedParts: [
      { text: "Anh gọi lại số " },
      { text: "[PHONE]", badge: "PHONE" },
      { text: " giúp tôi, báo giá gửi vào " },
      { text: "[EMAIL]", badge: "EMAIL" },
      { text: " chờ 3 ngày chưa thấy phản hồi." },
    ],
    theme: THEME_LABELS.response_time,
    sentiment: "Tiêu cực",
  },
  {
    id: "email",
    label: "Thư trao đổi",
    icon: Mail,
    rawParts: [
      { text: "Xác nhận giao đúng hẹn, bản vẽ gửi về " },
      { text: "kythuat@congty.vn", pii: "EMAIL" },
      { text: " nhưng còn thiếu tài liệu hướng dẫn lắp đặt." },
    ],
    maskedParts: [
      { text: "Xác nhận giao đúng hẹn, bản vẽ gửi về " },
      { text: "[EMAIL]", badge: "EMAIL" },
      { text: " nhưng còn thiếu tài liệu hướng dẫn lắp đặt." },
    ],
    theme: THEME_LABELS.product_documentation,
    sentiment: "Tiêu cực",
  },
  {
    id: "ticket",
    label: "Phiếu dịch vụ",
    icon: Wrench,
    rawParts: [
      { text: "Kỹ thuật viên hỗ trợ tận tình, liên hệ nghiệm thu qua " },
      { text: "09xx xxx xxx", pii: "PHONE" },
      { text: " trong ngày." },
    ],
    maskedParts: [
      { text: "Kỹ thuật viên hỗ trợ tận tình, liên hệ nghiệm thu qua " },
      { text: "[PHONE]", badge: "PHONE" },
      { text: " trong ngày." },
    ],
    theme: THEME_LABELS.service_coordination,
    sentiment: "Tích cực",
  },
];

export function ScenePiiCompare() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [split, setSplit] = useState(50);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const inView = useInView(stageRef, { once: true, amount: 0.2 });
  const reduced = Boolean(useReducedMotion());

  const current = PII_SAMPLES[activeIdx];
  const clampSplit = (v: number) => Math.min(95, Math.max(5, Math.round(v)));

  const updateFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(clampSplit(pct));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    stageRef.current?.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleSliderKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplit((s) => clampSplit(s - 5));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplit((s) => clampSplit(s + 5));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSplit(5);
    } else if (e.key === "End") {
      e.preventDefault();
      setSplit(95);
    }
  };

  return (
    <section
      id="scene-pii"
      className="border-t border-[#27272A] bg-[#111318] text-[#F4F4F5] dark:bg-[#161A21]"
    >
      <PublicPageFrame className="w-full px-5 py-20 sm:px-8 lg:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="text-[13px] font-medium text-emerald-300">
            Trước khi phân tích
          </div>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#F4F4F5] [text-wrap:balance] sm:text-5xl lg:text-[50px] lg:leading-[1.1]">
            Số điện thoại và email được che trước khi AI đọc
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[#A1A1AA]">
            Thông tin liên hệ được thay bằng [PHONE], [EMAIL] và [NAME] trước khi AI xử lý, giảm lộ thông tin cá nhân mà vẫn giữ ngữ&nbsp;cảnh phản&nbsp;hồi.
          </p>

          <div
            role="group"
            aria-label="Chọn kênh phản hồi minh họa"
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            {PII_SAMPLES.map((sample, idx) => {
              const pressed = idx === activeIdx;
              const Icon = sample.icon;
              return (
                <button
                  key={sample.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setActiveIdx(idx)}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 md:min-h-0 ${
                    pressed
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                      : "border-[#27272A] bg-[#1B1F27] text-[#A1A1AA] hover:text-[#F4F4F5]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{sample.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Full-width App Window with Vertical Comparison Slider */}
        <motion.div
          className="mx-auto mt-8 max-w-[1100px]"
          initial={reduced ? false : { opacity: 0, y: 24 }}
          animate={reduced || inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{ duration: 0.5, ease: PUB_EASE }}
        >
            <div className="overflow-hidden rounded-xl border border-[#27272A] bg-[#1B1F27]">
              {/* Window chrome */}
              <div className="flex items-center justify-between border-b border-[#27272A] bg-[#161A21] px-4 py-3">
                <div className="flex items-center gap-2" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3F3F46]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3F3F46]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3F3F46]" />
                </div>
                <span className="text-[13px] font-medium text-[#A1A1AA]">
                  Bộ lọc ẩn danh Song Nhật · {current.label}
                </span>
                <span className="text-[13px] text-[#A1A1AA]">Dữ liệu minh họa</span>
              </div>

              {/* Comparison Stage: raw layer stays in normal flow so container grows naturally */}
              <div
                ref={stageRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onLostPointerCapture={handlePointerUp}
                onPointerUp={handlePointerUp}
                className="relative select-none touch-pan-y cursor-ew-resize"
              >
                {/* Left layer (in-flow): Original with raw PII */}
                <div
                  aria-label="Văn bản gốc trước khi che thông tin"
                  className="relative flex flex-col justify-between bg-[#1B1F27] p-6 sm:p-8"
                  style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
                >
                  <div>
                    <div className="text-[13px] font-medium text-[#A1A1AA]">
                      Trước khi che (văn bản gốc)
                    </div>
                    <p className="mt-4 text-lg leading-relaxed text-[#F4F4F5] sm:text-xl">
                      {current.rawParts.map((part, i) =>
                        part.pii ? (
                          <span
                            key={i}
                            className={`mx-0.5 inline-block whitespace-nowrap rounded bg-rose-500/20 px-1.5 py-0.5 text-center font-mono text-base text-rose-300 ring-1 ring-rose-500/40 ${
                              part.pii === "EMAIL" ? "min-w-[17ch]" : "min-w-[13ch]"
                            }`}
                          >
                            {part.text}
                          </span>
                        ) : (
                          <span key={i}>{part.text}</span>
                        ),
                      )}
                    </p>
                  </div>
                  <div className="mt-6 flex min-h-[30px] items-center text-[13px] text-[#A1A1AA]">
                    Chứa thông tin liên hệ cá nhân
                  </div>
                </div>

                {/* Right layer (overlay): Masked + Theme Label */}
                <div
                  aria-label="Văn bản sau khi che thông tin cá nhân"
                  className="absolute inset-0 flex flex-col justify-between bg-[#141A18] p-6 sm:p-8"
                  style={{ clipPath: `inset(0 0 0 ${split}%)` }}
                >
                  <div>
                    <div className="text-[13px] font-medium text-emerald-300">
                      Sau khi che ([PHONE] / [EMAIL])
                    </div>
                    <p className="mt-4 text-lg leading-relaxed text-[#F4F4F5] sm:text-xl">
                      {current.maskedParts.map((part, i) =>
                        part.badge ? (
                          <span
                            key={i}
                            className={`mx-0.5 inline-block whitespace-nowrap rounded bg-emerald-500/20 px-1.5 py-0.5 text-center font-mono text-base font-semibold text-emerald-300 ring-1 ring-emerald-500/40 ${
                              part.badge === "EMAIL" ? "min-w-[17ch]" : "min-w-[13ch]"
                            }`}
                          >
                            [{part.badge}]
                          </span>
                        ) : (
                          <span key={i}>{part.text}</span>
                        ),
                      )}
                    </p>
                  </div>

                  <div className="mt-6 flex min-h-[30px] flex-wrap items-center gap-2.5">
                    <span className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-[13px] font-medium text-emerald-300">
                      {current.theme}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-1 text-[13px] font-medium ${
                        current.sentiment === "Tích cực"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {current.sentiment}
                    </span>
                  </div>
                </div>

                {/* Draggable Vertical Handle */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Thanh kéo so sánh trước và sau khi che thông tin"
                  aria-valuemin={5}
                  aria-valuemax={95}
                  aria-valuenow={split}
                  onKeyDown={handleSliderKeyDown}
                  style={{ left: `${split}%` }}
                  className="absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-emerald-400 focus-visible:outline-none"
                >
                  <div className="absolute top-1/2 left-1/2 flex h-10 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-lg border border-emerald-400 bg-[#0B0F0E] text-emerald-300 shadow-md">
                    <GripVertical className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#27272A] bg-[#161A21] px-4 py-2.5 text-[13px] text-[#A1A1AA]">
                <span>Kéo thanh dọc hoặc dùng phím mũi tên ← / → để so sánh</span>
                <span className="font-mono">{split}%</span>
              </div>
            </div>
          </motion.div>
      </PublicPageFrame>
    </section>
  );
}
