import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { CheckCircle2, Pause, Play, RotateCcw } from "lucide-react";
import { HERO_FEEDBACKS, TOPIC_BASE_COUNTS } from "@/data/landingSample";
import { PUB_EASE } from "./GridShell";

const STEPS = [
  "1. Tiếp nhận",
  "2. Che thông tin",
  "3. AI gắn nhãn",
  "4. Cộng sổ chủ đề",
  "5. Đã kiểm duyệt",
];

const WORKSPACE_LINKS = [
  "Tổng quan",
  "Phản hồi khách hàng",
  "Chủ đề và cảm xúc",
  "Kiểm duyệt AI",
  "Trợ lý phân tích AI",
];

export function VocStoryStage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(rootRef, { amount: 0.2 });
  const reducedMotion = Boolean(useReducedMotion());

  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(reducedMotion);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState<number>(reducedMotion ? 4 : 0);
  const [tabVisible, setTabVisible] = useState(
    () => typeof document === "undefined" || !document.hidden
  );

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setStepIdx(4);
      setFinished(true);
      return;
    }
    if (paused || finished || !inView || !tabVisible) return;

    const timer = window.setTimeout(() => {
      if (stepIdx < 4) {
        setStepIdx((s) => s + 1);
      } else {
        setFinished(true);
      }
    }, 950);

    return () => window.clearTimeout(timer);
  }, [reducedMotion, paused, finished, inView, tabVisible, stepIdx]);

  const item = HERO_FEEDBACKS[sampleIdx];
  const isMasked = reducedMotion || stepIdx >= 1;
  const isTagged = reducedMotion || stepIdx >= 2;
  const isCounted = reducedMotion || stepIdx >= 3;
  const isApproved = reducedMotion || stepIdx >= 4;

  const renderBodyText = () => {
    const idx = item.rawSuffix.indexOf(item.evidenceSpan);
    if (!isTagged || idx === -1) {
      return <span>{item.rawSuffix}</span>;
    }
    const before = item.rawSuffix.slice(0, idx);
    const after = item.rawSuffix.slice(idx + item.evidenceSpan.length);
    return (
      <>
        <span>{before}</span>
        <mark className="rounded bg-[#FFF3BF] px-1.5 py-0.5 font-medium text-[#7C4A03]">
          {item.evidenceSpan}
        </mark>
        <span>{after}</span>
      </>
    );
  };

  return (
    <motion.div
      ref={rootRef}
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: PUB_EASE }}
      className="overflow-hidden rounded-xl border border-[#E8E8EA] bg-white shadow-[0_12px_40px_rgba(28,29,31,0.06)]"
    >
      {/* Window Chrome (3 dots + controls) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E8EA] bg-[#FAFAFA] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D4D4D8]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D4D4D8]" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#D4D4D8]" aria-hidden="true" />
          <span className="ml-2 text-[13px] font-medium text-[#5A5D65]">
            Song Nhật · Không gian làm việc (Minh họa)
          </span>
        </div>

        {!reducedMotion && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (finished) {
                  setSampleIdx((i) => (i + 1) % HERO_FEEDBACKS.length);
                  setStepIdx(0);
                  setFinished(false);
                  setPaused(false);
                } else {
                  setPaused((p) => !p);
                }
              }}
              aria-label={finished ? "Xem lại" : paused ? "Tiếp tục" : "Tạm dừng"}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8E8EA] bg-white px-3 py-1 text-[13px] font-medium text-[#1C1D1F] transition duration-150 hover:bg-[#FAFAFA] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB]"
            >
              {finished ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : paused ? (
                <Play className="h-3.5 w-3.5" />
              ) : (
                <Pause className="h-3.5 w-3.5" />
              )}
              {finished ? "Xem lại" : paused ? "Tiếp tục" : "Tạm dừng"}
            </button>
          </div>
        )}
      </div>

      {/* App Shell: Slim Left Sidebar + Main Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <aside className="hidden border-r border-[#E8E8EA] bg-[#FAFAFA] p-4 lg:col-span-3 lg:block">
          <div className="mb-3 text-[13px] font-semibold text-[#1C1D1F]">
            Phân tích phản hồi
          </div>
          <div className="space-y-1 text-[13px]">
            {WORKSPACE_LINKS.map((label, i) => (
              <div
                key={label}
                className={`rounded-lg px-2.5 py-1.5 ${
                  i === 3
                    ? "bg-[#EEF2FF] font-medium text-[#3B5BDB]"
                    : "text-[#5A5D65]"
                }`}
              >
                {label}
              </div>
            ))}
          </div>
        </aside>

        <div className="p-4 sm:p-6 lg:col-span-9">
          {/* 5-step progress pills */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E8E8EA] pb-4" role="group" aria-label="5 bước xử lý phản hồi">
            {STEPS.map((label, idx) => {
              const active = idx === stepIdx;
              const done = idx < stepIdx || reducedMotion;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setStepIdx(idx);
                    setPaused(true);
                  }}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[#EEF2FF] text-[#3B5BDB]"
                      : done
                        ? "bg-[#EBFBEE] text-[#1F6B30]"
                        : "bg-[#F4F4F6] text-[#5A5D65] hover:text-[#1C1D1F]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
            {/* Feedback Card */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E8E8EA] bg-[#FAFAFA] p-4 md:col-span-7">
              <div>
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-[#5A5D65]">
                    {item.channel} · {item.id}
                  </span>
                  <span className="rounded-md border border-[#E8E8EA] bg-white px-2 py-0.5 text-[12px] font-medium text-[#1C1D1F]">
                    {item.deviceCode}
                  </span>
                </div>

                <p className="mt-3 text-base leading-relaxed text-[#1C1D1F]">
                  <span>{item.rawPrefix}</span>
                  <span className="rounded bg-[#E8E8EA] px-1.5 py-0.5 font-mono text-[13px] font-medium text-[#1C1D1F]">
                    {isMasked ? "[KHÁCH HÀNG]" : item.piiName}
                  </span>
                  <span> · </span>
                  <span className="rounded bg-[#E8E8EA] px-1.5 py-0.5 font-mono text-[13px] font-medium text-[#1C1D1F]">
                    {isMasked ? "[PHONE]" : item.piiPhone}
                  </span>
                  {renderBodyText()}
                </p>

                {isTagged && (
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[13px] font-medium text-[#3B5BDB]">
                      {item.theme}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[13px] font-medium ${
                        item.sentimentTone === "positive"
                          ? "bg-[#EBFBEE] text-[#1F6B30]"
                          : item.sentimentTone === "negative"
                            ? "bg-[#FFF5F5] text-[#C92A2A]"
                            : "bg-[#FFF9DB] text-[#9C4221]"
                      }`}
                    >
                      {item.sentiment}
                    </span>
                    {item.priority && (
                      <span className="rounded-full bg-[#FFF4E6] px-2.5 py-1 text-[13px] font-medium text-[#B45309]">
                        Ưu tiên
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#E8E8EA] pt-3 text-[13px]">
                <span className="text-[#5A5D65]">Minh họa ({sampleIdx + 1}/3)</span>
                {isApproved ? (
                  <span className="inline-flex items-center gap-1 font-medium text-[#1F6B30]">
                    <CheckCircle2 className="h-4 w-4" /> Đã kiểm duyệt
                  </span>
                ) : (
                  <span className="text-[#5A5D65]">Chờ kiểm duyệt &amp; đối soát</span>
                )}
              </div>
            </div>

            {/* 6 Fixed Topic Bars */}
            <div className="rounded-xl border border-[#E8E8EA] bg-[#FAFAFA] p-4 md:col-span-5">
              <div className="mb-3 flex items-center justify-between text-[13px]">
                <span className="font-semibold text-[#1C1D1F]">6 chủ đề cố định</span>
                <span className="text-[#5A5D65]">Minh họa</span>
              </div>

              <div className="space-y-2.5">
                {TOPIC_BASE_COUNTS.map((topic, idx) => {
                  const highlighted = isCounted && idx === item.themeIndex;
                  return (
                    <div key={topic.id} className="space-y-1">
                      <div
                        className={`truncate text-[13px] ${
                          highlighted ? "font-semibold text-[#3B5BDB]" : "text-[#5A5D65]"
                        }`}
                      >
                        {topic.label}
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8E8EA]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${topic.barPct}%`,
                            backgroundColor:
                              topic.tone === "positive"
                                ? "#2F9E44"
                                : topic.tone === "negative"
                                  ? "#E03131"
                                  : topic.tone === "mixed"
                                    ? "#F08C00"
                                    : "#8A8D94",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
