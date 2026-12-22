import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Shape and type come from .ui-btn in styles/ui-kit.css. One primary button per area. */
const buttonVariants = cva("ui-btn", {
  variants: {
    variant: {
      default: "border-field-line bg-card text-ink hover:bg-inset",
      primary: "bg-brand font-semibold text-on-brand hover:bg-brand-hover",
      ok: "border-brand-ink/40 bg-card text-brand-ink hover:bg-inset",
      warn: "border-amber-600/40 bg-card text-amber-800 hover:bg-inset dark:text-amber-300",
      danger: "border-danger-ink/40 bg-card text-danger-ink hover:bg-inset",
      dangerSolid: "bg-danger font-semibold text-white hover:bg-danger-hover",
    },
    size: {
      default: "",
      sm: "sm:min-h-8 px-3 py-1",
      lg: "min-h-10 px-4 text-sm",
    },
  },
  defaultVariants: { variant: "default", size: "default" },
});

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
