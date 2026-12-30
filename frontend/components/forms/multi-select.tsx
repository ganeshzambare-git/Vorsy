"use client";

import * as React from "react";
import { ChevronDown, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export interface MultiSelectOption {
  value: string;
  label: string;
}

export interface MultiSelectProps {
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}

export function MultiSelect({
  options,
  selected,
  onChange,
  placeholder = "Select options",
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false);

  const toggleValue = (val: string) => {
    onChange(
      selected.includes(val) ? selected.filter((item) => item !== val) : [...selected, val],
    );
  };

  return (
    <div className="relative space-y-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
      >
        <span className={cn(!selected.length && "text-muted-foreground")}>
          {selected.length ? `${selected.length} selected` : placeholder}
        </span>
        <ChevronDown className="h-4 w-4 opacity-60" aria-hidden="true" />
      </button>

      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((val) => {
            const label = options.find((opt) => opt.value === val)?.label ?? val;
            return (
              <Badge key={val} variant="info" className="gap-1">
                <span>{label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${label}`}
                  onClick={() => toggleValue(val)}
                  className="rounded-full hover:text-destructive focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-accent"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </Badge>
            );
          })}
        </div>
      ) : null}

      {open ? (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border border-border glass-panel-3d p-2 shadow-lg"
        >
          {options.map((opt) => {
            const checked = selected.includes(opt.value);
            return (
              <label
                key={opt.value}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-brand-surface"
              >
                <Checkbox checked={checked} onCheckedChange={() => toggleValue(opt.value)} />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
