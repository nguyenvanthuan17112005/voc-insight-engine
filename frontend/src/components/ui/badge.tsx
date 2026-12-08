import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-blue-700/25 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-950/60 dark:text-blue-300",
        positive:
          "border-emerald-700/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-300",
        negative:
          "border-red-700/25 bg-red-50 text-red-800 dark:border-red-500/35 dark:bg-red-950/60 dark:text-red-300",
        mixed:
          "border-amber-700/25 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/60 dark:text-amber-300",
        neutral:
          "border-zinc-900/15 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
