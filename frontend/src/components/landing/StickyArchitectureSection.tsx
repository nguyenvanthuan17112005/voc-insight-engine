import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ChevronDown } from "lucide-react";
import {
  ARCHITECTURE_LAYERS,
  PILLARS_SAMPLE,
  SHOWCASE_SAMPLE,
  TOPIC_BASE_COUNTS,
} from "@/data/landingSample";
import { PUB_EASE } from "./GridShell";

function LayerVisualPanel({ idx }: { idx: number }) {
  if (idx === 0) {
    return (
      <div className="mt-5 space-y-2.5">
        {SHOWCASE_SAMPLE.explorerRows.map((row) => (
          <div
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface-2)] px-3.5 py-2.5 text-sm"
          >
            <span className="font-medium text-[var(--pub-text)]">
              <span className="mr-2 font-mono text-[13px] text-[var(--pub-accent)]">
                {row.channel}
              </span>
              {row.prefix}
              {row.highlight}
              {row.suffix}
            </span>
            <span className="rounded-full bg-[var(--pub-accent-soft)] px-2.5 py-0.5 text-[13px] font-medium text-[var(--pub-accent)]">
              Hợp lệ
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (idx === 1) {
    return (
      <div className="mt-5 space-y-3 rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface-2)] p-4">
        <div className="text-[13px] font-medium text-[var(--pub-text-secondary)]">
          {PILLARS_SAMPLE.privacy.label}
        </div>
        <div className="rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] px-3.5 py-2.5 font-mono text-sm text-[var(--pub-text)]">
          {PILLARS_SAMPLE.privacy.masked}
        </div>
      </div>
    );
  }

  if (idx === 2) {
    return (
      <div className="mt-5 rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface-2)] p-4">
        <div className="text-sm font-medium text-[var(--pub-text)]">
          {SHOWCASE_SAMPLE.copilot.answer}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {SHOWCASE_SAMPLE.copilot.citations.map((cit) => (
            <span
              key={cit}
              className="rounded-full bg-[var(--pub-accent-soft)] px-2.5 py-1 text-[13px] font-medium text-[var(--pub-accent)]"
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
      <div className="mt-5 space-y-2.5 rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface-2)] p-4">
        {TOPIC_BASE_COUNTS.slice(0, 4).map((t) => (
          <div key={t.id} className="space-y-1">
            <div className="text-[13px] font-medium text-[var(--pub-text)]">{t.label}</div>
            <div className="h-2 w-full rounded-full bg-[var(--pub-border)]">
              <div
                className="h-full rounded-full bg-[var(--pub-accent)]"
                style={{ width: `${t.barPct}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-5 rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface-2)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-sm font-semibold text-[var(--pub-text)]">
          {SHOWCASE_SAMPLE.report.title}
        </span>
        <span className="rounded-full bg-[var(--pub-accent-soft)] px-2.5 py-0.5 text-[13px] font-medium text-[var(--pub-accent)]">
          {SHOWCASE_SAMPLE.report.status}
        </span>
      </div>
      <p className="mt-2 text-sm text-[var(--pub-text-secondary)]">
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
      className="border-t border-[var(--pub-border)] bg-[var(--pub-bg)] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--pub-text)] [text-wrap:balance] sm:text-[42px] sm:leading-[1.12]">
              Năm bước từ tiếp nhận đến kiểm duyệt
            </h2>
          </div>
          {onOpenTechnology && (
            <button
              type="button"
              onClick={onOpenTechnology}
              className="min-h-11 cursor-pointer self-start rounded-lg border border-[var(--pub-border)] bg-[var(--pub-surface)] px-4 py-2 text-sm font-medium text-[var(--pub-text)] transition duration-150 hover:bg-[var(--pub-surface-2)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] md:min-h-0"
            >
              Xem chi tiết công nghệ →
            </button>
          )}
        </div>

        {/* Desktop: Left sticky tabs + Right scrolling panels */}
        <div className="hidden grid-cols-12 gap-10 lg:grid">
          <div className="lg:col-span-5">
            <div className="sticky top-24 space-y-2 border-l border-[var(--pub-border)] pl-4">
              {ARCHITECTURE_LAYERS.map((layer, idx) => {
                const isActive = activeIdx === idx;
                return (
                  <button
                    key={layer.step}
                    type="button"
                    onClick={() => handleSelectDesktop(idx)}
                    className={`relative block w-full cursor-pointer rounded-xl px-4 py-3.5 text-left transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] ${
                      isActive ? "bg-[var(--pub-surface)]" : "hover:bg-[var(--pub-surface)]/70"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sticky-layer-bar"
                        transition={reduced ? { duration: 0 } : { duration: 0.25, ease: PUB_EASE }}
                        className="absolute top-2 bottom-2 -left-[17px] w-0.5 rounded-full bg-[var(--pub-accent)]"
                      />
                    )}
                    <div className="flex items-center justify-between text-[13px]">
                      <span
                        className={
                          isActive
                            ? "font-semibold text-[var(--pub-accent)]"
                            : "text-[var(--pub-text-secondary)]"
                        }
                      >
                        Tầng {layer.step}
                      </span>
                      <span className="text-[var(--pub-text-secondary)]">
                        {layer.shortLabel}
                      </span>
                    </div>
                    <div className="font-display mt-1 text-base font-semibold text-[var(--pub-text)]">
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
                  style={isActive ? { borderColor: "var(--pub-accent)" } : undefined}
                  className={`rounded-xl border p-6 transition-colors duration-200 ${
                    isActive
                      ? "bg-[var(--pub-surface)]"
                      : "border-[var(--pub-border)] bg-[var(--pub-surface-2)]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[var(--pub-accent)]">
                      Tầng {layer.step}
                    </span>
                    <span className="text-[var(--pub-text-secondary)]">
                      {layer.shortLabel}
                    </span>
                  </div>
                  <h3 className="font-display mt-2 text-xl font-semibold text-[var(--pub-text)]">
                    {layer.title}
                  </h3>
                  <p className="mt-2 text-base leading-relaxed text-[var(--pub-text-secondary)]">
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
                className="overflow-hidden rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)]"
              >
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`layer-acc-${layer.step}`}
                  onClick={() => setMobileOpenIdx(open ? null : idx)}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-4 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pub-accent)]"
                >
                  <div>
                    <div className="text-[13px] font-medium text-[var(--pub-accent)]">
                      Tầng {layer.step} · {layer.shortLabel}
                    </div>
                    <div className="font-display mt-0.5 text-base font-semibold text-[var(--pub-text)]">
                      {layer.title}
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--pub-text-secondary)] transition-transform duration-200 ${
                      open ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {open && (
                  <div
                    id={`layer-acc-${layer.step}`}
                    className="border-t border-[var(--pub-border)] px-4 pb-4 pt-3"
                  >
                    <p className="text-sm leading-relaxed text-[var(--pub-text-secondary)]">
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
