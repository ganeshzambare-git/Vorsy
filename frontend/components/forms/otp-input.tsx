"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export interface OtpInputProps {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}

export function OtpInput({
  length = 6,
  value,
  onChange,
  disabled = false,
  hasError = false,
}: OtpInputProps) {
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? "");

  const updateDigit = (index: number, char: string) => {
    const clean = char.replace(/\D/g, "");
    if (!clean) {
      const next = digits.map((d, i) => (i === index ? "" : d)).join("");
      onChange(next);
      return;
    }
    const nextDigits = [...digits];
    for (let offset = 0; offset < clean.length && index + offset < length; offset += 1) {
      nextDigits[index + offset] = clean[offset] ?? "";
    }
    onChange(nextDigits.join("").slice(0, length));
    const focusIndex = Math.min(index + clean.length, length - 1);
    inputRefs.current[focusIndex]?.focus();
  };

  return (
    <div className="flex items-center gap-2" role="group" aria-label="One-time verification code">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={length}
          aria-label={`Digit ${index + 1} of ${length}`}
          value={digit}
          disabled={disabled}
          onChange={(e) => updateDigit(index, e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (pasted) {
              e.preventDefault();
              updateDigit(index, pasted);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digit && index > 0) {
              inputRefs.current[index - 1]?.focus();
            } else if (e.key === "ArrowLeft" && index > 0) {
              inputRefs.current[index - 1]?.focus();
            } else if (e.key === "ArrowRight" && index < length - 1) {
              inputRefs.current[index + 1]?.focus();
            }
          }}
          className={cn(
            "h-11 w-10 rounded-md border glass-panel-3d text-center font-mono text-base font-semibold text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent disabled:opacity-50",
            hasError ? "border-destructive" : "border-input",
          )}
        />
      ))}
    </div>
  );
}
