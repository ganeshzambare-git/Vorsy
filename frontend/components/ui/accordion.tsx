"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export interface AccordionItem {
  id: string;
  question: string;
  answer: string;
}

export function Accordion({
  items,
  defaultOpenIndex = 0,
  className,
}: {
  items: AccordionItem[];
  defaultOpenIndex?: number | null;
  className?: string;
}) {
  const [openIdx, setOpenIdx] = React.useState<number | null>(defaultOpenIndex);

  return (
    <div className={cn("space-y-3", className)}>
      {items.map((item, idx) => {
        const isOpen = openIdx === idx;
        const panelId = `accordion-panel-${item.id}`;
        const buttonId = `accordion-btn-${item.id}`;
        return (
          <div
            key={item.id}
            className={cn(
              "rounded-xl border transition-colors",
              isOpen
                ? "border-brand-teal/40 bg-surface-low shadow-sm"
                : "border-outline-variant bg-white",
            )}
          >
            <button
              id={buttonId}
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent sm:text-base"
            >
              <span>{item.question}</span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-brand-teal transition-transform duration-150",
                  isOpen ? "rotate-180" : "",
                )}
                aria-hidden="true"
              />
            </button>
            {isOpen ? (
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className="border-t border-outline-variant px-5 py-3.5 text-sm leading-relaxed text-muted-foreground"
              >
                {item.answer}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
