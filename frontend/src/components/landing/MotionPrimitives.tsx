import { type ReactNode, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

export const SIGNATURE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const SPRING_SCROLL = { stiffness: 120, damping: 24, mass: 0.35 };
export const SPRING_UI = { type: "spring" as const, stiffness: 360, damping: 30, mass: 0.8 };

export function ClipRevealLine({
  children,
  delay = 0,
  className = "",
  trigger = "mount",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  trigger?: "mount" | "inView";
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <span className={`block ${className}`}>{children}</span>;
  }

  return (
    <span className="block overflow-hidden">
      <motion.span
        className={`block ${className}`}
        initial={{ y: "105%", opacity: 0 }}
        {...(trigger === "inView"
          ? {
              whileInView: { y: "0%", opacity: 1 },
              viewport: { once: true, amount: 0.2 },
            }
          : {
              animate: { y: "0%", opacity: 1 },
            })}
        transition={{ duration: 0.68, delay, ease: SIGNATURE_EASE }}
      >
        {children}
      </motion.span>
    </span>
  );
}

export function MagneticButton({
  children,
  onClick,
  className = "",
  variant = "primary",
  type = "button",
  ariaLabel,
  strength = 4,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  variant?: "primary" | "secondary" | "ghost";
  type?: "button" | "submit";
  ariaLabel?: string;
  strength?: number;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const reduced = useReducedMotion();
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const isFinePointer =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: fine)").matches;

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (reduced || !isFinePointer || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setOffset({
      x: Math.max(-strength, Math.min(strength, relX * strength * 2)),
      y: Math.max(-strength, Math.min(strength, relY * strength * 2)),
    });
  };

  const handleMouseLeave = () => {
    if (offset.x !== 0 || offset.y !== 0) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const variantClasses =
    variant === "primary"
      ? "border border-emerald-400/75 bg-emerald-500 text-zinc-950 shadow-[0_0_16px_rgba(16,185,129,0.18)] hover:bg-emerald-400"
      : variant === "secondary"
        ? "border border-white/20 bg-white/[0.04] text-zinc-100 hover:border-emerald-400/55 hover:bg-emerald-500/10 hover:text-white"
        : "border border-transparent bg-transparent text-zinc-300 hover:text-emerald-300";

  return (
    <motion.button
      ref={ref}
      type={type}
      aria-label={ariaLabel}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      animate={reduced || !isFinePointer ? undefined : { x: offset.x, y: offset.y }}
      whileTap={reduced ? undefined : { scale: 0.985 }}
      transition={{ type: "spring", stiffness: 340, damping: 24, mass: 0.45 }}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${variantClasses} ${className}`}
    >
      {children}
    </motion.button>
  );
}

export function SpotlightCard({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const [pos, setPos] = useState({ x: -200, y: -200, active: false });

  const isFinePointer =
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: fine)").matches;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced || !isFinePointer || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setPos((prev) => (prev.active ? { ...prev, active: false } : prev));
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      initial={reduced ? undefined : { opacity: 0, y: 18 }}
      whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.52, delay, ease: SIGNATURE_EASE }}
      className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-[#080D0B]/90 transition-colors duration-300 hover:border-emerald-400/30 ${className}`}
    >
      {!reduced && isFinePointer && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: pos.active ? 1 : 0,
            background: `radial-gradient(340px circle at ${pos.x}px ${pos.y}px, rgba(16, 185, 129, 0.09), transparent 72%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}
