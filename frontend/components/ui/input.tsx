import * as React from "react";

import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", hasError = false, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        "flex h-10 w-full rounded-xl border bg-spatial-blue/90 px-3 py-2 text-sm text-spatial-text placeholder:text-spatial-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spatial-cyan focus-visible:ring-offset-1 focus-visible:ring-offset-spatial-navy disabled:cursor-not-allowed disabled:bg-spatial-surface/50 disabled:opacity-60",
        hasError ? "border-destructive focus-visible:ring-destructive" : "border-input",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
