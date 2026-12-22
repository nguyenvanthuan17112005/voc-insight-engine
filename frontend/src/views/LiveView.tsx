import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertTriangle, Check, Maximize2, Minimize2, Pencil, RotateCcw, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api";
import { sentimentLabelVi } from "@/locales/vi-VN";
import type { RoleType } from "@/types/voc";

/**
 * Live demo: type any sentence and watch it being read step by step. Every highlight and label
 * comes from /api/ai/live, which reads the sentence the same way as imported feedback and stores nothing.
 */

interface Span {
  start: number;
  end: number;
}

interface LiveResult {
  text: string;
  private: Array<Span & { kind: string }>;
  pieces: Array<Span & { themes: string[]; cues: Array<Span & { tone: string }> }>;
  aspects: Array<{
    theme_id: string;
    theme_label: string;
    sentiment: string;
    quotes: string[];
    cue_words: string[];
    by_model: boolean;
  }>;
  priority: Array<Span & { word: string }>;
  products: string[];
  overall: string;
  needs_review: boolean;
  review_reason: string;
}

const EXAMPLES = [
  "Báo giá rõ ràng nhưng chờ 3 ngày mới trả lời, tủ điện thì bốc khói. Gọi tôi số 0901234567",
  "ky thuat vien nhiet tinh nhung giao hang tre 3 ngay",
  "Ừ, giao nhanh thật, đợi 2 tuần mới tới",
];

const STEPS = ["Che thông tin riêng", "Tách từng ý", "Tìm chủ đề", "Khen hay chê", "Quyết định"];
/** Seconds. The flight and the reveal in its card share these, so a card fills as its piece lands. */
const FLY = { gap: 0.45, time: 0.8 };
const JUDGE_GAP = 0.5;
const MAX_CHARS = 600;

const TONE: Record<string, { mark: string; card: string; text: string }> = {
  positive: {
    mark: "bg-emerald-200/80 text-emerald-950 dark:bg-emerald-500/30 dark:text-emerald-100",
    card: "border-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
  },
  negative: {
    mark: "bg-rose-200/80 text-rose-950 dark:bg-rose-500/30 dark:text-rose-100",
    card: "border-rose-500",
    text: "text-rose-700 dark:text-rose-300",
  },
  mixed: {
    mark: "bg-amber-200/80 text-amber-950 dark:bg-amber-500/30 dark:text-amber-100",
    card: "border-amber-500",
    text: "text-amber-800 dark:text-amber-300",
  },
  neutral: {
    mark: "bg-slate-200 text-slate-900 dark:bg-zinc-700 dark:text-zinc-100",
    card: "border-slate-400 dark:border-zinc-500",
    text: "text-soft",
  },
};
const toneOf = (s: string) => TONE[s] || TONE.neutral;

/** The sentence itself; each step reveals more marks on it. */
function Sentence({ result, step, reduced }: { result: LiveResult; step: number; reduced: boolean }) {
  const { text } = result;
  /** A word lights up just before the card it explains takes its colour. */
  const turnOf = (at: number) => {
    const piece = result.pieces.find((p) => at >= p.start && at < p.end);
    return Math.max(0, result.aspects.findIndex((a) => piece?.themes.includes(a.theme_id)));
  };
  const inner = (from: number, to: number): ReactNode[] => {
    const marks = [
      ...result.private.map((p) => ({ ...p, type: "private" as const, tone: "" })),
      ...result.priority.map((p) => ({ ...p, type: "priority" as const, tone: "", kind: "" })),
      ...result.pieces.flatMap((p) => p.cues).map((c) => ({ ...c, type: "cue" as const, kind: "" })),
    ].filter((m) => m.start >= from && m.end <= to);
    const kept: typeof marks = [];
    for (const m of marks) if (!kept.some((k) => m.start < k.end && k.start < m.end)) kept.push(m);
    kept.sort((a, b) => a.start - b.start);
    const out: ReactNode[] = [];
    let at = from;
    for (const m of kept) {
      if (m.start > at) out.push(text.slice(at, m.start));
      const word = text.slice(m.start, m.end);
      if (m.type === "private" && step >= 1) {
        out.push(
          <motion.span
            key={m.start}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            className="inline-block rounded-md bg-slate-800 px-2 py-1.5 align-middle text-[0.65em] leading-none font-medium text-white dark:bg-zinc-200 dark:text-zinc-900"
          >
            đã che {m.kind}
          </motion.span>
        );
      } else {
        const tone = m.type === "priority" ? (step >= 4 ? TONE.negative.mark : "") : m.type === "cue" && step >= 4 ? toneOf(m.tone).mark : "";
        out.push(
          <motion.span
            key={m.start}
            initial={false}
            animate={{ scale: tone && !reduced ? [1, 1.18, 1] : 1 }}
            transition={{ duration: 0.5, delay: turnOf(m.start) * JUDGE_GAP }}
            style={{ transitionDelay: tone && !reduced ? `${turnOf(m.start) * JUDGE_GAP}s` : "0s" }}
            className={`inline-block rounded px-0.5 transition-colors duration-300 ${tone}`}
          >
            {word}
          </motion.span>
        );
      }
      at = m.end;
    }
    if (at < to) out.push(text.slice(at, to));
    return out;
  };

  const nodes: ReactNode[] = [];
  let at = 0;
  result.pieces.forEach((p, i) => {
    if (p.start > at) {
      nodes.push(
        <span key={`g${at}`} className={`transition-opacity duration-500 ${step >= 2 ? "opacity-45" : ""}`}>
          {inner(at, p.start)}
        </span>
      );
    }
    nodes.push(
      <span
        key={`p${p.start}`}
        data-piece={i}
        style={{ transitionDelay: step === 2 && !reduced ? `${i * 0.15}s` : "0s" }}
        className={`box-decoration-clone rounded-lg py-1 transition-all duration-500 ${
          step >= 2 ? "mx-1.5 bg-inset px-2.5 shadow-sm ring-1 ring-slate-300 dark:ring-zinc-600" : "mx-0 px-0"
        }`}
      >
        {inner(p.start, p.end)}
      </span>
    );
    at = p.end;
  });
  if (at < text.length) nodes.push(<span key="tail">{inner(at, text.length)}</span>);
  return <p className="text-2xl font-medium leading-[1.9] text-ink [overflow-wrap:anywhere] sm:text-3xl sm:leading-[1.8]">{nodes}</p>;
}

interface Flight {
  key: string;
  text: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  size: number;
  scale: number;
  delay: number;
}

/** Where each piece leaves the sentence and where it lands, measured on the page. */
function measureFlights(board: HTMLElement, result: LiveResult): Flight[] {
  const origin = board.getBoundingClientRect();
  const flights: Flight[] = [];
  for (const a of result.aspects) {
    const own = result.pieces.map((p, i) => ({ p, i })).filter(({ p }) => p.themes.includes(a.theme_id));
    own.forEach(({ i }, n) => {
      const source = board.querySelector<HTMLElement>(`[data-piece="${i}"]`);
      const slot = board.querySelector<HTMLElement>(`[data-slot="${a.theme_id}-${n}"]`);
      const start = source?.getClientRects()[0];
      const end = slot?.getClientRects()[0];
      if (!source || !slot || !start || !end) return;
      const size = parseFloat(getComputedStyle(source).fontSize);
      flights.push({
        key: `${a.theme_id}-${n}`,
        text: a.quotes[n] || "",
        from: { x: start.left - origin.left + 10, y: start.top - origin.top },
        to: { x: end.left - origin.left, y: end.top - origin.top },
        size,
        scale: parseFloat(getComputedStyle(slot).fontSize) / size,
        delay: flights.length * FLY.gap,
      });
    });
  }
  return flights;
}

function caption(result: LiveResult, step: number): string {
  if (step <= 0) return "Đang đọc câu…";
  if (step === 1) return result.private.length ? "Thông tin riêng của khách bị che ngay từ đầu." : "Câu này không có thông tin riêng cần che.";
  if (step === 2) return result.pieces.length > 1 ? `Một câu, ${result.pieces.length} ý riêng.` : "Câu này chỉ có một ý.";
  if (step === 3) return result.aspects.length ? "Mỗi ý được đưa về đúng chủ đề." : "Không có ý nào thuộc các chủ đề đang theo dõi.";
  if (step === 4) return result.aspects.length ? "Từng chủ đề được xét khen chê riêng." : "Không có chủ đề nên không chấm khen chê.";
  return "Máy đề xuất, người quyết định.";
}

/** How long to stay on a step: longer when there is more to watch. */
function holdMs(result: LiveResult, step: number): number {
  const landings = result.aspects.reduce((n, a) => n + a.quotes.length, 0);
  if (step <= 0) return 700;
  if (step === 1) return result.private.length ? 1700 : 900;
  if (step === 2) return 1300 + result.pieces.length * 150;
  if (step === 3) return landings ? (landings * FLY.gap + FLY.time) * 1000 + 800 : 1200;
  return result.aspects.length * JUDGE_GAP * 1000 + 1500;
}

/** "1 lời khen, 2 điều chê" */
function countWords(result: LiveResult): string {
  const n = (s: string) => result.aspects.filter((a) => a.sentiment === s).length;
  return [
    n("positive") && `${n("positive")} lời khen`,
    n("negative") && `${n("negative")} điều chê`,
    n("mixed") && `${n("mixed")} ý vừa khen vừa chê`,
    n("neutral") && `${n("neutral")} ý trung tính`,
  ]
    .filter(Boolean)
    .join(", ");
}

export function LiveView({ role, onError }: { role: RoleType; onError: (msg: string) => void }) {
  const reduced = Boolean(useReducedMotion());
  const [text, setText] = useState("");
  const [result, setResult] = useState<LiveResult | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const last = STEPS.length;
  const boardRef = useRef<HTMLDivElement>(null);
  const decisionRef = useRef<HTMLDivElement>(null);
  const cameFrom = useRef(0);
  const [flights, setFlights] = useState<Flight[]>([]);

  // Before paint, so a quote is never seen in its card ahead of the piece that brings it.
  useLayoutEffect(() => {
    const forward = step === 3 && cameFrom.current === 2;
    cameFrom.current = step;
    setFlights(forward && !reduced && result && boardRef.current ? measureFlights(boardRef.current, result) : []);
  }, [step, reduced, result]);

  useEffect(() => {
    if (step >= last) decisionRef.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [step, last, reduced]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === stageRef.current && stageRef.current !== null);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!result) inputRef.current?.focus();
  }, [result]);

  useEffect(() => {
    if (!playing) return;
    if (step >= last) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStep((s) => s + 1), result ? holdMs(result, step) : 700);
    return () => window.clearTimeout(t);
  }, [playing, step, last, result]);

  const play = () => {
    setStep(reduced ? last : 0);
    setPlaying(!reduced);
  };

  const run = async (value: string) => {
    if (!value.trim() || busy) return;
    setBusy(true);
    try {
      const res = await apiRequest<LiveResult>("/api/ai/live", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value }),
      });
      setText(value);
      setResult(res);
      play();
    } catch (e: any) {
      onError(e?.message || "Chưa phân tích được câu này");
    } finally {
      setBusy(false);
    }
  };

  const goTo = (next: number) => {
    setPlaying(false);
    setStep(Math.min(last, Math.max(1, next)));
  };

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else stageRef.current?.requestFullscreen?.().catch(() => onError("Trình duyệt không cho mở toàn màn hình"));
  };

  // On window: once the input is gone nothing on the stage has focus. Also what slide clickers send.
  useEffect(() => {
    if (!result) return;
    const onKey = (e: KeyboardEvent) => {
      const by = e.key === "ArrowRight" || e.key === "PageDown" ? 1 : e.key === "ArrowLeft" || e.key === "PageUp" ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      setPlaying(false);
      setStep((s) => Math.min(last, Math.max(1, s + by)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result, last]);

  const rise = (delay: number) => ({
    initial: reduced ? (false as const) : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.4, delay: reduced ? 0 : delay },
  });

  // Only worth showing when one label for the whole sentence really hides something.
  const hidesDetail = useMemo(() => new Set((result?.aspects || []).map((a) => a.sentiment)).size > 1, [result]);

  return (
    <section
      ref={stageRef}
      aria-label="Thử trực tiếp"
      className={`ui-card flex flex-col overflow-y-auto p-5 sm:px-8 sm:py-5 ${full ? "h-screen rounded-none" : "min-h-[calc(100dvh-7.5rem)]"}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-soft">Câu thử không được lưu và không tính vào số liệu.</p>
        <Button size="sm" onClick={toggleFull} aria-label={full ? "Thoát toàn màn hình" : "Mở toàn màn hình"}>
          {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          <span className="hidden sm:inline">{full ? "Thu nhỏ" : "Toàn màn hình"}</span>
        </Button>
      </div>

      {!result ? (
        <form
          className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-5 py-8"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void run(text);
          }}
        >
          <label htmlFor="live-text" className="text-center text-2xl font-semibold text-ink sm:text-4xl">
            Khách nói gì? Gõ thử một câu.
          </label>
          <textarea
            id="live-text"
            ref={inputRef}
            rows={3}
            maxLength={MAX_CHARS}
            value={text}
            placeholder="Ví dụ: Báo giá rõ ràng nhưng tôi phải chờ quá lâu"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void run(text);
              }
            }}
            className="ui-field w-full resize-none p-4 text-xl leading-relaxed sm:text-2xl"
          />
          <Button type="submit" variant="primary" disabled={busy || !text.trim()} className="mx-auto h-12 px-8 text-base">
            {busy ? "Đang phân tích…" : "Phân tích"}
          </Button>
          <div className="mt-2 flex flex-col items-center gap-2">
            <span className="text-sm text-soft">Hoặc chọn câu có sẵn</span>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={busy}
                onClick={() => void run(ex)}
                className="min-h-10 max-w-full cursor-pointer rounded-lg px-3 py-1.5 text-center text-[15px] text-ink underline decoration-slate-300 underline-offset-4 transition hover:decoration-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:decoration-zinc-600"
              >
                {ex}
              </button>
            ))}
          </div>
        </form>
      ) : (
        <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 pt-4" ref={boardRef}>
          <ol className="grid grid-cols-5 gap-2">
            {STEPS.map((label, i) => {
              const on = step >= i + 1;
              return (
                <li key={label}>
                  <button
                    type="button"
                    onClick={() => goTo(i + 1)}
                    aria-current={step === i + 1 ? "step" : undefined}
                    aria-label={`Bước ${i + 1}: ${label}`}
                    className="w-full cursor-pointer rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <span className={`block h-1.5 rounded-full transition-colors duration-500 ${on ? "bg-emerald-500" : "bg-slate-200 dark:bg-zinc-700"}`} />
                    <span className={`mt-2 hidden text-sm sm:block ${step === i + 1 ? "font-semibold text-ink" : "text-soft"}`}>{label}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <Sentence result={result} step={step} reduced={reduced} />

          <p role="status" className="text-lg text-soft">
            {caption(result, step)}
          </p>

          {step >= 3 && result.aspects.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {result.aspects.map((a, i) => {
                const judged = step >= 4;
                const tone = toneOf(a.sentiment);
                const turn = step === 4 && !reduced ? `${i * JUDGE_GAP + 0.35}s` : "0s";
                return (
                  <motion.li
                    key={a.theme_id}
                    initial={reduced ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                    style={{ transitionDelay: turn }}
                    className={`rounded-xl border-2 bg-inset p-4 transition-colors duration-500 ${judged ? tone.card : "border-line"}`}
                  >
                    <h3 className="text-base font-semibold text-ink">{a.theme_label}</h3>
                    {a.quotes.length > 0 && (
                      <p className="mt-1 text-[15px] text-soft">
                        {a.quotes.map((q, n) => {
                          const flight = flights.find((f) => f.key === `${a.theme_id}-${n}`);
                          return (
                            <motion.span
                              key={flight ? `in-${n}` : `at-${n}`}
                              data-slot={`${a.theme_id}-${n}`}
                              initial={flight ? { opacity: 0 } : false}
                              animate={{ opacity: 1 }}
                              transition={{ duration: 0.15, delay: flight ? flight.delay + FLY.time - 0.1 : 0 }}
                            >
                              {n > 0 && ", "}“{q}”
                            </motion.span>
                          );
                        })}
                      </p>
                    )}
                    <p style={{ transitionDelay: turn }} className={`mt-3 text-2xl font-bold transition-opacity duration-500 ${tone.text} ${judged ? "opacity-100" : "opacity-0"}`} aria-hidden={!judged}>
                      {sentimentLabelVi(a.sentiment)}
                    </p>
                    <p style={{ transitionDelay: turn }} className={`mt-1 text-sm text-soft transition-opacity duration-500 ${judged ? "opacity-100" : "opacity-0"}`} aria-hidden={!judged}>
                      {a.cue_words.length > 0 && a.sentiment !== "neutral"
                        ? `Nhờ chữ “${a.cue_words.join("”, “")}”`
                        : a.by_model
                          ? "Mô hình trên máy suy ra từ cả ý"
                          : "Không thấy lời khen hay chê rõ"}
                    </p>
                  </motion.li>
                );
              })}
            </ul>
          )}

          <AnimatePresence>
            {step >= last && (
              <motion.div
                key="decision"
                ref={decisionRef}
                initial={false}
                className="space-y-3"
              >
                {result.priority.length > 0 && (
                  <motion.p
                    initial={reduced ? false : { opacity: 0, x: -140 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.6, type: "spring", stiffness: 260, damping: 20 }}
                    className="flex items-start gap-3 rounded-xl bg-rose-600 px-5 py-4 text-xl font-semibold text-white"
                  >
                    <motion.span
                      animate={reduced ? undefined : { scale: [1, 1.35, 1, 1.35, 1] }}
                      transition={{ duration: 1.3, delay: 1.1 }}
                      className="mt-0.5 shrink-0"
                    >
                      <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                    </motion.span>
                    <span>Cần người xem ngay: khách báo “{result.priority.map((p) => p.word).join("”, “")}”.</span>
                  </motion.p>
                )}
                {result.needs_review ? (
                  <motion.p {...rise(result.priority.length ? 1.3 : 0.2)} className="flex items-start gap-3 rounded-xl bg-amber-100 px-5 py-4 text-lg font-medium text-amber-950 dark:bg-amber-500/20 dark:text-amber-100">
                    <UserCheck className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
                    <span>Chuyển cho người kiểm duyệt. {result.review_reason}</span>
                  </motion.p>
                ) : (
                  result.priority.length === 0 && (
                    <motion.p {...rise(0.2)} className="flex items-start gap-3 rounded-xl bg-emerald-100 px-5 py-4 text-lg font-medium text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-100">
                      <Check className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
                      <span>Đủ căn cứ để ghi nhận. Người kiểm duyệt vẫn sửa được.</span>
                    </motion.p>
                  )
                )}
                {hidesDetail && (
                  <motion.p {...rise(result.priority.length ? 1.9 : 0.9)} className="text-lg text-ink">
                    Nếu chỉ gắn một nhãn cho cả câu: <strong>{sentimentLabelVi(result.overall)}</strong>. Tách ra mới thấy{" "}
                    <strong>{countWords(result)}</strong>.
                  </motion.p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
            {flights.map((f) => (
              <motion.span
                key={f.key}
                initial={{ x: f.from.x, y: f.from.y, scale: 1, opacity: 0 }}
                animate={{ x: f.to.x, y: f.to.y, scale: f.scale, opacity: [0, 1, 1, 0] }}
                transition={{
                  duration: FLY.time,
                  delay: f.delay,
                  ease: [0.5, 0, 0.2, 1],
                  opacity: { duration: FLY.time, delay: f.delay, times: [0, 0.08, 0.9, 1] },
                }}
                style={{ fontSize: f.size, transformOrigin: "0 0" }}
                className="absolute left-0 top-0 max-w-full rounded-lg bg-emerald-600 px-2.5 py-0.5 font-medium text-white shadow-lg will-change-transform"
              >
                {f.text}
              </motion.span>
            ))}
          </div>

          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <Button
              variant="primary"
              onClick={() => {
                setPlaying(false);
                setResult(null);
                setText("");
              }}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" /> Thử câu khác
            </Button>
            <Button onClick={play}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Xem lại
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}