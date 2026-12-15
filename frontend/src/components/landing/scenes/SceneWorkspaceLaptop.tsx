import { useRef, useState, type PointerEvent } from "react";
import { motion, useInView, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { VI_VN } from "@/locales/vi-VN";
import { PUB_EASE, PublicPageFrame } from "@/components/landing/GridShell";
import overviewLight from "@/assets/landing-shots/overview-light.png";
import overviewDark from "@/assets/landing-shots/overview-dark.png";
import reviewLight from "@/assets/landing-shots/review-light.png";
import reviewDark from "@/assets/landing-shots/review-dark.png";
import copilotLight from "@/assets/landing-shots/copilot-light.png";
import copilotDark from "@/assets/landing-shots/copilot-dark.png";
import "./SceneWorkspaceLaptop.css";

const SHOTS: Record<WorkspaceTab["id"], { light: string; dark: string }> = {
  overview: { light: overviewLight, dark: overviewDark },
  review: { light: reviewLight, dark: reviewDark },
  copilot: { light: copilotLight, dark: copilotDark },
};

interface WorkspaceTab {
  id: "overview" | "review" | "copilot";
  label: string;
  desc: string;
  alt: string;
}

const WORKSPACE_TABS: WorkspaceTab[] = [
  {
    id: "overview",
    label: VI_VN.nav.overview,
    desc: "Theo dõi số phản hồi hợp lệ, số vụ việc và khách hàng định danh trên các biểu đồ phân tách rõ theo chủ đề và cảm xúc.",
    alt: "Màn hình Tổng quan của hệ thống Song Nhật với số liệu đã làm mờ",
  },
  {
    id: "review",
    label: VI_VN.nav.review,
    desc: "Mỗi gợi ý phân loại của AI đều kèm bằng chứng từ câu gốc. Kiểm duyệt viên có thể chấp nhận, chỉnh sửa nhãn hoặc từ chối kèm lý do.",
    alt: "Màn hình Kiểm duyệt AI của hệ thống Song Nhật với số liệu đã làm mờ",
  },
  {
    id: "copilot",
    label: VI_VN.nav.copilot,
    desc: "Hỏi đáp bằng tiếng Việt tự nhiên ngay trên dữ liệu phản hồi. Mọi con số trả về đều qua kiểm tra khớp với cơ sở dữ liệu.",
    alt: "Màn hình Trợ lý phân tích AI của hệ thống Song Nhật với số liệu đã làm mờ",
  },
];

export function SceneWorkspaceLaptop({ dark = false }: { dark?: boolean }) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab["id"]>("overview");
  const sectionRef = useRef<HTMLElement | null>(null);
  const inView = useInView(sectionRef, { once: true, amount: 0.2 });
  const reduced = Boolean(useReducedMotion());

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rotateY = useSpring(rawX, { stiffness: 120, damping: 20 });
  const rotateX = useSpring(rawY, { stiffness: 120, damping: 20 });

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced) return;
    if (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    rawX.set(nx * 7);
    rawY.set(-ny * 4);
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const current = WORKSPACE_TABS.find((t) => t.id === activeTab) ?? WORKSPACE_TABS[0];
  const imgSrc = SHOTS[current.id][dark ? "dark" : "light"];

  return (
    <section
      id="scene-workspace"
      ref={sectionRef}
      className="border-t border-[var(--pub-border)] bg-[var(--pub-bg)]"
    >
      <PublicPageFrame className="w-full px-5 py-20 sm:px-8 lg:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[var(--pub-text)] [text-wrap:balance] sm:text-5xl lg:text-[50px] lg:leading-[1.1]">
            Ba màn hình nhân viên dùng hằng ngày
          </h2>
        </div>

        {/* Centered Large CSS 3D Laptop */}
        <motion.div
          className="mt-7"
          initial={reduced ? false : { opacity: 0, y: 24 }}
          animate={reduced || inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{ duration: 0.5, ease: PUB_EASE }}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div className="swl-stage">
            <motion.div
              className="swl-laptop"
              style={reduced ? undefined : { rotateY, rotateX }}
            >
              <div className="swl-lid">
                <div className="swl-bezel">
                  <div className="swl-camera" aria-hidden="true" />
                  <div className="swl-screen">
                    <img src={imgSrc} alt={current.alt} loading="lazy" />
                  </div>
                </div>
              </div>
              <div className="swl-base" aria-hidden="true">
                <div className="swl-notch" />
              </div>
            </motion.div>
          </div>
          <p className="text-center text-[13px] text-[var(--pub-text-secondary)]">
            Ảnh chụp giao diện thực tế (số liệu đã làm mờ)
          </p>
        </motion.div>

        {/* Underline tab switcher (single scrollable row on mobile) + 1-line description below laptop */}
        <div className="mx-auto mt-8 max-w-2xl text-center">
          <div
            role="tablist"
            aria-label="Chọn màn hình không gian làm việc"
            className="flex flex-nowrap items-center justify-start gap-5 overflow-x-auto whitespace-nowrap px-1 sm:justify-center sm:gap-6"
          >
            {WORKSPACE_TABS.map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-11 shrink-0 cursor-pointer border-b-2 pb-1.5 font-display text-base transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0 ${
                    selected
                      ? "border-[var(--pub-accent)] font-semibold text-[var(--pub-accent)]"
                      : "border-transparent text-[var(--pub-text-secondary)] hover:text-[var(--pub-text)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-base leading-relaxed text-[var(--pub-text-secondary)]">
            {current.desc}
          </p>
        </div>
      </PublicPageFrame>
    </section>
  );
}
