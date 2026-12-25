"use client";

import * as React from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: "right" | "bottom";
  children: React.ReactNode;
  className?: string;
}

/**
 * Accessible slide-over / mobile bottom-sheet drawer for filters,
 * application submission, and ledger detail inspection.
 */
export function Drawer({
  open,
  onClose,
  title,
  description,
  side = "right",
  children,
  className,
}: DrawerProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex bg-brand-primary/55 backdrop-blur-[1px]",
        side === "bottom" ? "items-end justify-center" : "justify-end",
      )}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "flex flex-col bg-white shadow-2xl",
          side === "bottom"
            ? "max-h-[88vh] w-full rounded-t-2xl border-t border-outline-variant p-5"
            : "h-full w-full max-w-md border-l border-outline-variant p-6",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-4">
          <div>
            <h2 className="font-heading text-lg font-bold text-brand-primary">{title}</h2>
            {description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-brand-surface text-brand-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-4 flex-1 overflow-y-auto pr-1">{children}</div>
      </div>
    </div>
  );
}
