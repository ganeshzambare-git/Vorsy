import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spatial-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-spatial-navy disabled:pointer-events-none disabled:opacity-50 active:translate-y-0.5",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-r from-spatial-teal to-spatial-cyan text-slate-950 font-bold shadow-[0_8px_24px_-6px_rgba(34,211,238,0.5)] hover:brightness-110 hover:-translate-y-0.5",
        secondary:
          "glass-panel-3d border border-spatial-cyan/30 text-spatial-text hover:border-spatial-cyan/70 hover:-translate-y-0.5",
        accent:
          "bg-spatial-teal-light text-slate-950 font-bold shadow-[0_8px_24px_-8px_rgba(94,234,212,0.55)] hover:brightness-110 hover:-translate-y-0.5",
        yellow:
          "bg-spatial-cyan/15 text-spatial-cyan border border-spatial-cyan/45 font-bold hover:bg-spatial-cyan/25 hover:-translate-y-0.5",
        teal: "bg-spatial-teal text-slate-950 font-bold hover:bg-spatial-teal/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-spatial-muted/35 bg-spatial-surface/70 text-spatial-text hover:border-spatial-cyan/60 hover:bg-spatial-surface",
        ghost: "text-spatial-secondary hover:bg-spatial-surface/60 hover:text-spatial-text",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-lg px-3 text-xs",
        lg: "h-12 rounded-xl px-6 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{children}</span>
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
