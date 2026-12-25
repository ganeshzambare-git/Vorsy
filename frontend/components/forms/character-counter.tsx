import { cn } from "@/lib/utils";

export function CharacterCounter({
  currentLength,
  minLength,
  maxLength,
}: {
  currentLength: number;
  minLength: number;
  maxLength?: number;
}) {
  const met = currentLength >= minLength;
  const remaining = Math.max(0, minLength - currentLength);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className={cn(met ? "font-medium text-brand-teal" : "text-muted-foreground")}>
        {met
          ? `Minimum requirement met (${minLength}+ characters)`
          : `${remaining} more character${remaining === 1 ? "" : "s"} needed to reach ${minLength}`}
      </span>
      <span className="font-mono tabular-nums text-muted-foreground">
        {currentLength}
        {maxLength ? ` / ${maxLength}` : ` / ${minLength} min`}
      </span>
    </div>
  );
}
