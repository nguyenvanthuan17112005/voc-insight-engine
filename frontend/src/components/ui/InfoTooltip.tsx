import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Info } from "lucide-react";

interface InfoTooltipProps {
  label: string;
  content: ReactNode;
  align?: "left" | "right";
  icon?: ReactNode;
  className?: string;
}

export function InfoTooltip({
  label,
  content,
  align = "left",
  icon,
  className = "",
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const [shiftX, setShiftX] = useState(0);
  const tipId = useId();
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setShiftX(0);
      return;
    }
    const updatePosition = () => {
      const el = tipRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pad = 8;
      let dx = 0;
      if (rect.left < pad) {
        dx = pad - rect.left;
      } else if (rect.right > window.innerWidth - pad) {
        dx = window.innerWidth - pad - rect.right;
      }
      if (dx !== 0) {
        setShiftX((prev) => prev + dx);
      }
    };
    const raf = requestAnimationFrame(updatePosition);
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:ring-emerald-400"
      >
        {icon || <Info className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div
          ref={tipRef}
          id={tipId}
          role="tooltip"
          style={shiftX !== 0 ? { transform: `translateX(${shiftX}px)` } : undefined}
          className={`absolute top-full z-40 mt-1.5 w-64 max-w-[calc(100vw-16px)] rounded-lg border border-slate-200 bg-white p-2.5 text-left text-xs font-normal leading-relaxed text-slate-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {content}
        </div>
      )}
    </span>
  );
}
