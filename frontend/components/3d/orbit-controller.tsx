"use client";

import * as React from "react";

export interface CameraOrbitTarget {
  azimuth: number;
  elevation: number;
  distance: number;
  offsetX: number;
  offsetY: number;
}

export interface OrbitContextValue {
  activeSection: string;
  scrollProgress: number;
  pointerOffset: { x: number; y: number };
  cameraTarget: CameraOrbitTarget;
  setActiveSection: (sectionId: string, customTarget?: Partial<CameraOrbitTarget>) => void;
  setScrollProgress: (progress: number) => void;
}

const DEFAULT_TARGET: CameraOrbitTarget = {
  azimuth: 0.15,
  elevation: 0.08,
  distance: 9.5,
  offsetX: 0,
  offsetY: 0,
};

const SECTION_CAMERA_PRESETS: Record<string, Partial<CameraOrbitTarget>> = {
  hero: { azimuth: 0.15, elevation: 0.08, distance: 9.2, offsetX: 0, offsetY: 0 },
  about: { azimuth: -0.35, elevation: 0.18, distance: 8.6, offsetX: -0.6, offsetY: 0.25 },
  categories: { azimuth: 0.45, elevation: 0.24, distance: 8.2, offsetX: 0.7, offsetY: 0.15 },
  "how-it-works": { azimuth: -0.55, elevation: -0.05, distance: 8.8, offsetX: -0.4, offsetY: -0.2 },
  talent: { azimuth: 0.25, elevation: 0.3, distance: 8.4, offsetX: 0.45, offsetY: 0.35 },
  projects: { azimuth: -0.25, elevation: 0.12, distance: 8.9, offsetX: -0.5, offsetY: 0.1 },
  benefits: { azimuth: 0.6, elevation: -0.1, distance: 9.1, offsetX: 0.6, offsetY: -0.15 },
  testimonials: { azimuth: -0.4, elevation: 0.22, distance: 8.5, offsetX: -0.35, offsetY: 0.2 },
  faq: { azimuth: 0.2, elevation: 0.1, distance: 9.4, offsetX: 0.2, offsetY: 0 },
  cta: { azimuth: 0, elevation: 0.15, distance: 7.8, offsetX: 0, offsetY: 0.1 },
  auth: { azimuth: 0.32, elevation: 0.16, distance: 8.2, offsetX: 0, offsetY: 0.1 },
  dashboard: { azimuth: -0.18, elevation: 0.14, distance: 10.2, offsetX: 0.25, offsetY: 0.1 },
};

const CameraOrbitContext = React.createContext<OrbitContextValue>({
  activeSection: "hero",
  scrollProgress: 0,
  pointerOffset: { x: 0, y: 0 },
  cameraTarget: DEFAULT_TARGET,
  setActiveSection: () => undefined,
  setScrollProgress: () => undefined,
});

export function OrbitController({
  children,
  initialSection = "hero",
}: {
  children: React.ReactNode;
  initialSection?: string;
}) {
  const [activeSection, setActiveSectionState] = React.useState(initialSection);
  const [scrollProgress, setScrollProgress] = React.useState(0);
  const [pointerOffset, setPointerOffset] = React.useState({ x: 0, y: 0 });
  const [cameraTarget, setCameraTarget] = React.useState<CameraOrbitTarget>({
    ...DEFAULT_TARGET,
    ...(SECTION_CAMERA_PRESETS[initialSection] ?? {}),
  });

  const setActiveSection = React.useCallback(
    (sectionId: string, customTarget?: Partial<CameraOrbitTarget>) => {
      setActiveSectionState(sectionId);
      setCameraTarget({
        ...DEFAULT_TARGET,
        ...(SECTION_CAMERA_PRESETS[sectionId] ?? {}),
        ...(customTarget ?? {}),
      });
    },
    [],
  );

  React.useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      if (window.innerWidth < 768) return;
      const nx = (event.clientX / window.innerWidth) * 2 - 1;
      const ny = -((event.clientY / window.innerHeight) * 2 - 1);
      setPointerOffset({
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      });
    };

    const handleScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / maxScroll)));
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const value = React.useMemo<OrbitContextValue>(
    () => ({
      activeSection,
      scrollProgress,
      pointerOffset,
      cameraTarget,
      setActiveSection,
      setScrollProgress,
    }),
    [activeSection, scrollProgress, pointerOffset, cameraTarget, setActiveSection],
  );

  return <CameraOrbitContext.Provider value={value}>{children}</CameraOrbitContext.Provider>;
}

export function useCameraOrbit(): OrbitContextValue {
  return React.useContext(CameraOrbitContext);
}
