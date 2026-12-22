import { useId, useState } from "react";
import { CheckCircle2, UserPlus, UserRoundCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiRequest, formatKw } from "@/lib/api";
import type { FeedbackItem, ItemHandling, RoleType } from "@/types/voc";

const DEFAULT_DUE_DAYS = 3;

function localIsoDate(addDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const isOverdue = (h: ItemHandling) => h.state === "open" && Boolean(h.due_date) && h.due_date < localIsoDate();

function stateLabel(h: ItemHandling): string {
  if (h.state === "done") return "Đã xong";
  if (isOverdue(h)) return "Quá hạn";
  if (h.status === "deferred") return "Tạm hoãn";
  return h.status === "proposed" ? "Đã giao" : "Đang xử lý";
}

/** Small state pill for lists. Unassigned is only worth a pill where someone has to act on it. */
export function HandlingBadge({
  handling,
  showUnassigned = false,
}: {
  handling?: ItemHandling | null;
  showUnassigned?: boolean;
}) {
  if (!handling && !showUnassigned) return null;
  const variant = !handling || isOverdue(handling) ? "negative" : handling.state === "done" ? "positive" : "mixed";
  return (
    <Badge
      variant={variant}
      className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal"
    >
      {handling ? stateLabel(handling) : "Chưa giao"}
    </Badge>
  );
}

interface HandlingPanelProps {
  item: FeedbackItem;
  role: RoleType;
  onAssigned: (recordId: string) => void;
  onGoReports: () => void;
  className?: string;
}

/** Who handles this feedback, or a short form to hand it to someone. Saves to the internal action register. */
export function HandlingPanel({ item, role, onAssigned, onGoReports, className = "" }: HandlingPanelProps) {
  const uid = useId();
  const theme = (item.aspects || []).find((a) => a.sentiment === "negative") || item.aspects?.[0];
  // Everyone signed in can read the register, so the suggested title never repeats the feedback text.
  const keywords = item.priority_flag ? formatKw(item.priority_keywords) : "";
  const suggestedTitle = `Kiểm tra: ${theme?.theme_label || "phản hồi khách hàng"}${keywords ? ` (${keywords})` : ""}`;

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(suggestedTitle);
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState(localIsoDate(DEFAULT_DUE_DAYS));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const box = `rounded-lg border border-line bg-slate-50/70 p-3 dark:bg-[#13161D] ${className}`;
  const labelCls = "mb-1 block text-xs font-medium text-soft";
      if (item.handling) {
    const h = item.handling;
    return (
      <div className={`${box} flex flex-wrap items-center gap-x-3 gap-y-2`}>
        {h.state === "done" ? (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-ink" />
        ) : (
          <UserRoundCheck className="h-5 w-5 shrink-0 text-soft" />
        )}
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-semibold break-words text-ink">{h.owner}</div>
          {h.due_date && (
            <div className="text-xs text-soft">Hạn {h.due_date.split("-").reverse().join("/")}</div>
          )}
        </div>
        <HandlingBadge handling={h} />
        <button
          type="button"
          onClick={onGoReports}
          className="cursor-pointer text-xs font-semibold text-brand-ink underline underline-offset-2 hover:no-underline"
        >
          Cập nhật
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <Button variant="primary" onClick={() => setOpen(true)} className={`w-full ${className}`}>
        <UserPlus className="h-4 w-4" />
        Giao xử lý
      </Button>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!title.trim()) return setError("Nhập việc cần làm.");
    if (!owner.trim()) return setError("Nhập người phụ trách.");
    if (!due || due < localIsoDate()) return setError("Chọn hạn từ hôm nay trở đi.");
    setBusy(true);
    setError("");
    try {
      await apiRequest("/api/actions", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme_name: theme?.theme_id || "",
          title: title.trim(),
          owner: owner.trim(),
          evidence_ref: item.record_id,
          review_date: due,
        }),
      });
      setOpen(false);
      onAssigned(item.record_id);
    } catch (err: any) {
      setError(String(err?.message || "Chưa giao được, vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Giao xử lý" className={`${box} space-y-3`}>
      <div>
        <label htmlFor={`${uid}-title`} className={labelCls}>
          Việc cần làm
        </label>
        <input id={`${uid}-title`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className="ui-field w-full" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-owner`} className={labelCls}>
            Người phụ trách
          </label>
          <input
            id={`${uid}-owner`}
            autoFocus
            value={owner}
            maxLength={100}
            placeholder="Ví dụ: Tổ kỹ thuật"
            onChange={(e) => setOwner(e.target.value)}
            className="ui-field w-full"
          />
        </div>
        <div>
          <label htmlFor={`${uid}-due`} className={labelCls}>
            Hạn xử lý
          </label>
          <input
            id={`${uid}-due`}
            type="date"
            min={localIsoDate()}
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="ui-field w-full"
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-danger-ink">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" onClick={() => setOpen(false)} disabled={busy}>
          Hủy
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Đang lưu…" : "Giao việc"}
        </Button>
      </div>
    </form>
  );
}
