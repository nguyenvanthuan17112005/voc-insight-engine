import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ChevronDown } from "lucide-react";
import {
  ARCHITECTURE_LAYERS,
  PILLARS_SAMPLE,
  SHOWCASE_SAMPLE,
  TOPIC_BASE_COUNTS,
} from "@/data/landingSample";
import { PUB_EASE, SectionPill } from "./GridShell";

function LayerVisualPanel({ idx }: { idx: number }) {
  if (idx === 0) {
    return (
      <div className="mt-5 space-y-2.5">
        {SHOWCASE_SAMPLE.explorerRows.map((row) => (
          <div
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] px-3.5 py-2.5 text-sm"
          >
            <span className="font-medium text-[#1C1D1F]">
              <span className="mr-2 font-mono text-[13px] text-[#3B5BDB]">{row.channel}</span>
              {row.prefix}
              {row.highlight}
              {row.suffix}
            </span>
            <span className="rounded-full bg-[#EBFBEE] px-2.5 py-0.5 text-[12px] font-medium text-[#1F6B30]">
              Hợp lệ
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (idx === 1) {
    return (
      <div className="mt-5 space-y-3 rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] p-4">
        <div className="text-[13px] font-medium text-[#5A5D65]">
          {PILLARS_SAMPLE.privacy.label}
        </div>
        <div className="rounded-lg border border-[#E8E8EA] bg-white px-3.5 py-2.5 font-mono text-sm text-[#1C1D1F]">
          {PILLARS_SAMPLE.privacy.masked}
        </div>
      </div>
    );
  }

  if (idx === 2) {
    return (
      <div className="mt-5 rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] p-4">
        <div className="text-sm font-medium text-[#1C1D1F]">
          {SHOWCASE_SAMPLE.copilot.answer}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {SHOWCASE_SAMPLE.copilot.citations.map((cit) => (
            <span
              key={cit}
              className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[13px] font-medium text-[#3B5BDB]"
            >
              {cit}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (idx === 3) {
    return (
      <div className="mt-5 space-y-2.5 rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] p-4">
        {TOPIC_BASE_COUNTS.slice(0, 4).map((t) => (
          <div key={t.id} className="space-y-1">
            <div className="text-[13px] font-medium text-[#1C1D1F]">{t.label}</div>
            <div className="h-2 w-full rounded-full bg-[#E8E8EA]">
              <div
                className="h-full rounded-full bg-[#3B5BDB]"
                style={{ width: `${t.barPct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-5 rounded-lg border border-[#E8E8EA] bg-[#FAFAFA] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[#1C1D1F]">
          {SHOWCASE_SAMPLE.report.title}
        </span>
        <span className="rounded-full bg-[#EBFBEE] px-2.5 py-0.5 text-[12px] font-medium text-[#1F6B30]">
          {SHOWCASE_SAMPLE.report.status}
        </span>
      </div>
      <p className="mt-2 text-sm text-[#5A5D65]">
        {SHOWCASE_SAMPLE.report.scopeLabel} · {SHOWCASE_SAMPLE.report.priorityLabel}
      </p>
    </div>
  );
}

export function StickyArchitectureSection({
  onOpenTechnology,
}: {
  onOpenTechnology?: () => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [mobileOpenIdx, setMobileOpenIdx] = useState<number | null>(0);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const reduced = Boolean(useReducedMotion());

  useEffect(() => {
    if (typeof window === "undefined" || !window.IntersectionObserver) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-layer-idx"));
            if (!Number.isNaN(idx)) setActiveIdx(idx);
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.1 }
    );

    panelRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const handleSelectDesktop = (idx: number) => {
    setActiveIdx(idx);
    panelRefs.current[idx]?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "center",
    });
  };

  return (
    <section
      id="pipeline-section"
      className="border-t border-[#E8E8EA] bg-white py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1200px] border-x border-[#E8E8EA] px-5 sm:px-8">
        <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <SectionPill>Kiến trúc 5 tầng</SectionPill>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.02em] sm:text-[42px] sm:leading-[1.12]">
              <span className="text-[#1C1D1F]">Năm tầng xử lý minh bạch. </span>
              <span className="text-[#6E717A]">
                Từ tiếp nhận đến kiểm duyệt.
              </span>
            </h2>
          </div>
          {onOpenTechnology && (
            <button
              type="button"
              onClick={onOpenTechnology}
              className="cursor-pointer self-start rounded-lg border border-[#E8E8EA] bg-white px-4 py-2 text-sm font-medium text-[#1C1D1F] transition duration-150 hover:bg-[#FAFAFA] active:scale-[0.98]"
            >
              Xem chi tiết công nghệ →
            </button>
          )}
        </div>

        {/* Desktop: Left sticky tabs + Right scrolling panels */}
        <div className="hidden grid-cols-12 gap-10 lg:grid">
          <div className="lg:col-span-5">
            <div className="sticky top-24 space-y-2 border-l border-[#E8E8EA] pl-4">
              {ARCHITECTURE_LAYERS.map((layer, idx) => {
                const isActive = activeIdx === idx;
                return (
                  <button
                    key={layer.step}
                    type="button"
                    onClick={() => handleSelectDesktop(idx)}
                    className={`relative block w-full cursor-pointer rounded-xl px-4 py-3.5 text-left transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] ${
                      isActive ? "bg-[#FAFAFA]" : "hover:bg-[#FAFAFA]/70"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sticky-layer-bar"
                        transition={reduced ? { duration: 0 } : { duration: 0.25, ease: PUB_EASE }}
                        className="absolute top-2 bottom-2 -left-[17px] w-0.5 rounded-full bg-[#3B5BDB]"
                      />
                    )}
                    <div className="flex items-center justify-between text-[13px]">
                      <span className={isActive ? "font-semibold text-[#3B5BDB]" : "text-[#5A5D65]"}>
                        Tầng {layer.step}
                      </span>
                      <span className="text-[#5A5D65]">{layer.shortLabel}</span>
                    </div>
                    <div className="mt-1 text-base font-semibold text-[#1C1D1F]">
                      {layer.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {ARCHITECTURE_LAYERS.map((layer, idx) => {
              const isActive = activeIdx === idx;
              return (
                <motion.div
                  key={layer.step}
                  ref={(el) => {
                    panelRefs.current[idx] = el;
                  }}
                  data-layer-idx={idx}
                  initial={false}
                  transition={{ duration: 0.25, ease: PUB_EASE }}
                  className={`rounded-xl border p-6 transition-colors duration-200 ${
                    isActive
                      ? "border-[#3B5BDB]/50 bg-white shadow-[0_8px_30px_rgba(59,91,219,0.06)]"
                      : "border-[#E8E8EA] bg-[#FAFAFA]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[#3B5BDB]">Tầng {layer.step}</span>
                    <span className="text-[#5A5D65]">{layer.shortLabel}</span>
                  </div>
                  <h3 className="mt-2 text-xl font-semibold text-[#1C1D1F]">
                    {layer.title}
                  </h3>
                  <p className="mt-2 text-base leading-relaxed text-[#5A5D65]">
                    {layer.description}
                  </p>
                  <LayerVisualPanel idx={idx} />
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Mobile / Tablet: Accessible Accordion */}
        <div className="space-y-3 lg:hidden">
          {ARCHITECTURE_LAYERS.map((layer, idx) => {
            const open = mobileOpenIdx === idx;
            return (
              <div
                key={layer.step}
                className="overflow-hidden rounded-xl border border-[#E8E8EA] bg-white"
              >
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`layer-acc-${layer.step}`}
                  onClick={() => setMobileOpenIdx(open ? null : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-4 text-left"
                >
                  <div>
                    <div className="text-[13px] font-medium text-[#3B5BDB]">
                      Tầng {layer.step} · {layer.shortLabel}
                    </div>
                    <div className="mt-0.5 text-base font-semibold text-[#1C1D1F]">
                      {layer.title}
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#5A5D65] transition-transform duration-200 ${
                      open ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {open && (
                  <div id={`layer-acc-${layer.step}`} className="border-t border-[#E8E8EA] px-4 pb-4 pt-3">
                    <p className="text-sm leading-relaxed text-[#5A5D65]">
                      {layer.description}
                    </p>
                    <LayerVisualPanel idx={idx} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
