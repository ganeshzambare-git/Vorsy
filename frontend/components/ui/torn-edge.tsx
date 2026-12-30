import { cn } from "@/lib/utils";

export function TornEdgeDivider({
  fillColor = "#F7F4ED",
  flip = false,
  className,
}: {
  fillColor?: string;
  flip?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("w-full overflow-hidden leading-none", flip ? "rotate-180" : "", className)}
    >
      <svg
        viewBox="0 0 1440 36"
        preserveAspectRatio="none"
        className="block h-6 w-full sm:h-9"
      >
        <path
          d="M0,18 L42,6 L90,22 L138,8 L195,25 L248,9 L302,24 L360,5 L418,21 L475,7 L532,26 L590,11 L648,24 L706,6 L764,22 L822,8 L880,25 L938,10 L996,23 L1054,6 L1112,24 L1170,9 L1228,26 L1286,8 L1344,21 L1398,7 L1440,19 L1440,36 L0,36 Z"
          fill={fillColor}
        />
      </svg>
    </div>
  );
}
