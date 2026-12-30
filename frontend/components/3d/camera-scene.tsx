"use client";

import dynamic from "next/dynamic";
import * as React from "react";

import { useSpatialCapabilities } from "@/hooks/use-spatial-capabilities";

const SpatialEnvironment = dynamic(
  () =>
    import("@/components/3d/spatial-environment").then((mod) => ({
      default: mod.SpatialEnvironment,
    })),
  { ssr: false },
);

export interface CameraSceneProps {
  className?: string;
  density?: "full" | "reduced";
}

export function CameraScene({ className = "", density }: CameraSceneProps) {
  const { reducedMotion, supportsWebGL, isMobile, isTablet } = useSpatialCapabilities();
  const effectiveDensity = density ?? (isMobile || isTablet ? "reduced" : "full");

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-spatial-navy ${className}`}
    >
      <div className="spatial-grid-bg absolute inset-0 opacity-90" />
      <div className="absolute -left-24 top-12 h-80 w-80 rounded-full bg-spatial-teal/15 blur-3xl" />
      <div className="absolute -right-24 bottom-12 h-96 w-96 rounded-full bg-spatial-cyan/10 blur-3xl" />
      {supportsWebGL && !reducedMotion && (
        <div className="absolute inset-0">
          <SpatialEnvironment density={effectiveDensity} isMobile={isMobile} />
        </div>
      )}
    </div>
  );
}
