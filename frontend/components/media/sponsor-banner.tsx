import { Zap } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { WATERMARK_SPEC, type ServiceVerticalKey } from "@/lib/routes";
import { cn } from "@/lib/utils";

export interface SponsorBannerProps {
  serviceKey: ServiceVerticalKey;
  sponsorLogoSrc?: string | null;
  className?: string;
}

/**
 * Reusable Electrical Services sponsor banner foundation.
 * Strictly suppressed on non-electrical service verticals (`media-production`, `it-solutions`).
 */
export function SponsorBanner({
  serviceKey,
  sponsorLogoSrc = null,
  className,
}: SponsorBannerProps) {
  if (serviceKey !== "electrical") {
    return null;
  }

  return (
    <aside
      aria-label="Electrical Services Sponsor"
      className={cn(
        "flex flex-col justify-between gap-4 rounded-2xl border border-brand-teal/40 bg-brand-unlocked p-5 text-brand-primary sm:flex-row sm:items-center",
        className,
      )}
    >
      <div className="flex items-start gap-3.5 sm:items-center">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-brand-teal/30 bg-white text-brand-teal">
          {sponsorLogoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={sponsorLogoSrc}
              alt={WATERMARK_SPEC.sponsorDisplayName}
              className="h-9 w-9 object-contain"
            />
          ) : (
            <Zap className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-brand-teal">
            Electrical Services Sponsor Partner
          </p>
          <p className="font-heading text-base font-bold text-brand-primary">
            {WATERMARK_SPEC.sponsorDisplayName}
          </p>
        </div>
      </div>

      {!sponsorLogoSrc ? (
        <Badge variant="warning" className="w-fit font-mono text-[11px]">
          Asset Blocked: {WATERMARK_SPEC.sponsorAssetPath}
        </Badge>
      ) : (
        <Badge variant="unlocked" className="w-fit">
          Verified Electrical Sponsor
        </Badge>
      )}
    </aside>
  );
}
