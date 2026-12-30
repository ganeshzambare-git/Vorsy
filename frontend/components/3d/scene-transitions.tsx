"use client";

import { motion, useReducedMotion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import * as React from "react";

import { type CameraOrbitTarget, useCameraOrbit } from "@/components/3d/orbit-controller";

export function OrbitContainer({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`perspective-1000 relative w-full ${className}`}>{children}</div>
  );
}

export interface OrbitSectionTransitionProps {
  sectionId: string;
  cameraTarget?: Partial<CameraOrbitTarget>;
  children: React.ReactNode;
  className?: string;
}

export function OrbitSectionTransition({
  sectionId,
  cameraTarget,
  children,
  className = "",
}: OrbitSectionTransitionProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const { setActiveSection } = useCameraOrbit();
  const prefersReduced = useReducedMotion();

  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined" || typeof window.matchMedia !== "function") return;

    gsap.registerPlugin(ScrollTrigger);
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top 55%",
      end: "bottom 45%",
      onEnter: () => setActiveSection(sectionId, cameraTarget),
      onEnterBack: () => setActiveSection(sectionId, cameraTarget),
    });

    return () => {
      trigger.kill();
    };
  }, [sectionId, cameraTarget, setActiveSection]);

  if (prefersReduced || typeof IntersectionObserver === "undefined") {
    return (
      <div ref={ref} id={sectionId} className={className}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      ref={ref}
      id={sectionId}
      initial={{ opacity: 0, y: 24, rotateX: 3 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={`preserve-3d ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function SceneTransition({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced || typeof IntersectionObserver === "undefined") {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
