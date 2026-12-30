import { Inbox } from "lucide-react";
import type * as React from "react";

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border glass-panel-3d px-6 py-10 text-center">
      <div className="mb-3 rounded-full bg-brand-surface p-3 text-brand-teal">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-heading text-base font-semibold text-brand-primary">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
