import type * as React from "react";

export interface MetricCardProps {
  label: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
}

export function MetricCard({ label, value, hint, icon }: MetricCardProps) {
  return (
    <div className="rounded-2xl border border-outline-variant glass-panel-3d p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        {icon ? <span className="text-brand-teal">{icon}</span> : null}
      </div>
      <p className="mt-2 font-heading text-2xl font-bold text-brand-primary tabular-nums">{value}</p>
      {hint ? <p className="mt-1 font-mono text-xs text-muted-foreground tabular-nums">{hint}</p> : null}
    </div>
  );
}
