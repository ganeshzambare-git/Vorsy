import { cn } from "@/lib/utils";

export function TornEdgeDivider({
  className,
}: {
  fillColor?: string;
  flip?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn("w-full py-1", className)}>
      <div className="h-px w-full bg-gradient-to-r from-transparent via-spatial-cyan/45 to-transparent" />
    </div>
  );
}
