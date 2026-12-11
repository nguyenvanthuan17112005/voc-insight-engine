import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, CheckCircle2, Loader2, PauseCircle, Star, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export type DecisionKind = "accepted" | "deferred" | "rejected" | "outcome_reviewed";

export interface DecisionTarget {
  actionId: string;
  title: string;
  owner?: string;
  decision: DecisionKind;
  currentReviewDate?: string;
}

export interface DecisionPayload {
  decision: DecisionKind;
  reason?: string;
  review_date?: string;
  outcome_note?: string;
}

interface ActionDecisionDialogProps {
  target: DecisionTarget | null;
  busy: boolean;
  serverError?: string;
  onCancel: () => void;
  onConfirm: (payload: DecisionPayload) => void;
}

export const MIN_REASON_CHARS = 5;
const MAX_TEXT_CHARS = 500;

const COPY: Record<
  DecisionKind,
  { title: string; field: string; placeholder: string; confirm: string; icon: React.ReactNode; confirmCls: string }
> = {
  accepted: {
    title: "Tiếp nhận đề xuất",
    field: "Lý do tiếp nhận",
    placeholder: "Ví dụ: Phản ánh lặp lại ở 3 chi nhánh trong tháng 11, ảnh hưởng trực tiếp tới khách hàng dự án.",
    confirm: "Tiếp nhận",
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
    confirmCls:
      "border-emerald-600 bg-emerald-700 text-white hover:bg-emerald-800 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950",
  },
  deferred: {
    title: "Tạm hoãn đề xuất",
    field: "Lý do tạm hoãn",
    placeholder: "Ví dụ: Chờ chốt nhà vận chuyển mới trong quý tới.",
    confirm: "Tạm hoãn",
    icon: <PauseCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
    confirmCls:
      "border-amber-600 bg-amber-600 text-white hover:bg-amber-700 dark:border-amber-500 dark:bg-amber-500 dark:text-zinc-950",
  },
  rejected: {
    title: "Từ chối đề xuất",
    field: "Lý do từ chối",
    placeholder: "Ví dụ: Trùng với đề xuất đã triển khai trước đó.",
    confirm: "Từ chối",
    icon: <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
    confirmCls:
      "border-rose-600 bg-rose-600 text-white hover:bg-rose-700 dark:border-rose-500 dark:bg-rose-500 dark:text-zinc-950",
  },
  outcome_reviewed: {
    title: "Đánh giá kết quả sau triển khai",
    field: "Bằng chứng kết quả",
    placeholder: "Ví dụ: Số phản ánh trễ giao hàng tháng 12 giảm từ 14 xuống 6 so với tháng 11.",
    confirm: "Lưu đánh giá",
    icon: <Star className="h-4 w-4 text-sky-600 dark:text-sky-400" />,
    confirmCls:
      "border-sky-600 bg-sky-600 text-white hover:bg-sky-700 dark:border-sky-500 dark:bg-sky-500 dark:text-zinc-950",
  },
};

function localIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function ActionDecisionDialog({ target, busy, serverError, onCancel, onConfirm }: ActionDecisionDialogProps) {
  const [text, setText] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [touched, setTouched] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!target) return;
    setText("");
    setTouched(false);
    const existing = target.currentReviewDate || "";
    setReviewDate(target.decision === "deferred" && (!existing || existing < localIsoDate()) ? localIsoDate(14) : existing);
    const prevFocus = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => textRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
      if (e.key === "Tab" && dialogRef.current) {
        const f = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), textarea:not([disabled])")
        );
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      prevFocus?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.actionId, target?.decision]);

  const decision = target?.decision;
  const copy = decision ? COPY[decision] : null;
  const trimmed = text.trim();
  const needsDate = decision === "deferred";
  const minChars = decision === "outcome_reviewed" ? 1 : MIN_REASON_CHARS;
  const textError =
    trimmed.length < minChars
      ? decision === "outcome_reviewed"
        ? "Cần ghi bằng chứng kết quả (INS 07)."
        : `Cần ghi lý do tối thiểu ${MIN_REASON_CHARS} ký tự (INS 06).`
      : "";
  const dateError = needsDate
    ? !/^\d{4}-\d{2}-\d{2}$/.test(reviewDate)
      ? "Chọn ngày review lại."
      : reviewDate < localIsoDate()
        ? "Ngày review phải từ hôm nay trở đi."
        : ""
    : "";
  const invalid = Boolean(textError || dateError);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!decision || invalid || busy) return;
    const payload: DecisionPayload = { decision };
    if (decision === "outcome_reviewed") payload.outcome_note = trimmed;
    else payload.reason = trimmed;
    if (needsDate) payload.review_date = reviewDate;
    onConfirm(payload);
  };

  const fieldCls =
    "w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:ring-2 focus:ring-emerald-500/30 dark:bg-zinc-950 dark:text-zinc-100";

  return (
    <AnimatePresence>
      {target && copy && (
        <motion.div
          key="decision-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.18 } }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          onClick={() => !busy && onCancel()}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="decision-title"
            initial={{ y: 12, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ y: 8, opacity: 0, transition: { duration: 0.15 } }}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#0E1117]"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={submit} noValidate>
              <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-zinc-800">
                <div className="min-w-0">
                  <h2 id="decision-title" className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-zinc-50">
                    {copy.icon}
                    {copy.title}
                  </h2>
                  <p className="mt-1 truncate text-xs text-slate-500 dark:text-zinc-400" title={target.title}>
                    #{target.actionId} · {target.title}
                    {target.owner ? ` · Phụ trách: ${target.owner}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={busy}
                  aria-label="Đóng"
                  className="cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 px-5 py-4">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="decision-text" className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      {copy.field} <span className="text-rose-600">*</span>
                    </label>
                    <span className="text-[11px] tabular-nums text-slate-400">
                      {trimmed.length}/{MAX_TEXT_CHARS}
                    </span>
                  </div>
                  <textarea
                    id="decision-text"
                    ref={textRef}
                    rows={4}
                    maxLength={MAX_TEXT_CHARS}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onBlur={() => setTouched(true)}
                    placeholder={copy.placeholder}
                    aria-invalid={touched && Boolean(textError)}
                    aria-describedby="decision-text-help"
                    className={`${fieldCls} resize-y ${
                      touched && textError ? "border-rose-400 dark:border-rose-700" : "border-slate-200 dark:border-zinc-800"
                    }`}
                  />
                  <p
                    id="decision-text-help"
                    className={`mt-1 text-[11px] ${touched && textError ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-zinc-400"}`}
                  >
                    {touched && textError
                      ? textError
                      : decision === "outcome_reviewed"
                        ? "Ghi số liệu hoặc mã bản ghi chứng minh tác động của hành động."
                        : "Lý do được lưu vào sổ hành động và nhật ký kiểm toán."}
                  </p>
                </div>

                {needsDate && (
                  <div>
                    <label htmlFor="decision-date" className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      <CalendarClock className="h-3.5 w-3.5" /> Ngày review lại <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="decision-date"
                      type="date"
                      min={localIsoDate()}
                      value={reviewDate}
                      onChange={(e) => setReviewDate(e.target.value)}
                      aria-invalid={touched && Boolean(dateError)}
                      className={`${fieldCls} ${
                        touched && dateError ? "border-rose-400 dark:border-rose-700" : "border-slate-200 dark:border-zinc-800"
                      }`}
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[
                        { label: "+7 ngày", days: 7 },
                        { label: "+14 ngày", days: 14 },
                        { label: "+30 ngày", days: 30 },
                      ].map((q) => (
                        <button
                          key={q.days}
                          type="button"
                          onClick={() => setReviewDate(localIsoDate(q.days))}
                          className="cursor-pointer rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                    {touched && dateError && <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{dateError}</p>}
                  </div>
                )}

                {serverError && (
                  <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50/90 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                    {serverError}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200/80 px-5 py-3.5 dark:border-zinc-800">
                <Button type="button" size="sm" onClick={onCancel} disabled={busy} className="rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none">
                  Hủy
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy || (touched && invalid)}
                  className={`rounded-lg font-sans text-xs font-semibold normal-case tracking-normal shadow-none ${copy.confirmCls}`}
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {copy.confirm}
                </Button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
