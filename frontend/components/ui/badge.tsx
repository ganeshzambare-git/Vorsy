import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        neutral: "border-border bg-brand-surface text-brand-secondary",
        info: "border-brand-accent/40 bg-brand-accent/15 text-brand-primary",
        success: "border-brand-teal/30 bg-brand-unlocked text-brand-teal",
        warning: "border-amber-300 bg-amber-50 text-amber-900",
        danger: "border-destructive/30 bg-destructive/10 text-destructive",
        unlocked: "border-brand-teal bg-brand-unlocked text-brand-teal",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
