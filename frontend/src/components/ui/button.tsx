import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-[2px] text-xs font-mono font-medium uppercase tracking-wider transition-all duration-100 cursor-pointer disabled:opacity-45 disabled:pointer-events-none active:translate-x-[1px] active:translate-y-[1px]",
  {
    variants: {
      variant: {
        default:
          "border border-zinc-900/25 bg-white text-zinc-900 hover:border-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-400 dark:hover:bg-zinc-800",
        primary:
          "border border-zinc-900 bg-zinc-950 text-zinc-50 brutal-shadow-sm hover:bg-zinc-800 dark:border-emerald-400 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400 font-semibold",
        ok: "border border-emerald-700/40 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60",
        warn: "border border-amber-700/40 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60",
        danger:
          "border border-red-700/40 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60",
      },
      size: {
        default: "px-3 py-1.5",
        sm: "px-2.5 py-1 text-[11px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
