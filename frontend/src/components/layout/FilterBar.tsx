import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { channelLabelVi, displayOrUnknown, THEME_LABELS } from "@/lib/api";
import { formatPeriodVi } from "@/lib/labels";
import { formatNumberVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { OverviewData } from "@/types/voc";

export interface FilterState {
  period: string;
  site: string;
  channel: string;
  product_id: string;
  theme_id: string;
  sentiment: string;
  q: string;
  page: number;
  hide_spam: boolean;
  /** Only used by the priority list. */
  handling: "all" | "unassigned" | "open" | "done";
}

interface FilterBarProps {
  filters: FilterState;
  overview: OverviewData | null;
  /** The feedback lists add search, theme and sentiment; the priority list also adds the handling state. */
  list?: "explorer" | "priority";
  /** Number of matches, shown at the end of the row on the lists. */
  total?: number;
  onChange: (patch: Partial<FilterState>) => void;
  onReset: () => void;
}

const TYPING_PAUSE_MS = 350;

/** One row of filters. Every choice applies at once, so there is no "apply" or "search" button. */
export function FilterBar({ filters, overview, list, total, onChange, onReset }: FilterBarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);

  // The box follows the keys; the list follows a moment after typing stops.
  const [text, setText] = useState(filters.q);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => setText(filters.q), [filters.q]);
  useEffect(() => {
    if (text === filters.q) return;
    const t = window.setTimeout(() => onChangeRef.current({ q: text, page: 1 }), TYPING_PAUSE_MS);
    return () => window.clearTimeout(t);
  }, [text, filters.q]);

  // Newest month first. Keep the chosen month listed even if its data was just removed.
  const periods = Array.from(
    new Set([...(overview?.filter_options.periods || []), ...(filters.period !== "all" ? [filters.period] : [])])
  )
    .sort()
    .reverse();

  const pick = (key: "period" | "site" | "channel" | "product_id" | "theme_id" | "sentiment" | "handling", aria: string, options: ReactNode) => (
    <select
      key={key}
      aria-label={aria}
      value={filters[key]}
      onChange={(e) => onChange({ [key]: e.target.value, page: 1 })}
      className={`ui-field w-full min-w-0 sm:w-auto sm:max-w-60 ${
        filters[key] !== "all" ? "border-emerald-600! font-medium dark:border-emerald-500!" : ""
      }`}
    >
      {options}
    </select>
  );

  const period = pick("period", VI_WORKSPACE.filters.periodAria, (
    <>
      <option value="all">{VI_WORKSPACE.filters.allBatches}</option>
      {periods.map((p) => <option key={p} value={p}>{formatPeriodVi(p)}</option>)}
    </>
  ));
  const channel = pick("channel", VI_WORKSPACE.filters.channelAria, (
    <>
      <option value="all">{VI_WORKSPACE.filters.allChannels}</option>
      {(overview?.filter_options.channels || []).map((c) => <option key={c} value={c}>{channelLabelVi(c)}</option>)}
    </>
  ));

  const hiddenActive = [
    list && filters.channel !== "all",
    filters.site !== "all",
    filters.product_id !== "all",
    list && !filters.hide_spam,
  ].filter(Boolean).length;
  const activeCount =
    hiddenActive +
    [
      filters.period !== "all",
      !list && filters.channel !== "all",
      list && filters.theme_id !== "all",
      list && filters.sentiment !== "all",
      list === "priority" && filters.handling !== "all",
    ].filter(Boolean).length;
  const canClear = activeCount > 0 || Boolean(list && text);

  return (
    <section aria-label={VI_WORKSPACE.filters.title} className="mb-4 flex flex-wrap items-center gap-2">
      {list && (
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-soft" />
          <input
            type="text"
            aria-label="Tìm phản hồi"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onChange({ q: text, page: 1 });
            }}
            placeholder="Tìm mã hoặc nội dung"
            className="ui-field w-full pr-9! pl-9!"
          />
          {text && (
            <button
              type="button"
              aria-label="Xóa từ khóa"
              onClick={() => {
                setText("");
                onChange({ q: "", page: 1 });
              }}
              className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center text-soft hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        aria-expanded={phoneOpen}
        onClick={() => setPhoneOpen((v) => !v)}
        className={`inline-flex min-h-10 cursor-pointer items-center gap-2 text-[13px] font-medium sm:hidden ${
          activeCount > 0 ? "text-brand-ink" : "text-soft"
        }`}
      >
        <SlidersHorizontal className="h-4 w-4" />
        Bộ lọc{activeCount > 0 && ` (${activeCount})`}
        <ChevronDown className={`h-4 w-4 transition-transform ${phoneOpen ? "rotate-180" : ""}`} />
      </button>

      <div className={`${phoneOpen ? "grid" : "hidden"} order-last w-full grid-cols-2 items-center gap-2 sm:order-none sm:contents`}>
        {list && pick("theme_id", "Lọc chủ đề", (
          <>
            <option value="all">Tất cả chủ đề</option>
            {Object.entries(THEME_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </>
        ))}
        {list && pick("sentiment", "Lọc cảm xúc", (
          <>
            <option value="all">Tất cả cảm xúc</option>
            <option value="negative">Tiêu cực</option>
            <option value="mixed">Hỗn hợp</option>
            <option value="neutral">Trung tính</option>
            <option value="positive">Tích cực</option>
          </>
        ))}
        {list === "priority" && pick("handling", "Lọc tình trạng xử lý", (
          <>
            <option value="all">Mọi tình trạng</option>
            <option value="unassigned">Chưa giao</option>
            <option value="open">Đã giao, chưa xong</option>
            <option value="done">Đã xong</option>
          </>
        ))}
        {period}
        {!list && channel}

        <button
          type="button"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((v) => !v)}
          className={`inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg px-2 text-[13px] font-medium transition-colors hover:text-ink sm:min-h-9 ${
            hiddenActive > 0 ? "text-brand-ink" : "text-soft"
          }`}
        >
          Lọc thêm{hiddenActive > 0 && ` (${hiddenActive})`}
          <ChevronDown className={`h-4 w-4 transition-transform ${moreOpen ? "rotate-180" : ""}`} />
        </button>

        {moreOpen && (
          <>
            {list && channel}
            {pick("site", VI_WORKSPACE.filters.siteAria, (
              <>
                <option value="all">{VI_WORKSPACE.filters.allSites}</option>
                {(overview?.filter_options.sites || []).map((s) => <option key={s} value={s}>{displayOrUnknown(s)}</option>)}
              </>
            ))}
            {pick("product_id", VI_WORKSPACE.filters.productAria, (
              <>
                <option value="all">{VI_WORKSPACE.filters.allProducts}</option>
                {(overview?.filter_options.products || []).map((p) => <option key={p} value={p}>{displayOrUnknown(p)}</option>)}
              </>
            ))}
            {list && (
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 px-1 text-[13px] text-soft sm:min-h-9">
                <input
                  type="checkbox"
                  checked={filters.hide_spam}
                  onChange={(e) => onChange({ hide_spam: e.target.checked, page: 1 })}
                  className="h-4 w-4 accent-emerald-600"
                />
                Ẩn tin rác
              </label>
            )}
          </>
        )}
      </div>

      {canClear && (
        <button
          type="button"
          onClick={() => {
            setText("");
            onReset();
          }}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-brand-ink hover:underline sm:min-h-9"
        >
          <X className="h-4 w-4" /> Xóa lọc
        </button>
      )}
      {list && total != null && (
        <span role="status" className="ml-auto text-[13px] text-soft tabular-nums">
          {formatNumberVi(total)} phản hồi
        </span>
      )}
    </section>
  );
}