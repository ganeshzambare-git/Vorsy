import { Loader2 } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function LoadingState({
  label = "Loading workspace...",
  variant = "spinner",
  rows = 3,
  className,
}: {
  label?: string;
  variant?: "spinner" | "skeleton";
  rows?: number;
  className?: string;
}) {
  if (variant === "skeleton") {
    return (
      <div role="status" aria-label={label} className={cn("space-y-3", className)}>
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-2xl" />
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={cn(
        "flex items-center justify-center gap-2.5 rounded-2xl border border-outline-variant glass-panel-3d px-6 py-10 text-sm font-medium text-brand-secondary",
        className,
      )}
    >
      <Loader2 className="h-4 w-4 animate-spin text-brand-teal" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
