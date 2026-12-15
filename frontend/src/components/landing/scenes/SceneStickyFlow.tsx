import { motion, useReducedMotion } from "motion/react";
import { PUB_EASE, PublicPageFrame } from "@/components/landing/GridShell";

export function SceneStickyFlow() {
  const reduced = Boolean(useReducedMotion());

  const steps = [
    {
      num: "1",
      title: "Nhận phản hồi",
      desc: "Từ ba nguồn đã được phép xuất.",
      evidence: (
        <div className="mt-4 flex flex-wrap gap-2 md:justify-center">
          {["Khảo sát", "Thư trao đổi", "Phiếu dịch vụ"].map((src) => (
            <span
              key={src}
              className="rounded-md border border-[var(--pub-strip-border)] bg-[var(--pub-strip-surface)] px-2.5 py-1 text-[13px] font-medium text-[var(--pub-strip-text)]"
            >
              {src}
            </span>
          ))}
        </div>
      ),
    },
    {
      num: "2",
      title: "Che và gắn nhãn",
      desc: "AI gợi ý, nhân viên duyệt.",
      evidence: (
        <div className="mt-4 w-full rounded-lg border border-[var(--pub-strip-border)] bg-[var(--pub-strip-surface)] px-3 py-2 font-mono text-[13px] text-[var(--pub-strip-text)]">
          <span>gọi lại số </span>
          <span className="text-[var(--pub-strip-muted)] line-through">09xx xxx xxx</span>
          <span> </span>
          <span className="font-semibold text-emerald-400">[PHONE]</span>
        </div>
      ),
    },
    {
      num: "3",
      title: "Đọc kết quả",
      desc: "Theo 6 chủ đề, có trích nguồn.",
      evidence: (
        <div className="mt-4 flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--pub-strip-border)] bg-[var(--pub-strip-surface)] px-3 py-2 text-[13px]">
          <span className="text-[var(--pub-strip-text)]">Thời gian phản hồi · Tiêu cực</span>
          <span className="rounded border border-[var(--pub-strip-border)] px-2 py-0.5 font-mono text-emerald-300">
            [VD-03]
          </span>
        </div>
      ),
    },
  ];

  return (
    <section
      id="scene-flow"
      className="border-t border-[var(--pub-strip-border)] bg-[var(--pub-strip-bg)] text-[var(--pub-strip-text)]"
    >
      <PublicPageFrame className="px-5 py-14 sm:px-8 sm:py-16">
        <p className="text-sm font-medium text-[var(--pub-strip-muted)] md:text-center">
          Cách hệ thống xử lý một phản hồi
        </p>

        <ol className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
          {steps.map((step, idx) => {
            const hasNext = idx < steps.length - 1;
            return (
              <motion.li
                key={step.num}
                initial={reduced ? false : { opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: reduced ? 0 : 0.35,
                  delay: reduced ? 0 : idx * 0.08,
                  ease: PUB_EASE,
                }}
                className="relative flex flex-row items-start gap-4 md:flex-col md:items-center md:text-center md:gap-0"
              >
                {/* Vertical connector line on mobile (< 768px) */}
                {hasNext && (
                  <span
                    aria-hidden="true"
                    className="absolute top-7 left-[13.5px] -bottom-8 w-px bg-[var(--pub-strip-border)] md:hidden"
                  />
                )}

                {/* Horizontal connector line on desktop (>= 768px) */}
                {hasNext && (
                  <span
                    aria-hidden="true"
                    className="hidden md:block md:absolute md:top-[13.5px] md:left-1/2 md:right-[calc(-50%-2.5rem)] md:h-px md:bg-[var(--pub-strip-border)]"
                  />
                )}

                {/* 28px step number circle */}
                <span className="relative z-10 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--pub-strip-border)] bg-[var(--pub-strip-bg)] text-[13px] font-medium text-[var(--pub-strip-muted)]">
                  {step.num}
                </span>

                <div className="min-w-0 flex-1 md:mt-5">
                  <h2 className="font-display text-[20px] font-semibold leading-snug text-[var(--pub-strip-text)]">
                    {step.title}
                  </h2>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--pub-strip-muted)]">
                    {step.desc}
                  </p>
                  {step.evidence}
                </div>
              </motion.li>
            );
          })}
        </ol>
      </PublicPageFrame>
    </section>
  );
}
