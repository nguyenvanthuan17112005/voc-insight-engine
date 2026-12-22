import { Fragment } from "react";
import { FileInput, ListChecks, ShieldCheck, Sparkles, Trash2, UserCheck, type LucideIcon } from "lucide-react";
import { formatNumberVi } from "@/locales/vi-VN";

/** Real totals from the server (build_intake_payload), never estimated here. */
export interface IntakePipelineData {
  received: number;
  valid: number;
  errors: number;
  spam: number;
  usable: number;
  labelled: number;
  reviewed: number;
  needs_review: number;
}

interface Step {
  label: string;
  icon: LucideIcon;
  value: number;
  of: number;
  note: string;
  onNote?: () => void;
  warn?: boolean;
}

/** Where all imported feedback stands, from the raw rows to a person's check. */
export function IntakePipeline({
  data,
  runningFiles,
  onShowErrors,
  onGoReview,
}: {
  data: IntakePipelineData;
  /** Files being imported right now; 0 when idle. */
  runningFiles: number;
  onShowErrors: () => void;
  onGoReview: () => void;
}) {
  const n = formatNumberVi;
  const unlabelled = data.usable - data.labelled;
  const running = runningFiles > 0;
  const steps: Step[] = [
    { label: "Nhận vào", icon: FileInput, value: data.received, of: data.received, note: "dòng phản hồi" },
    {
      label: "Kiểm tra", icon: ShieldCheck, value: data.valid, of: data.received,
      note: data.errors > 0 ? `${n(data.errors)} dòng lỗi` : "không có lỗi",
      onNote: data.errors > 0 ? onShowErrors : undefined, warn: true,
    },
    { label: "Lọc tin rác", icon: Trash2, value: data.usable, of: data.valid, note: data.spam > 0 ? `bỏ ${n(data.spam)} tin rác` : "không có tin rác" },
    { label: "AI phân loại", icon: Sparkles, value: data.labelled, of: data.usable, note: unlabelled > 0 ? `${n(unlabelled)} chưa rõ chủ đề` : "đã gắn đủ chủ đề" },
    {
      label: "Kiểm duyệt", icon: UserCheck, value: data.reviewed, of: data.reviewed + data.needs_review,
      note: data.needs_review > 0 ? `${n(data.needs_review)} đang chờ duyệt` : "không còn mục chờ",
      onNote: data.needs_review > 0 ? onGoReview : undefined,
    },
  ];

  return (
    <section className="ui-card p-5" aria-label="Tiến trình xử lý" aria-busy={running}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="ui-title inline-flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-brand-ink" /> Tiến trình xử lý
        </h2>
        <span role="status" className="text-[13px] text-soft">
          {running ? `Đang xử lý ${n(runningFiles)} tệp…` : "Toàn bộ dữ liệu đã nhập"}
        </span>
      </div>

      <ol className="mt-6 flex flex-col gap-5 md:flex-row md:items-start md:gap-0">
        {steps.map((s, i) => {
          const share = s.of > 0 ? Math.min(100, (s.value / s.of) * 100) : 0;
          const done = s.of > 0 && s.value >= s.of;
          const Icon = s.icon;
          return (
            <Fragment key={s.label}>
              {i > 0 && (
                <li aria-hidden="true" className="mt-5 hidden h-0.5 min-w-4 flex-1 overflow-hidden rounded-full bg-line md:block">
                  <span
                    className={`block h-full bg-brand ${running ? "animate-pulse motion-reduce:animate-none" : ""}`}
                    style={{ width: steps[i - 1].value > 0 && (s.value > 0 || running) ? "100%" : "0%", transition: "width 500ms ease" }}
                  />
                </li>
              )}
              <li className="flex items-center gap-4 md:w-40 md:flex-col md:gap-0 md:text-center">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                    done ? "border-brand bg-brand text-white" : "border-field-line bg-inset text-brand-ink"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1 md:mt-3 md:w-full md:px-2">
                  <p className="text-[13px] font-medium text-soft">{s.label}</p>
                  <p className="text-2xl font-semibold text-ink tabular-nums">{n(s.value)}</p>
                  <div className="my-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${share}%`, transition: "width 500ms ease" }} />
                  </div>
                  {s.onNote ? (
                    <button
                      type="button"
                      onClick={s.onNote}
                      className={`min-h-8 cursor-pointer text-[13px] font-medium hover:underline max-sm:min-h-10 ${s.warn ? "text-danger-ink" : "text-brand-ink"}`}
                    >
                      {s.note}
                    </button>
                  ) : (
                    <p className="text-[13px] leading-8 text-soft">{s.note}</p>
                  )}
                </div>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </section>
  );
}