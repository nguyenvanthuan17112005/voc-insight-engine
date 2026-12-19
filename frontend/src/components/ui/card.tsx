import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-[2px] border border-zinc-900/20 bg-white text-zinc-950 shadow-[2px_2px_0px_rgba(9,9,11,0.08)] transition-colors dark:border-zinc-800 dark:bg-[#111115] dark:text-zinc-100 dark:shadow-[2px_2px_0px_rgba(0,0,0,0.6)]",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-2 border-b border-zinc-900/10 p-4 pb-3 dark:border-zinc-800/80",
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        "font-display text-[13.5px] font-bold uppercase tracking-wide leading-none text-zinc-950 dark:text-zinc-50",
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("mt-1.5 text-xs text-zinc-600 dark:text-zinc-400", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-4 pt-3", className)} {...props} />;
}
