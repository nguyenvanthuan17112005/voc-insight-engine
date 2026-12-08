import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { CheckCircle2, FileText, MousePointer2, RotateCcw, Sparkles } from "lucide-react";
import { SHOWCASE_SAMPLE } from "@/data/landingSample";

type TabId = "overview" | "explorer" | "copilot" | "reports";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Tổng quan" },
  { id: "explorer", label: "Tra cứu" },
  { id: "copilot", label: "Trợ lý AI" },
  { id: "reports", label: "Báo cáo" },
];

const STEP_CAPTIONS: Record<number, string> = {
  1: "Bước 1: Chỉ số tổng quan đếm trực tiếp từ dữ liệu — 897 phản hồi, 299 khách hàng, 36 chủ đề, 67 ưu tiên.",
  2: "Bước 2: Bấm vào thẻ \"67 phản ánh cần ưu tiên\" để chuyển ngay sang danh sách phản hồi ưu tiên.",
  3: "Bước 3: Bấm một dòng phản hồi — ngăn bằng chứng mở ra và tô vàng đoạn \"quá nhiệt\".",
  4: "Bước 4: Hỏi Trợ lý AI và nhận câu trả lời kèm 2 thẻ trích dẫn nguồn gốc.",
  5: "Bước 5: Báo cáo BC-0001 tổng hợp số liệu và chuyển sang trạng thái \"Đã gửi duyệt\".",
};

function CountUpInt({ target, active }: { target: number; active: boolean }) {
  const reducedMotion = Boolean(useReducedMotion());
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (reducedMotion || !active) {
      el.textContent = String(target);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const duration = 700;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, active, reducedMotion]);

  return (
    <span ref={spanRef} className="tabular-nums">
      {target}
    </span>
  );
}

/**
 * ③ Product section: self-running 5-step walkthrough inside a wide workspace frame (>= 80% desktop width).
 * Uses static data only (zero API calls). Clicking any tab stops autoplay for manual exploration.
 */
export function ProductGuidedShowcase() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(rootRef, { once: true, amount: 0.4 });
  const reducedMotion = Boolean(useReducedMotion());

  const [step, setStep] = useState<number>(reducedMotion ? 5 : 1);
  const [activeTab, setActiveTab] = useState<TabId>(reducedMotion ? "reports" : "overview");
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [manual, setManual] = useState<boolean>(reducedMotion);
  const [runId, setRunId] = useState<number>(0);

  useEffect(() => {
    if (reducedMotion) {
      setStep(5);
      setActiveTab("reports");
      setManual(true);
      return;
    }
    if ((!inView && runId === 0) || manual) return;

    setStep(1);
    setActiveTab("overview");
    setDrawerOpen(false);

    const t2 = window.setTimeout(() => {
      setStep(2);
      setActiveTab("explorer");
    }, 1200);
    const t3 = window.setTimeout(() => {
      setStep(3);
      setActiveTab("explorer");
      setDrawerOpen(true);
    }, 2200);
    const t4 = window.setTimeout(() => {
      setStep(4);
      setDrawerOpen(false);
      setActiveTab("copilot");
    }, 3400);
    const t5 = window.setTimeout(() => {
      setStep(5);
      setActiveTab("reports");
    }, 4500);

    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [inView, manual, runId, reducedMotion]);

  const handleSelectTab = (id: TabId) => {
    setManual(true);
    setActiveTab(id);
    if (id === "explorer") {
      setDrawerOpen(true);
      setStep(3);
    } else if (id === "overview") {
      setStep(1);
    } else if (id === "copilot") {
      setStep(4);
    } else {
      setStep(5);
    }
  };

  const handleReplay = () => {
    setManual(false);
    setRunId((n) => n + 1);
  };

  return (
    <div ref={rootRef} className="w-full">
      {/* Header + Tabs + Replay */}
      <div className="mb-6 flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
            Toàn cảnh vận hành.
          </h2>
          <p className="mt-3 text-base text-zinc-300">
            Một không gian thống nhất từ KPI tổng quan đến từng trích đoạn gốc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Phân hệ sản phẩm"
            className="flex flex-wrap gap-1 rounded-full border border-white/10 bg-[#070B09] p-1"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    selected
                      ? "border border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                      : "text-zinc-300 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-400/40 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Xem lại
          </button>
        </div>
      </div>

      {/* Wide interactive showcase container */}
      <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#070B09] shadow-[0_32px_90px_rgba(0,0,0,0.75)]">
        {/* Window bar */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0A100D] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
            <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
            <span className="ml-2 text-xs font-medium text-zinc-300">
              Song Nhật · Không gian làm việc (dữ liệu mẫu tĩnh)
            </span>
          </div>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-0.5 text-xs font-medium text-emerald-200">
            {manual ? "Đang xem tự do" : `Hướng dẫn tự động · Bước ${step}/5`}
          </span>
        </div>

        {/* Fake cursor during autoplay */}
        {!reducedMotion && !manual && step >= 2 && step <= 3 && (
          <motion.div
            aria-hidden="true"
            animate={
              step === 2
                ? { left: "78%", top: "36%" }
                : { left: "34%", top: "48%" }
            }
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute z-20 hidden sm:block"
          >
            <div className="rounded-full bg-emerald-400 p-1.5 text-zinc-950 shadow-lg ring-4 ring-emerald-400/30">
              <MousePointer2 className="h-4 w-4" />
            </div>
          </motion.div>
        )}

        {/* Stage body */}
        <div className="min-h-[340px] p-5 sm:p-7">
          <AnimatePresence mode="wait">
            {activeTab === "overview" && (
              <motion.div
                key="overview"
                initial={reducedMotion ? undefined : { opacity: 0, y: 8 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {SHOWCASE_SAMPLE.kpis.map((kpi) => (
                    <button
                      key={kpi.label}
                      type="button"
                      onClick={() => (kpi.interactive ? handleSelectTab("explorer") : undefined)}
                      className={`rounded-xl border p-4 text-left transition-colors ${
                        kpi.interactive
                          ? "cursor-pointer border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/20"
                          : "border-white/10 bg-[#0D1411]"
                      }`}
                    >
                      <div className="text-xs font-medium text-zinc-300">{kpi.label}</div>
                      <div className="mt-2 text-3xl font-bold text-white tabular-nums">
                        <CountUpInt target={kpi.value} active={step === 1} />
                      </div>
                    </button>
                  ))}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0D1411] p-4">
                  <div className="text-sm font-medium text-zinc-200">
                    Bấm vào thẻ <strong className="text-rose-300">67 phản ánh cần ưu tiên</strong> để truy thẳng xuống các phản hồi gốc cần xử lý.
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "explorer" && (
              <motion.div
                key="explorer"
                initial={reducedMotion ? undefined : { opacity: 0, y: 8 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-1 gap-5 lg:grid-cols-12"
              >
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">
                      Danh sách đang lọc: Ưu tiên (67)
                    </span>
                    <span className="rounded-full border border-rose-400/40 bg-rose-500/20 px-2.5 py-0.5 text-xs font-semibold text-rose-200">
                      Ưu tiên
                    </span>
                  </div>
                  {SHOWCASE_SAMPLE.explorerRows.map((row, idx) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => setDrawerOpen(true)}
                      className={`block w-full cursor-pointer rounded-xl border p-4 text-left transition-colors ${
                        idx === 0 && drawerOpen
                          ? "border-emerald-400/50 bg-emerald-500/10"
                          : "border-white/10 bg-[#0D1411] hover:border-white/25"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300">
                        <span className="font-mono text-emerald-300">{row.id}</span>
                        <span>{row.channel} · {row.theme}</span>
                      </div>
                      <p className="mt-2 text-[15px] leading-relaxed text-zinc-100">
                        {row.prefix}
                        {row.highlight}
                        {row.suffix}
                      </p>
                    </button>
                  ))}
                </div>

                {/* Evidence drawer */}
                <div className="lg:col-span-5">
                  <div className="h-full rounded-xl border border-emerald-400/30 bg-[#0B1410] p-5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Ngăn bằng chứng nguyên văn
                    </div>
                    {drawerOpen ? (
                      <motion.div
                        initial={reducedMotion ? undefined : { opacity: 0, x: 16 }}
                        animate={reducedMotion ? undefined : { opacity: 1, x: 0 }}
                        transition={{ duration: 0.28 }}
                        className="mt-4 space-y-3"
                      >
                        <div className="text-xs font-mono text-zinc-400">
                          REC_SC_00009 · Phiếu hỗ trợ
                        </div>
                        <p className="rounded-lg border border-white/10 bg-[#070B09] p-4 text-[15px] leading-relaxed text-zinc-100">
                          “Động cơ chạy liên tục 4 giờ có hiện tượng{" "}
                          <mark className="rounded bg-amber-400/30 px-1.5 py-0.5 font-semibold text-amber-200 ring-1 ring-amber-400/50">
                            quá nhiệt
                          </mark>{" "}
                          ở đầu trục, cần kỹ thuật kiểm tra ngay.”
                        </p>
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Khớp nguyên văn 100% từ phản hồi gốc
                        </div>
                      </motion.div>
                    ) : (
                      <p className="mt-4 text-sm text-zinc-400">
                        Bấm vào một dòng phản hồi bên trái để mở bằng chứng gốc.
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "copilot" && (
              <motion.div
                key="copilot"
                initial={reducedMotion ? undefined : { opacity: 0, y: 8 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0D1411] p-4">
                  <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span className="text-[15px] font-medium text-white">
                    Câu hỏi: “{SHOWCASE_SAMPLE.copilot.question}”
                  </span>
                </div>

                <div className="rounded-xl border border-emerald-400/30 bg-[#0B1410] p-5">
                  <p className="text-[15px] leading-relaxed text-zinc-100">
                    {SHOWCASE_SAMPLE.copilot.answer}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {SHOWCASE_SAMPLE.copilot.citations.map((cit) => (
                      <span
                        key={cit}
                        className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200"
                      >
                        Trích dẫn: {cit}
                      </span>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === "reports" && (
              <motion.div
                key="reports"
                initial={reducedMotion ? undefined : { opacity: 0, y: 8 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="rounded-xl border border-white/15 bg-[#0D1411] p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <FileText className="h-5 w-5 text-emerald-300" />
                    <div>
                      <div className="font-mono text-xs text-emerald-300">
                        {SHOWCASE_SAMPLE.report.code}
                      </div>
                      <div className="text-lg font-semibold text-white">
                        {SHOWCASE_SAMPLE.report.title}
                      </div>
                    </div>
                  </div>

                  <motion.span
                    initial={reducedMotion ? undefined : { scale: 1.12, opacity: 0 }}
                    animate={reducedMotion ? undefined : { scale: 1, opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-1 text-xs font-semibold text-emerald-200"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {SHOWCASE_SAMPLE.report.status}
                  </motion.span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 sm:max-w-md">
                  <div className="rounded-lg border border-white/10 bg-[#070B09] p-3.5">
                    <div className="text-xs text-zinc-400">Tổng phản hồi đối soát</div>
                    <div className="mt-1 text-2xl font-bold text-white tabular-nums">
                      {SHOWCASE_SAMPLE.report.recordsCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#070B09] p-3.5">
                    <div className="text-xs text-zinc-400">Phản ánh cần ưu tiên</div>
                    <div className="mt-1 text-2xl font-bold text-rose-300 tabular-nums">
                      {SHOWCASE_SAMPLE.report.priorityCount}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 1-line caption (>= 15px) */}
        <div className="border-t border-white/10 bg-[#0A100D] px-5 py-3.5 text-[15px] font-medium text-emerald-200">
          {STEP_CAPTIONS[step]}
        </div>
      </div>
    </div>
  );
}
