import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Info } from "lucide-react";

interface InfoTooltipProps {
  label: string;
  content: ReactNode;
  align?: "left" | "right";
  icon?: ReactNode;
  className?: string;
}

const TIP_WIDTH = 256;

export function InfoTooltip({
  label,
  content,
  align = "left",
  icon,
  className = "",
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const tipId = useId();
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  // Placed before it opens: a phone widens the whole page as soon as anything sticks out of the screen.
  const toggle = () => {
    const wrap = wrapRef.current?.getBoundingClientRect();
    if (wrap) {
      const pad = 8;
      const page = document.documentElement.clientWidth;
      const width = Math.min(TIP_WIDTH, page - 2 * pad);
      const wanted = align === "right" ? wrap.right - width : wrap.left;
      setOffset(Math.max(pad, Math.min(wanted, page - pad - width)) - wrap.left);
    }
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    const onResize = () => setOpen(false);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={toggle}
        className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:ring-emerald-400"
      >
        {icon || <Info className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div
          id={tipId}
          role="tooltip"
          style={{ left: offset, width: TIP_WIDTH }}
          className="absolute top-full z-40 mt-1.5 max-w-[calc(100vw-16px)] rounded-lg border border-slate-200 bg-white p-2.5 text-left text-xs font-normal leading-relaxed text-slate-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {content}
        </div>
      )}
    </span>
  );
}
