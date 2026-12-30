"use client";

import * as React from "react";

import { CameraScene } from "@/components/3d/camera-scene";

export function AnimatedBackground({
  density,
  className = "",
}: {
  density?: "full" | "reduced";
  className?: string;
}) {
  return <CameraScene density={density} className={className} />;
}
