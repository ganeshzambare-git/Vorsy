import * as React from "react";

import { cn } from "@/lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, hasError = false, rows = 4, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={hasError || undefined}
      className={cn(
        "flex min-h-[96px] w-full rounded-xl border bg-spatial-blue/90 px-3 py-2 text-sm text-spatial-text placeholder:text-spatial-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spatial-cyan focus-visible:ring-offset-1 focus-visible:ring-offset-spatial-navy disabled:cursor-not-allowed disabled:bg-spatial-surface/50 disabled:opacity-60",
        hasError ? "border-destructive focus-visible:ring-destructive" : "border-input",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
