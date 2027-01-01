"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(mq.matches));
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  return reduced;
}

export interface BlendedCinematicBackdropProps {
  videoSrc: string;
  posterSrc: string;
  ariaLabel: string;
  priority?: boolean;
  focalPosition?: string;
  align?: "right" | "center" | "left";
  className?: string;
}

/**
 * Full-bleed blended 3D video backdrop with scroll-driven camera depth (`scale3d`, `translate3d`, `rotateX`),
 * seamless radial & directional vignette masking into `#000000`, IntersectionObserver playback,
 * and automatic poster/reduced-motion fallback. Zero boxed card borders.
 */
export function BlendedCinematicBackdrop({
  videoSrc,
  posterSrc,
  ariaLabel,
  priority = false,
  focalPosition = "50% 25%",
  align = "center",
  className,
}: BlendedCinematicBackdropProps) {
  const hostRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [scrollFactor, setScrollFactor] = React.useState(0);
  const [videoFailed, setVideoFailed] = React.useState(false);

  React.useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || reducedMotion || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const p = videoEl.play?.();
            if (p && typeof p.catch === "function") {
              p.catch(() => {
                // Autoplay blocked; poster remains seamlessly blended.
              });
            }
          } else {
            videoEl.pause?.();
          }
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(videoEl);
    return () => observer.disconnect();
  }, [reducedMotion]);

  React.useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = hostRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      const center = rect.top + rect.height / 2;
      const normalized = Math.max(-1, Math.min(1, (vh / 2 - center) / vh));
      setScrollFactor(normalized);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const translateY = reducedMotion ? 0 : Number((scrollFactor * -20).toFixed(1));
  const scale = reducedMotion ? 1 : Number((1 + Math.max(0, 0.03 - Math.abs(scrollFactor) * 0.03)).toFixed(3));
  const rotateX = reducedMotion ? 0 : Number((scrollFactor * 2.5).toFixed(2));
  const rotateY =
    reducedMotion || align === "center"
      ? 0
      : Number(((align === "right" ? -1 : 1) * (3.5 - scrollFactor * 2.5)).toFixed(2));

  const edgeMask =
    "radial-gradient(ellipse 68% 76% at 50% 50%, rgba(0,0,0,1) 50%, rgba(0,0,0,0.45) 78%, rgba(0,0,0,0) 98%)";

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none flex items-center justify-center overflow-hidden bg-black",
        className,
      )}
      style={{ perspective: "1400px" }}
    >
      <div
        className="relative flex h-full w-full items-center justify-center"
        style={
          reducedMotion
            ? undefined
            : {
                transformStyle: "preserve-3d",
                transform: `translate3d(0, ${translateY}px, 0) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(${scale}, ${scale}, 1)`,
                transition: "transform 160ms ease-out",
              }
        }
      >
        {!videoFailed ? (
          <video
            ref={videoRef}
            src={videoSrc}
            poster={posterSrc}
            aria-label={ariaLabel}
            muted
            loop
            playsInline
            autoPlay={!reducedMotion}
            preload={priority ? "auto" : "metadata"}
            onError={() => setVideoFailed(true)}
            style={{
              objectPosition: focalPosition,
              maskImage: edgeMask,
              WebkitMaskImage: edgeMask,
            }}
            className="h-full max-h-[640px] w-full object-contain opacity-95"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={posterSrc}
            alt={ariaLabel}
            style={{
              objectPosition: focalPosition,
              maskImage: edgeMask,
              WebkitMaskImage: edgeMask,
            }}
            className="h-full max-h-[640px] w-full object-contain opacity-95"
          />
        )}
      </div>
    </div>
  );
}

/**
 * Pointer-aware 3D perspective card for floating overlaid service & sample cards.
 */
export function PerspectiveCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [tilt, setTilt] = React.useState({ rx: 0, ry: 0 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 6).toFixed(2)),
      ry: Number((px * 6).toFixed(2)),
    });
  };

  return (
    <div
      onPointerMove={handleMove}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={
        reducedMotion
          ? undefined
          : {
              transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(12px)`,
              transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
            }
      }
      className={cn("h-full will-change-transform", className)}
    >
      {children}
    </div>
  );
}

/**
 * Scroll-triggered 3D depth reveal for headings, overlays, and cards.
 */
export function CinematicTextReveal({
  children,
  className,
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reducedMotion]);

  return (
    <div
      ref={ref}
      style={
        reducedMotion
          ? undefined
          : {
              opacity: visible ? 1 : 0,
              transform: visible
                ? "perspective(1100px) translate3d(0, 0, 0) rotateX(0deg)"
                : "perspective(1100px) translate3d(0, 28px, -36px) rotateX(4deg)",
              transition: `opacity 520ms ease-out ${delayMs}ms, transform 560ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
            }
      }
      className={className}
    >
      {children}
    </div>
  );
}

/**
 * Dimensional transition strip bridging the blended video acts.
 */
export function CinematicTransition({
  actLabel,
  title,
  accent = "orange",
}: {
  actLabel: string;
  title: string;
  accent?: "orange" | "yellow" | "lime";
}) {
  const badgeBg =
    accent === "lime"
      ? "bg-vorksy-lime text-black"
      : accent === "yellow"
        ? "bg-vorksy-yellow text-black"
        : "bg-vorksy-orange text-white";

  return (
    <CinematicTextReveal className="flex items-center gap-3 py-1">
      <span
        className={cn(
          "shrink-0 rounded-md border-2 border-black px-2.5 py-1 font-mono text-[11px] font-black uppercase shadow-brutal",
          badgeBg,
        )}
      >
        {actLabel}
      </span>
      <div className="h-0.5 flex-1 bg-black/20" />
      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-700">
        {title}
      </span>
    </CinematicTextReveal>
  );
}
