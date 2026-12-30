import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        neutral: "border-spatial-muted/30 bg-spatial-surface/80 text-spatial-secondary",
        info: "border-spatial-cyan/40 bg-spatial-cyan/15 text-spatial-cyan",
        success: "border-spatial-teal/40 bg-spatial-teal/15 text-spatial-teal-light",
        warning: "border-amber-400/40 bg-amber-500/15 text-amber-300",
        danger: "border-red-400/40 bg-red-500/15 text-red-300",
        unlocked: "border-spatial-teal bg-spatial-teal/20 text-spatial-teal-light",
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
