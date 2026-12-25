import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Transparent VORKSY brand logo supporting light (on dark navy) and dark (on light surfaces).
 * Always includes an accessible sr-only text fallback for screen readers and tests.
 */
export function VorksyLogo({
  variant = "light",
  className,
}: {
  variant?: "light" | "dark";
  className?: string;
}) {
  const src =
    variant === "light" ? "/images/vorksy-logo-light.png" : "/images/vorksy-logo-dark.png";

  return (
    <span className={cn("inline-flex items-center", className)}>
      <Image
        src={src}
        alt="VORKSY — Where Ideas Meet Talent"
        width={158}
        height={35}
        priority
        className="h-8 w-auto object-contain sm:h-9"
      />
      <span className="sr-only">VORKSY</span>
    </span>
  );
}
