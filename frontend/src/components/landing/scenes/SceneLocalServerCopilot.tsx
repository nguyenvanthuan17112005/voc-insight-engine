import { useRef } from "react";
import { Cpu, Database, Server } from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { THEME_LABELS } from "@/lib/api";
import { PUB_EASE, PublicPageFrame } from "@/components/landing/GridShell";
import "./SceneLocalServerCopilot.css";

const SERVER_UNITS = [
  { id: "1U", label: "Máy chủ Python (stdlib)", icon: Server },
  { id: "2U", label: "Kho dữ liệu SQLite", icon: Database },
  { id: "3U", label: "AI cục bộ (Ollama)", icon: Cpu },
];

export function SceneLocalServerCopilot() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inView = useInView(sectionRef, { amount: 0.25 });
  const entered = useInView(sectionRef, { once: true, amount: 0.2 });
  const reduced = Boolean(useReducedMotion());

  const showBubbles = reduced || entered;

  return (
    <section
      id="scene-copilot"
      ref={sectionRef}
      className="border-t border-emerald-800/40 bg-emerald-700 text-white dark:bg-emerald-900"
    >
      <PublicPageFrame className="w-full px-5 py-20 sm:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Heading, description */}
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-white [text-wrap:balance] sm:text-5xl lg:text-[50px] lg:leading-[1.1]">
              Hỏi bằng tiếng&nbsp;Việt, câu trả lời kèm phản&nbsp;hồi gốc
            </h2>
            <p className="mt-4 text-base leading-relaxed text-emerald-50">
              Hỏi đáp trực tiếp trên máy chủ nội bộ, không gửi dữ liệu ra ngoài; mọi câu trả lời đều gắn mã phản&nbsp;hồi gốc để đối chiếu.
            </p>
            <p className="mt-3 text-base leading-relaxed text-emerald-50">
              Con số được hệ thống đếm trên toàn bộ dữ liệu; AI chỉ diễn đạt, không tự tạo số liệu.
            </p>
          </div>

          {/* Right: CSS 3D Local Rack Server + 2 Spring Chat Bubbles */}
          <motion.div
            className="lg:col-span-7"
            initial={reduced ? false : { opacity: 0, y: 24 }}
            animate={showBubbles ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
            transition={{ duration: 0.5, ease: PUB_EASE }}
          >
            <div className="flex flex-col items-center gap-6">
              {/* 3D Local Rack Server */}
              <div className={`slsc-stage w-full ${!inView || reduced ? "slsc-paused" : ""}`}>
                <div className="slsc-rack" aria-label="Mô hình máy chủ rack nội bộ chạy AI cục bộ">
                  <div className="slsc-rack-header">
                    <span>Máy chủ nội bộ Song Nhật</span>
                    <span>127.0.0.1</span>
                  </div>
                  {SERVER_UNITS.map((unit, idx) => {
                    const UIcon = unit.icon;
                    return (
                      <div key={unit.id} className="slsc-blade">
                        <div className="flex items-center gap-2.5">
                          <UIcon className="h-4 w-4 shrink-0 text-slate-200" strokeWidth={1.75} aria-hidden="true" />
                          <span className="text-[13px] font-medium text-slate-100">
                            {unit.label}
                          </span>
                        </div>
                        <div className="slsc-leds" aria-hidden="true">
                          <span className={`slsc-led slsc-led--${idx + 1}`} />
                          <span className="slsc-led" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2 Chat Bubbles popping in sequentially */}
              <div className="w-full max-w-lg space-y-3">
                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 14, scale: 0.96 }}
                  animate={showBubbles ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 14, scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 260, damping: 24, delay: reduced ? 0 : 0.12 }}
                  className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-white px-4 py-3 text-base font-medium text-slate-900 shadow-sm"
                >
                  Khách hàng phàn nàn gì nhiều nhất?
                </motion.div>

                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 14, scale: 0.96 }}
                  animate={showBubbles ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 14, scale: 0.96 }}
                  transition={{ type: "spring", stiffness: 260, damping: 24, delay: reduced ? 0 : 0.3 }}
                  className="mr-auto max-w-[92%] rounded-2xl rounded-bl-sm border border-emerald-400/35 bg-[#0B2A22] px-4 py-3.5 text-base text-white shadow-md"
                >
                  <p className="leading-relaxed">
                    Nhóm phản&nbsp;hồi nổi bật thuộc chủ đề{" "}
                    <strong className="font-semibold text-emerald-200">
                      {THEME_LABELS.delivery_communication}
                    </strong>{" "}
                    và{" "}
                    <strong className="font-semibold text-emerald-200">
                      {THEME_LABELS.response_time}
                    </strong>
                    , tập trung vào tiến độ giao hàng và thời gian báo giá.
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-400/25 pt-2 text-[13px]">
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-emerald-400/40 bg-emerald-950 px-2 py-0.5 font-mono text-emerald-100">
                        [VD-03]
                      </span>
                      <span className="rounded border border-emerald-400/40 bg-emerald-950 px-2 py-0.5 font-mono text-emerald-100">
                        [VD-07]
                      </span>
                    </div>
                    <span className="text-emerald-100">Dữ liệu minh họa</span>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      </PublicPageFrame>
    </section>
  );
}
