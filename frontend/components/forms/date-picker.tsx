"use client";

import { Calendar } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  hasError?: boolean;
  disabled?: boolean;
  className?: string;
}

export function DatePicker({
  value,
  onChange,
  min,
  max,
  id,
  hasError = false,
  disabled = false,
  className,
}: DatePickerProps) {
  return (
    <div className={cn("relative", className)}>
      <Calendar
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        hasError={hasError}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="pl-9 font-mono"
      />
    </div>
  );
}
