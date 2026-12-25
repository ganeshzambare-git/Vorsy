"use client";

import * as React from "react";
import { ImageOff, ShieldAlert, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { ServiceVerticalKey } from "@/lib/routes";
import { cn } from "@/lib/utils";

const ASPECT_CLASSES = {
  "16/9": "aspect-video",
  "4/3": "aspect-[4/3]",
  "3/2": "aspect-[3/2]",
  "1/1": "aspect-square",
} as const;

export interface ResponsiveImageProps {
  src?: string | null;
  alt: string;
  aspectRatio?: keyof typeof ASPECT_CLASSES;
  fit?: "cover" | "contain";
  className?: string;
  fallbackLabel?: string;
}

function ResponsiveImageInner({
  src,
  alt,
  aspectRatio = "16/9",
  fit = "cover",
  className,
  fallbackLabel = "Image unavailable",
}: ResponsiveImageProps) {
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-xl border border-outline-variant bg-brand-surface",
        ASPECT_CLASSES[aspectRatio],
        className,
      )}
    >
      {!src || failed ? (
        <div
          role="img"
          aria-label={alt}
          className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-muted-foreground"
        >
          <ImageOff className="h-6 w-6 text-brand-secondary/50" aria-hidden="true" />
          <span className="text-xs font-medium">{fallbackLabel}</span>
        </div>
      ) : (
        <>
          {!loaded ? <Skeleton className="pointer-events-none absolute inset-0 z-0 h-full w-full rounded-none" /> : null}
          {/* Standard <img> supports dynamic user/presigned URLs cleanly across SSR & hydration */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn(
              "relative z-10 h-full w-full",
              fit === "cover" ? "object-cover" : "object-contain",
            )}
          />
        </>
      )}
    </div>
  );
}

/**
 * Reusable responsive media container with loading skeleton, object-fit control,
 * and broken-image / missing-URL fallback.
 */
export function ResponsiveImage(props: ResponsiveImageProps) {
  return <ResponsiveImageInner key={props.src ?? "empty"} {...props} />;
}

export interface ImagePreviewProps {
  src?: string | null;
  alt: string;
  caption?: string;
  aspectRatio?: keyof typeof ASPECT_CLASSES;
  className?: string;
}

export function ImagePreview({
  src,
  alt,
  caption,
  aspectRatio = "4/3",
  className,
}: ImagePreviewProps) {
  return (
    <figure className={cn("space-y-2", className)}>
      <ResponsiveImage src={src} alt={alt} aspectRatio={aspectRatio} />
      {caption ? (
        <figcaption className="truncate font-mono text-xs text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

export interface WatermarkPreviewProps {
  processedUrl?: string | null;
  previewUrl?: string | null;
  alt: string;
  serviceKey?: ServiceVerticalKey;
  isServerWatermarked?: boolean;
  className?: string;
}

/**
 * Watermark presentation container for moderation & showcase previews.
 * Never claims server-side watermarking has completed unless `isServerWatermarked`
 * and a `processedUrl` are explicitly supplied by backend state.
 */
export function WatermarkPreview({
  processedUrl,
  previewUrl,
  alt,
  serviceKey,
  isServerWatermarked = false,
  className,
}: WatermarkPreviewProps) {
  const verifiedProcessed = Boolean(isServerWatermarked && processedUrl);
  const displaySrc = verifiedProcessed ? processedUrl : previewUrl;

  return (
    <div
      className={cn(
        "space-y-2.5 rounded-2xl border border-outline-variant bg-white p-3 shadow-subtle",
        className,
      )}
    >
      <ResponsiveImage
        src={displaySrc}
        alt={alt}
        aspectRatio="4/3"
        fallbackLabel={
          verifiedProcessed ? "Watermarked preview unavailable" : "No preview image selected"
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        {verifiedProcessed ? (
          <Badge variant="success" className="gap-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Server-Watermarked Preview</span>
          </Badge>
        ) : (
          <Badge variant="warning" className="gap-1">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Client Preview Only · Watermark Pending</span>
          </Badge>
        )}
        {serviceKey === "electrical" ? (
          <span className="font-mono text-[11px] text-muted-foreground">
            Electrical Spec: VORKSY (BR) + Vinay Sponsor (BL)
          </span>
        ) : serviceKey === "media-production" ? (
          <span className="font-mono text-[11px] text-muted-foreground">
            Media Spec: VORKSY Full Wordmark (BR) · No Sponsor
          </span>
        ) : serviceKey === "it-solutions" ? (
          <span className="font-mono text-[11px] text-muted-foreground">
            IT Spec: VORKSY Full Wordmark (BR) · No Sponsor
          </span>
        ) : null}
      </div>
    </div>
  );
}
