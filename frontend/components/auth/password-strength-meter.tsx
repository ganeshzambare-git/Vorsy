import { Check, Circle } from "lucide-react";

import { cn } from "@/lib/utils";

const RULES = [
  { label: "12+ characters", test: (v: string) => v.length >= 12 },
  { label: "Uppercase letter", test: (v: string) => /[A-Z]/.test(v) },
  { label: "Lowercase letter", test: (v: string) => /[a-z]/.test(v) },
  { label: "Number", test: (v: string) => /\d/.test(v) },
  { label: "Special character", test: (v: string) => /[^A-Za-z0-9]/.test(v) },
];

export function PasswordStrengthMeter({ password }: { password: string }) {
  const passed = RULES.filter((rule) => rule.test(password)).length;
  const pct = (passed / RULES.length) * 100;

  return (
    <div className="space-y-2 rounded-md border border-border bg-spatial-navy/45/60 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-brand-primary">Password strength</span>
        <span className="font-mono text-muted-foreground">
          {passed}/{RULES.length} checks
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full transition-all",
            passed <= 2 ? "bg-destructive" : passed <= 4 ? "bg-amber-500" : "bg-brand-teal",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <ul className="grid grid-cols-2 gap-1 text-[11px]">
        {RULES.map((rule) => {
          const ok = rule.test(password);
          return (
            <li
              key={rule.label}
              className={cn(
                "flex items-center gap-1.5",
                ok ? "text-brand-teal font-medium" : "text-muted-foreground",
              )}
            >
              {ok ? (
                <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              )}
              <span>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
