"use client";

import * as React from "react";

export interface SpatialCapabilities {
  reducedMotion: boolean;
  supportsWebGL: boolean;
  isMobile: boolean;
  isTablet: boolean;
}

function detectWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function useSpatialCapabilities(): SpatialCapabilities {
  const [caps, setCaps] = React.useState<SpatialCapabilities>({
    reducedMotion: false,
    supportsWebGL: false,
    isMobile: false,
    isTablet: false,
  });

  React.useEffect(() => {
    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const compute = () => {
      const width = window.innerWidth;
      setCaps({
        reducedMotion: Boolean(motionQuery?.matches),
        supportsWebGL: detectWebGL(),
        isMobile: width < 768,
        isTablet: width >= 768 && width < 1024,
      });
    };

    compute();
    window.addEventListener("resize", compute, { passive: true });
    motionQuery?.addEventListener?.("change", compute);
    return () => {
      window.removeEventListener("resize", compute);
      motionQuery?.removeEventListener?.("change", compute);
    };
  }, []);

  return caps;
}
