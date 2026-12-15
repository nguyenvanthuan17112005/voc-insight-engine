import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

export const PUB_EASE = [0.23, 1, 0.32, 1] as const;

export function PublicPageFrame({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto max-w-[1200px] ${className}`}>
      {children}
    </div>
  );
}

export function SceneLabel({
  index,
  label,
  onAccent = false,
  onDark = false,
}: {
  index: string;
  label: string;
  onAccent?: boolean;
  onDark?: boolean;
}) {
  return (
    <div
      className={`inline-flex items-center gap-2 text-[13px] font-medium ${
        onAccent
          ? "text-emerald-100"
          : onDark
          ? "text-[#A1A1AA]"
          : "text-[var(--pub-text-secondary)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${
          onAccent ? "bg-emerald-200" : onDark ? "bg-emerald-400" : "bg-[var(--pub-accent)]"
        }`}
      />
      <span>
        {index} / {label}
      </span>
    </div>
  );
}

export function SectionPill({
  children,
  tone = "accent",
}: {
  children: ReactNode;
  tone?: "accent" | "neutral";
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[13px] font-medium ${
        tone === "accent"
          ? "bg-[var(--pub-accent-soft)] text-[var(--pub-accent)]"
          : "bg-[var(--pub-surface-2)] text-[var(--pub-text-secondary)]"
      }`}
    >
      {children}
    </span>
  );
}

export function RevealSection({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = Boolean(useReducedMotion());
  const [forceVisible, setForceVisible] = useState(reduced);

  useEffect(() => {
    if (reduced) {
      setForceVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setForceVisible(true), 600);
    return () => window.clearTimeout(timer);
  }, [reduced]);

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      animate={forceVisible ? { opacity: 1, y: 0 } : undefined}
      viewport={{ once: true, amount: 0.06 }}
      transition={{ duration: 0.3, delay, ease: PUB_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
