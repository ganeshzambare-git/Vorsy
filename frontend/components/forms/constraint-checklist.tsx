import { CheckCircle2, Circle } from "lucide-react";

import type { ConstraintStatusItem } from "@/lib/validation/services";
import { cn } from "@/lib/utils";

export function ConstraintChecklist({
  constraints,
  title = "Five-Constraint Readiness Gate",
}: {
  constraints: ConstraintStatusItem[];
  title?: string;
}) {
  const passedCount = constraints.filter((c) => c.complete).length;

  return (
    <div
      aria-label={title}
      className="rounded-2xl border border-outline-variant bg-brand-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
        <h3 className="font-heading text-sm font-bold text-brand-primary">{title}</h3>
        <span className="font-mono text-xs font-semibold tabular-nums text-brand-teal">
          {passedCount}/{constraints.length} Complete
        </span>
      </div>

      <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {constraints.map((item) => (
          <li
            key={item.key}
            className={cn(
              "flex items-start gap-2 rounded-xl border p-3 text-xs",
              item.complete
                ? "border-brand-teal/40 bg-brand-unlocked text-brand-primary"
                : "border-outline-variant glass-panel-3d text-muted-foreground",
            )}
          >
            {item.complete ? (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal"
                aria-hidden="true"
              />
            ) : (
              <Circle
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-secondary/40"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0">
              <p className="font-semibold text-brand-primary">{item.label}</p>
              <p className="mt-0.5 leading-snug">{item.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
