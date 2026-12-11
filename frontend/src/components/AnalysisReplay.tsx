import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertTriangle, Check, ShieldCheck, Split, Tags, UserCheck, ScanText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { sentVariant } from "@/lib/api";
import { sentimentLabelVi } from "@/locales/vi-VN";

/**
 * Step-by-step replay of how the rules read one Vietnamese sentence:
 * mask PII → find theme keywords → split at contrast words → sentiment per aspect → safety / review.
 * Every highlight comes from the server result (evidence_spans, priority_matches); nothing is invented
 * on the client except locating the contrast word and the priority keyword in the user's own text.
 */

export interface ReplayAspect {
  theme_id: string;
  theme_label: string;
  sentiment: string;
}

interface Props {
  text: string;
  result: any;
  aspects: ReplayAspect[];
  reviewReason?: string;
}

const STEPS = [
  { icon: ShieldCheck, label: "Che thông tin cá nhân" },
  { icon: ScanText, label: "Nhận diện từ khóa chủ đề" },
  { icon: Split, label: "Tách vế tại từ nối" },
  { icon: Tags, label: "Cảm xúc theo từng khía cạnh" },
  { icon: UserCheck, label: "Kiểm tra ưu tiên và cần duyệt" },
];

const STEP_MS = 650;

const PRODUCT_KIND_VI: Record<string, string> = {
  brand: "Hãng",
  model: "Mã sản phẩm",
  efficiency: "Cấp hiệu suất",
  rating: "Công suất",
};

// One calm colour per theme, readable in light and dark mode.
const THEME_COLORS = [
  { bg: "rgba(16,185,129,0.22)", ring: "#10b981" },
  { bg: "rgba(59,130,246,0.22)", ring: "#3b82f6" },
  { bg: "rgba(168,85,247,0.22)", ring: "#a855f7" },
  { bg: "rgba(245,158,11,0.24)", ring: "#f59e0b" },
  { bg: "rgba(236,72,153,0.20)", ring: "#ec4899" },
  { bg: "rgba(20,184,166,0.22)", ring: "#14b8a6" },
];

const CONTRAST_RE = /(^|[\s,;.])(nhưng|tuy nhiên|nhung|tuy nhien|song|but)(?=[\s,;.]|$)/giu;

type Seg = { start: number; end: number; kind: "theme" | "contrast" | "priority"; theme?: string };

function buildSegments(text: string, result: any): Seg[] {
  const segs: Seg[] = [];
  for (const ev of result?.evidence_spans || []) {
    if (typeof ev.start === "number" && typeof ev.end === "number" && ev.end > ev.start && ev.end <= text.length) {
      segs.push({ start: ev.start, end: ev.end, kind: "theme", theme: ev.theme });
    }
  }
  let m: RegExpExecArray | null;
  CONTRAST_RE.lastIndex = 0;
  while ((m = CONTRAST_RE.exec(text))) {
    const start = m.index + m[1].length;
    segs.push({ start, end: start + m[2].length, kind: "contrast" });
  }
  const lower = text.toLowerCase();
  for (const pm of result?.priority_matches || []) {
    const kw = String(pm?.keyword || "").toLowerCase();
    if (!kw) continue;
    const at = lower.indexOf(kw);
    if (at >= 0) segs.push({ start: at, end: at + kw.length, kind: "priority" });
  }
  // Priority wins over theme, theme over contrast; drop overlaps.
  const rank = { priority: 0, theme: 1, contrast: 2 } as const;
  segs.sort((a, b) => rank[a.kind] - rank[b.kind] || a.start - b.start);
  const kept: Seg[] = [];
  for (const s of segs) {
    if (!kept.some((k) => s.start < k.end && k.start < s.end)) kept.push(s);
  }
  return kept.sort((a, b) => a.start - b.start);
}

export function AnalysisReplay({ text, result, aspects, reviewReason }: Props) {
  const reduced = Boolean(useReducedMotion());
  const final = STEPS.length;
  const [step, setStep] = useState(reduced ? final : 0);

  // Restart the replay for every new result.
  useEffect(() => {
    if (reduced) {
      setStep(final);
      return;
    }
    setStep(0);
    const timers = STEPS.map((_, i) => window.setTimeout(() => setStep(i + 1), (i + 1) * STEP_MS));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [result, reduced, final]);

  const segments = useMemo(() => buildSegments(text, result), [text, result]);
  const themeColor = useMemo(() => {
    const ids = Array.from(new Set([...aspects.map((a) => a.theme_id), ...segments.map((s) => s.theme || "")])).filter(Boolean);
    return Object.fromEntries(ids.map((id, i) => [id, THEME_COLORS[i % THEME_COLORS.length]]));
  }, [aspects, segments]);

  const masked = String(result?.masked_text || "");
  const piiMasked = masked && masked !== text;

  // Render the sentence with highlights that appear at the step they belong to.
  const pieces: React.ReactNode[] = [];
  let cursor = 0;
  segments.forEach((s, i) => {
    if (s.start > cursor) pieces.push(<span key={`t${i}`}>{text.slice(cursor, s.start)}</span>);
    const word = text.slice(s.start, s.end);
    const visible =
      (s.kind === "theme" && step >= 2) || (s.kind === "contrast" && step >= 3) || (s.kind === "priority" && step >= 5);
    const style =
      s.kind === "theme"
        ? { backgroundColor: themeColor[s.theme || ""]?.bg, boxShadow: `inset 0 -2px 0 ${themeColor[s.theme || ""]?.ring}` }
        : s.kind === "contrast"
          ? { backgroundColor: "rgba(100,116,139,0.22)", boxShadow: "inset 0 -2px 0 #64748b" }
          : { backgroundColor: "rgba(244,63,94,0.25)", boxShadow: "inset 0 -2px 0 #f43f5e" };
    pieces.push(
      <motion.span
        key={`s${i}`}
        className="relative rounded-[4px] px-0.5 font-semibold"
        initial={false}
        animate={visible ? { ...style, opacity: 1 } : { backgroundColor: "rgba(0,0,0,0)", boxShadow: "inset 0 0 0 transparent", opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : (i % 6) * 0.06 }}
      >
        {word}
        {s.kind === "contrast" && visible && (
          <motion.span
            initial={reduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-medium text-white dark:bg-zinc-200 dark:text-zinc-900"
          >
            tách vế
          </motion.span>
        )}
      </motion.span>
    );
    cursor = s.end;
  });
  if (cursor < text.length) pieces.push(<span key="tail">{text.slice(cursor)}</span>);

  const done = step >= final;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#13161D]">
      {/* Step rail */}
      <div className="relative flex items-start justify-between gap-2 border-b border-slate-100 px-4 pb-3 pt-4 dark:border-zinc-800">
        <div className="absolute left-8 right-8 top-[30px] h-0.5 rounded bg-slate-200 dark:bg-zinc-800" />
        <motion.div
          className="absolute left-8 top-[30px] h-0.5 rounded bg-emerald-500"
          initial={false}
          animate={{ width: `calc((100% - 4rem) * ${Math.min(step, final - 1) / (final - 1)})` }}
          transition={{ duration: reduced ? 0 : 0.45, ease: "easeOut" }}
        />
        {STEPS.map((s, i) => {
          const state = step > i ? "done" : step === i ? "active" : "todo";
          const Icon = s.icon;
          return (
            <div key={s.label} className="relative z-10 flex w-24 flex-col items-center gap-1.5 text-center">
              <motion.div
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                  state === "done"
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : state === "active"
                      ? "border-emerald-500 bg-white text-emerald-600 dark:bg-zinc-900"
                      : "border-slate-200 bg-white text-slate-400 dark:border-zinc-700 dark:bg-zinc-900"
                }`}
                animate={state === "active" && !reduced ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                transition={{ duration: 0.6, repeat: state === "active" && !reduced ? Infinity : 0 }}
              >
                {state === "done" ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
              </motion.div>
              <span
                className={`text-[11px] leading-tight ${
                  state === "todo" ? "text-slate-400 dark:text-zinc-500" : "font-medium text-slate-700 dark:text-zinc-200"
                }`}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* The sentence being read */}
      <div className="relative px-5 py-5">
        {!done && !reduced && step <= 1 && (
          <motion.div
            className="pointer-events-none absolute inset-y-3 w-24 bg-gradient-to-r from-transparent via-emerald-400/25 to-transparent"
            initial={{ left: "-10%" }}
            animate={{ left: "100%" }}
            transition={{ duration: STEP_MS / 1000, repeat: 1, ease: "linear" }}
          />
        )}
        <p className="relative text-base leading-9 text-slate-800 dark:text-zinc-100">{pieces}</p>
        {step >= 2 && (result?.product_mentions || []).length > 0 && (
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="mt-3 flex flex-wrap items-center gap-1.5"
          >
            <span className="text-xs text-slate-500 dark:text-zinc-400">Sản phẩm nhắc đến:</span>
            {(result.product_mentions as Array<{ kind: string; text: string; start: number }>).map((m, i) => (
              <motion.span
                key={`${m.start}-${m.text}`}
                initial={reduced ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25, delay: reduced ? 0 : i * 0.07 }}
                className="rounded-md border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-700 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-200"
                title={PRODUCT_KIND_VI[m.kind] || m.kind}
              >
                {m.text}
              </motion.span>
            ))}
          </motion.div>
        )}
        <AnimatePresence>
          {step >= 1 && (
            <motion.p
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-2 text-xs text-slate-500 dark:text-zinc-400"
            >
              {piiMasked ? `Đã che thông tin cá nhân: "${masked}"` : "Không phát hiện thông tin cá nhân trong câu."}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Results */}
      <div className="space-y-3 border-t border-slate-100 px-5 py-4 dark:border-zinc-800">
        <div className="flex flex-wrap gap-2">
          {step >= 4 && aspects.length === 0 && (
            <motion.span
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-sm text-slate-600 dark:text-zinc-300"
            >
              Không gán chủ đề nào: câu không chứa từ khóa có căn cứ.
            </motion.span>
          )}
          {step >= 4 &&
            aspects.map((a, i) => (
              <motion.div
                key={a.theme_id}
                initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3, delay: reduced ? 0 : i * 0.12, ease: "easeOut" }}
                className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 dark:bg-zinc-900"
                style={{ borderColor: themeColor[a.theme_id]?.ring }}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: themeColor[a.theme_id]?.ring }} />
                <span className="text-sm font-medium text-slate-800 dark:text-zinc-100">{a.theme_label}</span>
                <Badge variant={sentVariant(a.sentiment)} className="rounded-full px-2 py-0.5 text-xs">
                  {sentimentLabelVi(a.sentiment)}
                </Badge>
              </motion.div>
            ))}
        </div>

        <AnimatePresence>
          {step >= 5 && result?.priority_flag && (
            <motion.div
              initial={reduced ? false : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: [0.9, 1.04, 1] }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
            >
              <AlertTriangle className="h-4 w-4" />
              Phản ánh cần ưu tiên (luật cố định, không phụ thuộc AI)
            </motion.div>
          )}
          {step >= 5 && result?.needs_review && (
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: reduced ? 0 : 0.1 }}
              className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
            >
              <UserCheck className="h-4 w-4" />
              Chuyển cho người kiểm duyệt{reviewReason ? `: ${reviewReason}` : ""}
            </motion.div>
          )}
          {done && !result?.priority_flag && !result?.needs_review && (
            <motion.div
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"
            >
              <Check className="h-4 w-4" /> Đủ căn cứ, không cần chuyển người duyệt.
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
