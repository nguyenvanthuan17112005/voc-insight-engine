import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as RPointerEvent } from "react";
import { useReducedMotion } from "motion/react";
import { Play } from "lucide-react";
import { THEME_LABELS } from "@/lib/api";
import { CHANNEL_LABEL } from "@/lib/labels";
import { weaveSilkRibbon } from "./silkRenderer";
import "./FlowHero.css";

// Illustration data only. Every sentence below is split exactly this way by the real engine
// (checked in tests/test_homepage_f1_f3.py); KS-01 is the case used across the whole page.
type Record_ = {
  readonly id: string; readonly channel: string;
  readonly before: string; readonly good: string; readonly mid: string; readonly bad: string; readonly after: string;
  readonly goodTheme: string; readonly badTheme: string; readonly next: string;
};
export const FLOW_RECORDS: readonly Record_[] = [
  {
    id: "KS-01", channel: CHANNEL_LABEL.survey,
    before: "Báo giá ", good: "rõ ràng", mid: ", nhưng tôi phải ", bad: "chờ quá lâu", after: ".",
    goodTheme: "quotation_clarity", badTheme: "response_time",
    next: "Kiểm tra thời điểm khách gửi yêu cầu và thời điểm nhận báo giá.",
  },
  {
    id: "EM-04", channel: CHANNEL_LABEL.email,
    before: "Kỹ thuật viên ", good: "đến nhanh", mid: ", nhưng báo giá ", bad: "không rõ ràng", after: ".",
    goodTheme: "service_coordination", badTheme: "quotation_clarity",
    next: "Đối chiếu báo giá đã gửi để xem mục nào khách chưa hiểu.",
  },
  {
    id: "DV-05", channel: CHANNEL_LABEL.service_ticket,
    before: "Giao hàng ", good: "đúng hẹn", mid: ", nhưng tài liệu kỹ thuật ", bad: "thiếu thông tin", after: ".",
    goodTheme: "delivery_communication", badTheme: "product_documentation",
    next: "Kiểm tra bộ tài liệu giao kèm thiết bị trước khi đề xuất bổ sung.",
  },
];
const sentence = (r: Record_) => r.before + r.good + r.mid + r.bad + r.after;

function Arrow({ down = false }: { down?: boolean }) {
  return <svg className="snv-arrow" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={down ? "M12 4v16m-7-7 7 7 7-7" : "M7 17 17 7M8 7h9v9"} />
  </svg>;
}

const f2 = (x: number) => +x.toFixed(2);

/* ---------- Curved Typography Wave (5 flowing lanes in Section 2) ---------- */
const WAVE_PHRASES = [
  "Báo giá rõ ràng",
  "Giao hàng trễ hai ngày",
  "Máy chạy rất êm",
  "Tôi phải chờ quá lâu",
  "Hỗ trợ nhiệt tình",
  "Thiếu tài liệu kỹ thuật",
  "Đóng gói cẩn thận",
  "Phản hồi chậm",
  "Lắp đặt đúng hẹn",
  "Thiếu phụ kiện",
] as const;

type WaveItem = {
  readonly key: string;
  readonly laneIdx: number;
  readonly x: number;
  readonly y: number;
  readonly deg: number;
  readonly phrase: string;
  readonly color: string;
  readonly size: number;
  readonly weight: number;
  readonly op: number;
  readonly dotX: number | null;
  readonly dotColor: string;
};
type WaveLane = { readonly fn: (x: number) => number; readonly period: number; readonly speed: number };

function buildTypographyWave(dark: boolean): { lanes: WaveLane[]; items: WaveItem[] } {
  const green = dark ? "#43ecb1" : "#00855f";
  const pink = dark ? "#ff8394" : "#cb3957";
  const soft = dark ? "#9dcfc1" : "#36786c";
  const mid = (x: number) => 132 - 57 * Math.cos(((x - 165) * Math.PI) / 700) - 0.033 * (x - 720);

  const lanes: WaveLane[] = [];
  const items: WaveItem[] = [];

  for (let j = -2; j <= 2; j++) {
    const fn = (x: number) => mid(x) + j * (28 + 4 * Math.cos(x / 176));
    const offset = -235 + j * 62;
    const seed = 4 + j;
    const isCenter = j === 0;
    const sz = isCenter ? 20 : 16;
    const op = isCenter ? 1 : Math.abs(j) === 1 ? 0.68 : 0.35;
    const seq = Array.from({ length: 10 }, (_, k) => WAVE_PHRASES[(k + seed) % 10].length * sz * 0.525 + 13 + 28);
    const span = seq.reduce((a, b) => a + b, 0);
    const period = span * Math.ceil(1860 / span);
    const speed = isCenter ? 17 : 10 + seed * 0.9;
    const laneIdx = lanes.push({ fn, period, speed }) - 1;

    let x = offset;
    let idx = seed;
    while (x < offset + period - 1) {
      const k = idx % 10;
      const phrase = WAVE_PHRASES[k];
      const ww = phrase.length * sz * 0.525 + 13;
      const xx = x + ww / 2;
      const y = fn(xx);
      const deg = f2((Math.atan((fn(xx + 4) - fn(xx - 4)) / 8) * 180) / Math.PI);
      const col = k % 2 ? pink : green;
      items.push({
        key: `${laneIdx}-${idx}`,
        laneIdx,
        x: f2(xx),
        y: f2(y),
        deg,
        phrase,
        color: isCenter ? col : soft,
        size: sz,
        weight: isCenter ? 700 : 400,
        op,
        dotX: f2(ww / 2 + 14),
        dotColor: soft,
      });
      x += ww + 28;
      idx++;
    }
  }
  return { lanes, items };
}

// Curved connectors from each highlighted phrase down to its topic. Measured, so they follow wrapping.
function useConnectors(deps: unknown[]) {
  const box = useRef<HTMLDivElement | null>(null);
  const good = useRef<HTMLButtonElement | null>(null), bad = useRef<HTMLButtonElement | null>(null);
  const goodEnd = useRef<HTMLElement | null>(null), badEnd = useRef<HTMLElement | null>(null);
  const [paths, setPaths] = useState<{ d: string; x: number; y: number }[]>([]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const b = el.getBoundingClientRect();
      const out: { d: string; x: number; y: number }[] = [];
      for (const [from, to] of [[good, goodEnd], [bad, badEnd]] as const) {
        const f = from.current?.getClientRects(), t = to.current?.getBoundingClientRect();
        if (!f || !f.length || !t || !t.width) continue;
        const last = f[f.length - 1];
        const x1 = last.left + last.width / 2 - b.left, y1 = last.bottom - b.top + 4;
        const x2 = t.left + t.width / 2 - b.left, y2 = t.top - b.top - 10;
        if (y2 - y1 < 24) continue;
        const k = (y2 - y1) * 0.55;
        out.push({ d: `M${x1} ${y1} C${x1} ${y1 + k} ${x2} ${y2 - k} ${x2} ${y2}`, x: x2, y: y2 });
      }
      setPaths(out);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { box, good, bad, goodEnd, badEnd, paths };
}

function CaseDialog({ record, open, onClose }: { record: Record_; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); document.documentElement.classList.add("snv-modal-open"); }
    if (!open && d.open) d.close();
    return () => document.documentElement.classList.remove("snv-modal-open");
  }, [open]);
  return (
    <dialog ref={ref} className="snv-case" aria-labelledby="snv-case-title"
      onClose={() => { document.documentElement.classList.remove("snv-modal-open"); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="snv-case-body">
        <p className="snv-case-meta">{record.channel} · Dữ liệu minh họa</p>
        <h2 id="snv-case-title">Phản hồi {record.id}</h2>
        <blockquote>“{sentence(record)}”</blockquote>
        <ul>
          <li data-tone="positive"><b>{THEME_LABELS[record.goodTheme]} · Tích cực</b><span>Bằng chứng: “{record.good}”</span></li>
          <li data-tone="negative"><b>{THEME_LABELS[record.badTheme]} · Tiêu cực</b><span>Bằng chứng: “{record.bad}”</span></li>
        </ul>
        <p className="snv-case-next"><strong>Chờ nhân viên kiểm duyệt.</strong> {record.next}</p>
        <button type="button" className="snv-case-close" onClick={onClose} autoFocus>Đóng</button>
      </div>
    </dialog>
  );
}

type Tone = "positive" | "negative";
type Phase = "idle" | "run" | "folded";
/* The worked case. Once the card has arrived and is on screen, it plays the analysis one time:
   sentence → green phrase → red phrase → connectors → topics → review status. The CSS holds the timing;
   this component only moves between three states. "Xem phân tích" plays it again. */
function HeroCard({
  record,
  ready,
  play,
  still,
  lockedTone,
  onFocusTone,
  onToggleTone,
}: {
  record: Record_;
  ready: boolean;
  play: number;
  still: boolean;
  lockedTone: Tone | null;
  onFocusTone: (tone: Tone | null) => void;
  onToggleTone: (tone: Tone) => void;
}) {
  const c = useConnectors([record.id, ready]);
  const [phase, setPhase] = useState<Phase>(still ? "run" : "idle");
  const started = useRef(still);
  const [hover, setHover] = useState<Tone | null>(null);
  useEffect(() => {
    if (!ready || started.current) return;
    const el = c.box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { started.current = true; setPhase("run"); io.disconnect(); }
    }, { threshold: 0.45 });
    io.observe(el);
    return () => io.disconnect();
  }, [ready, c.box]);
  useEffect(() => {
    if (!play) return;
    started.current = true;
    setHover(null);
    setPhase("idle");
    // Let the highlights and topics fold away first, then play the analysis again.
    const id = window.setTimeout(() => setPhase("run"), 360);
    return () => window.clearTimeout(id);
  }, [play]);
  const live = phase === "run";
  const focus = live ? hover ?? lockedTone : null;
  const point = (tone: Tone) => ({
    onPointerEnter: (e: RPointerEvent) => {
      if (e.pointerType !== "mouse") return;
      setHover(tone);
      onFocusTone(tone);
    },
    onPointerLeave: () => {
      setHover(null);
      onFocusTone(null);
    },
    onFocus: () => {
      setHover(tone);
      onFocusTone(tone);
    },
    onBlur: () => {
      setHover(null);
      onFocusTone(null);
    },
  });
  const mark = (tone: Tone, text: string, ref: typeof c.good) => (
    <button type="button" className="snv-mark" data-tone={tone} ref={ref}
      aria-pressed={lockedTone === tone} disabled={!live} {...point(tone)}
      onClick={() => onToggleTone(tone)}>{text}</button>
  );
  // Gentle tilt toward a mouse pointer (max 1.5deg). Written straight to CSS variables; no re-render.
  const tilt = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || still) return;
    const el = e.currentTarget, r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.dataset.tilt = "on";
    el.style.setProperty("--rx", `${(-y * 3).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 3).toFixed(2)}deg`);
  };
  const untilt = (e: RPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.dataset.tilt !== "on") return;
    el.dataset.tilt = "settle";
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };
  return (
    <div className="snv-card" ref={c.box} data-phase={phase} data-focus={focus ?? ""}
      onPointerMove={tilt} onPointerLeave={untilt}
      onTransitionEnd={e => {
        const el = e.currentTarget;
        if (e.target === el && e.propertyName === "transform" && el.dataset.tilt === "settle") delete el.dataset.tilt;
      }}>
      <div className="snv-card-head"><strong>{record.channel}</strong><span>{record.id}</span></div>
      <p className="snv-card-kicker">Khách hàng viết</p>
      <p className="snv-card-quote">“{record.before}{mark("positive", record.good, c.good)}{record.mid}{mark("negative", record.bad, c.bad)}{record.after}”</p>
      <svg className="snv-card-links" aria-hidden="true" focusable="false">
        {c.paths.map((p, i) => <g key={i} data-tone={i === 0 ? "positive" : "negative"}><path d={p.d} pathLength={1} /><circle cx={p.x} cy={p.y} r="4" /></g>)}
      </svg>
      <div className="snv-card-results" aria-hidden={phase === "folded"}>
        <p data-tone="positive" {...point("positive")}><b ref={c.goodEnd}>{THEME_LABELS[record.goodTheme]}</b><span>Tích cực</span></p>
        <p data-tone="negative" {...point("negative")}><b ref={c.badEnd}>{THEME_LABELS[record.badTheme]}</b><span>Tiêu cực</span></p>
      </div>
      <div className="snv-card-foot">
        <strong className="snv-card-status">Chờ nhân viên kiểm duyệt</strong>
        <button type="button" className="snv-fold-toggle" aria-expanded={phase !== "folded"}
          onClick={() => { setHover(null); onFocusTone(null); started.current = true; setPhase(p => (p === "folded" ? "run" : "folded")); }}>
          {phase === "folded" ? "Tách 2 ý kiến" : "Gộp 2 ý kiến"}
        </button>
      </div>
    </div>
  );
}

function jump(id: string, block: ScrollLogicalPosition = "start") {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block });
}

export function FlowHero({ theme = "dark", onWatchFilm }: { theme?: "light" | "dark"; onWatchFilm: () => void }) {
  const still = Boolean(useReducedMotion());
  const isDark = theme === "dark";
  const flowRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<HTMLElement | null>(null);
  const wordsRef = useRef<HTMLDivElement | null>(null);
  const waveGroupRefs = useRef<(SVGGElement | null)[]>([]);
  const [paused, setPaused] = useState(false);
  const [lockedWave, setLockedWave] = useState<-1 | 0 | 1>(-1);

  const wave = useMemo(() => buildTypographyWave(isDark), [isDark]);

  // Refs synced without restarting the single rAF loop on theme change
  const isDarkRef = useRef(isDark);
  const stillRef = useRef(still);
  const pausedRef = useRef(paused);
  const waveRef = useRef(wave);
  const lockedRef = useRef(lockedWave);
  isDarkRef.current = isDark;
  stillRef.current = still;
  pausedRef.current = paused;
  waveRef.current = wave;
  lockedRef.current = lockedWave;

  const drawNowRef = useRef<((dt?: number) => void) | null>(null);
  const kickRef = useRef<(() => void) | null>(null);

  // Mutable animation state (no React re-renders per frame)
  const animRef = useRef({
    cw: 0,
    ch: 0,
    clock: 0,
    epoch: still ? -4 : 0,
    mouse: 0.5,
    goal: 0.5,
    hover: 0,
    power: 0,
    scrollEase: 0,
    targetWave: -1 as -1 | 0 | 1,
    greenFocus: 1,
    redFocus: 1,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const flow = flowRef.current;
    if (!canvas || !flow) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const st = animRef.current;
    const drawFrame = (dt = 0) => {
      const r = canvas.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (window.innerHeight - r.bottom) / window.innerHeight));
      const k = 1 - Math.exp(-dt * 9);
      const isPaused = pausedRef.current || stillRef.current;
      const focusEase = isPaused ? 1 : k;

      st.greenFocus += ((st.targetWave === 1 ? 0.1 : 1) - st.greenFocus) * focusEase;
      st.redFocus += ((st.targetWave === 0 ? 0.1 : 1) - st.redFocus) * focusEase;

      const z = Math.max(0, Math.min(1, (window.innerHeight - r.bottom) / (window.innerHeight * 0.36)));
      streamRef.current?.style.setProperty("--q", String(isPaused ? 1 : z * z * (3 - 2 * z)));

      st.scrollEase += (p - st.scrollEase) * k;
      st.mouse += (st.goal - st.mouse) * k;
      st.power += (st.hover - st.power) * k;

      if (st.cw > 0 && st.ch > 0 && r.bottom >= 0 && r.top <= window.innerHeight) {
        weaveSilkRibbon({
          ctx,
          width: st.cw,
          height: st.ch,
          time: st.clock,
          epoch: st.epoch,
          night: isDarkRef.current,
          scroll: st.scrollEase,
          cursor: st.mouse,
          strength: st.power,
          greenFocus: st.greenFocus,
          redFocus: st.redFocus,
        });
      }

      const box = wordsRef.current;
      if (!box) return;
      const pos = box.getBoundingClientRect();
      if (pos.top > window.innerHeight || pos.bottom < 0) return;
      const progress = Math.max(0, Math.min(1, (window.innerHeight - pos.top) / Math.max(1, pos.height)));
      box.style.setProperty("--rise", `${isPaused ? 0 : 14 * (1 - progress)}px`);

      const currentWave = waveRef.current;
      currentWave.items.forEach((item, idx) => {
        const el = waveGroupRefs.current[idx];
        if (!el) return;
        const lane = currentWave.lanes[item.laneIdx];
        const u = (((item.x + 200 - st.clock * lane.speed - 42 * st.scrollEase) % lane.period) + lane.period) % lane.period - 200;
        const deg = f2((Math.atan((lane.fn(u + 4) - lane.fn(u - 4)) / 8) * 180) / Math.PI);
        el.setAttribute("transform", `translate(${f2(u)} ${f2(lane.fn(u))}) rotate(${deg})`);
      });
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpi = Math.min(window.devicePixelRatio || 1, 1.7);
      st.cw = rect.width;
      st.ch = rect.height;
      canvas.width = Math.round(st.cw * dpi);
      canvas.height = Math.round(st.ch * dpi);
      ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
      drawFrame(0);
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    const running = () => !stillRef.current && !pausedRef.current && visible && !document.hidden;
    const loop = (ms: number) => {
      raf = 0;
      if (!running()) return;
      const dt = last ? Math.min((ms - last) / 1000, 0.05) : 0;
      last = ms;
      st.clock += dt;
      drawFrame(dt);
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && running()) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    };

    drawNowRef.current = drawFrame;
    kickRef.current = kick;

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) drawFrame(0);
      kick();
    }, { rootMargin: "80px" });
    io.observe(flow);

    const onVis = () => kick();
    const onScroll = () => { if (!raf) drawFrame(0); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("scroll", onScroll, { passive: true });

    resize();
    kick();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      drawNowRef.current = null;
      kickRef.current = null;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Re-draw in place on theme, pause, or reduced-motion change without resetting clock
  useEffect(() => {
    if (paused || still) {
      animRef.current.epoch = -4;
    }
    drawNowRef.current?.(0);
    kickRef.current?.();
  }, [isDark, paused, still]);

  const [introDone, setIntroDone] = useState(false);
  const [play, setPlay] = useState(0);
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [caseOf, setCaseOf] = useState<number | null>(null);
  const record = FLOW_RECORDS[index];
  const hero = FLOW_RECORDS[0];

  const focusWave = (target: -1 | 0 | 1) => {
    animRef.current.targetWave = target;
    drawNowRef.current?.(0);
  };
  const toggleWave = (target: 0 | 1) => {
    const next: -1 | 0 | 1 = lockedRef.current === target ? -1 : target;
    lockedRef.current = next;
    setLockedWave(next);
    focusWave(next);
  };
  const toneToWave = (tone: Tone | null): -1 | 0 | 1 => (tone === "positive" ? 0 : tone === "negative" ? 1 : -1);

  const choose = (i: number) => { if (i === index) return; setPrev(index); setIndex(i); };
  const replay = () => {
    animRef.current.epoch = still ? -4 : animRef.current.clock;
    if (paused) setPaused(false);
    setPlay(p => p + 1);
    const card = document.querySelector(".snv-card");
    const r = card?.getBoundingClientRect();
    if (r && (r.top < 64 || r.bottom > window.innerHeight)) card?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
  };

  return (
    <div className="snv-flow" data-hero-dark={isDark ? "true" : undefined}
      data-paused={paused ? "true" : undefined} ref={flowRef}>
      <div className="snv-flow-top">
        <section className="snv-flow-hero" id="guide" aria-labelledby="snv-title">
          <div className="snv-flow-intro">
            <p className="snv-flow-eyebrow">Cổng nội bộ Song Nhật</p>
            <h1 id="snv-title" className="snv-title-editorial">
              <span className="snv-line" style={{ "--i": 0 } as CSSProperties}>Phân tích</span>{" "}
              <span className="snv-line snv-line-accent" style={{ "--i": 1 } as CSSProperties}>
                <em>phản hồi</em>
                <svg viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                  <path stroke="var(--f-good)" pathLength={1} d="M38 11 Q119 0 183 10" />
                  <path stroke="var(--f-bad)" pathLength={1} d="M192 10 Q248 18 296 5" />
                </svg>
              </span>{" "}
              <span className="snv-line" style={{ "--i": 2 } as CSSProperties}>khách hàng</span>
            </h1>
            <p className="snv-flow-lead">Tách từng ý trong phản hồi để nhân viên kiểm tra trước khi đưa vào báo cáo.</p>
            <div className="snv-flow-actions">
              <button type="button" className="snv-pill" onClick={replay}>Xem phân tích <Arrow /></button>
              <button type="button" className="snv-flow-link" onClick={() => { onWatchFilm(); jump("film"); }}><Play size={16} aria-hidden="true" /> Xem video 39 giây</button>
            </div>
          </div>
          <div className="snv-card-intro" onAnimationEnd={e => { if (e.target === e.currentTarget) setIntroDone(true); }}>
            <HeroCard
              record={hero}
              ready={introDone || still}
              play={play}
              still={still}
              lockedTone={lockedWave === 0 ? "positive" : lockedWave === 1 ? "negative" : null}
              onFocusTone={tone => focusWave(tone === null ? lockedRef.current : toneToWave(tone))}
              onToggleTone={tone => toggleWave(tone === "positive" ? 0 : 1)}
            />
          </div>
        </section>

        <div className="snv-silk-ribbon" aria-hidden="true">
          <canvas
            ref={canvasRef}
            onPointerMove={e => {
              if (e.pointerType === "mouse" && animRef.current.cw > 0) {
                animRef.current.goal = e.nativeEvent.offsetX / animRef.current.cw;
                animRef.current.hover = 1;
              }
            }}
            onPointerLeave={() => { animRef.current.hover = 0; }}
          />
        </div>
        <div className="snv-legend">
          <button
            type="button"
            aria-pressed={lockedWave === 0}
            onPointerEnter={e => { if (e.pointerType === "mouse") focusWave(0); }}
            onPointerLeave={() => focusWave(lockedRef.current)}
            onFocus={() => focusWave(0)}
            onBlur={() => focusWave(lockedRef.current)}
            onClick={() => toggleWave(0)}
          >
            ＋ Tích cực
          </button>
          <button
            type="button"
            aria-pressed={lockedWave === 1}
            onPointerEnter={e => { if (e.pointerType === "mouse") focusWave(1); }}
            onPointerLeave={() => focusWave(lockedRef.current)}
            onFocus={() => focusWave(1)}
            onBlur={() => focusWave(lockedRef.current)}
            onClick={() => toggleWave(1)}
          >
            − Tiêu cực
          </button>
          <span>Chọn cảm xúc để xem từng bên</span>
        </div>
      </div>

      <section className="snv-stream" id="stream" aria-labelledby="snv-stream-title" ref={streamRef}>
        <div className="snv-stream-inner">
          <p className="snv-flow-eyebrow">Dòng phản hồi</p>
          <h2 id="snv-stream-title" className="snv-stream-editorial">
            <span>Một phản hồi.</span> <em>Hai <i>sắc thái.</i></em>
          </h2>
          <div className="snv-channels" role="group" aria-label="Chọn kênh phản hồi">
            {FLOW_RECORDS.map((r, i) => (
              <button key={r.id} type="button" aria-pressed={i === index} onClick={() => choose(i)}>{r.channel}</button>
            ))}
          </div>
          <p className="snv-stream-sub">Mỗi ý trong câu được gắn với một chủ đề và một cảm xúc.</p>
          {/* All three answers share one grid cell, so the block keeps its height while they swap. */}
          <div className="snv-stream-stage" aria-hidden="true">
            {FLOW_RECORDS.map((r, i) => (
              <div key={r.id} className="snv-stream-slot" data-state={i === index ? "in" : i === prev ? "out" : "idle"}>
                <p className="snv-stream-quote">“{r.before}<em>{r.good}</em>{r.mid}<b>{r.bad}</b>{r.after}”</p>
                <div className="snv-stream-results">
                  <p data-tone="positive">{THEME_LABELS[r.goodTheme]} · Tích cực</p>
                  <p data-tone="negative">{THEME_LABELS[r.badTheme]} · Tiêu cực</p>
                </div>
              </div>
            ))}
          </div>
          <p className="snv-sr" aria-live="polite">
            {`${record.channel}: “${sentence(record)}” ${THEME_LABELS[record.goodTheme]}, tích cực; ${THEME_LABELS[record.badTheme]}, tiêu cực.`}
          </p>
          <button type="button" className="snv-pill" onClick={() => setCaseOf(index)}>Đối chiếu câu gốc <Arrow /></button>
          <p className="snv-stream-status">{record.id} / Chờ kiểm duyệt</p>
        </div>

        <div className="snv-words" ref={wordsRef} aria-hidden="true">
          <svg xmlns="http://www.w3.org/2000/svg" width="1440" height="280" viewBox="0 0 1440 280" preserveAspectRatio="xMidYMid slice" focusable="false">
            {wave.items.map((item, idx) => (
              <g
                key={item.key}
                ref={el => { waveGroupRefs.current[idx] = el; }}
                transform={`translate(${item.x} ${item.y}) rotate(${item.deg})`}
                opacity={item.op}
              >
                <text x={0} y={f2(item.size * 0.34)} fill={item.color} fontSize={item.size} fontWeight={item.weight} textAnchor="middle">
                  {item.phrase}
                </text>
                {item.dotX !== null && <circle cx={item.dotX} r="2.2" fill={item.dotColor} />}
              </g>
            ))}
          </svg>
        </div>

        <div className="snv-stream-foot">
          <span>Dữ liệu minh họa</span>
          {!still && (
            <button type="button" className="snv-pause" aria-pressed={paused} onClick={() => setPaused(p => !p)}>
              {paused ? "Tiếp tục chuyển động nền" : "Tạm dừng chuyển động nền"}
            </button>
          )}
          <button type="button" onClick={() => jump("roles")}>Xem ba vai trò <Arrow down /></button>
        </div>
      </section>
      <CaseDialog record={FLOW_RECORDS[caseOf ?? 0]} open={caseOf !== null} onClose={() => setCaseOf(null)} />
    </div>
  );
}
