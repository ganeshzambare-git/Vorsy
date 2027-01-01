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

export interface CinematicVideoStageProps {
  videoSrc: string;
  posterSrc: string;
  ariaLabel: string;
  badgeLabel: string;
  metricBadge?: string;
  caption: string;
  tiltDirection?: "left" | "right";
  priority?: boolean;
  className?: string;
}

/**
 * Scroll-driven 3D perspective stage for vertical (9:16) electrical site footage.
 * Preserves original video color grading, pauses off-screen via IntersectionObserver,
 * and falls back cleanly when reduced-motion is active or video playback fails.
 */
export function CinematicVideoStage({
  videoSrc,
  posterSrc,
  ariaLabel,
  badgeLabel,
  metricBadge,
  caption,
  tiltDirection = "right",
  priority = false,
  className,
}: CinematicVideoStageProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [scrollFactor, setScrollFactor] = React.useState(0);
  const [videoFailed, setVideoFailed] = React.useState(false);

  // IntersectionObserver: play video only when visible in viewport.
  React.useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || reducedMotion || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const playPromise = videoEl.play?.();
            if (playPromise && typeof playPromise.catch === "function") {
              playPromise.catch(() => {
                // Autoplay blocked by browser policy; poster + controls remain usable.
              });
            }
          } else {
            videoEl.pause?.();
          }
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(videoEl);
    return () => observer.disconnect();
  }, [reducedMotion]);

  // Scroll-driven 3D camera-like perspective transform.
  React.useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;
    let rafId = 0;

    const updateScroll = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      // Normalized -1 (below viewport) to +1 (above viewport)
      const center = rect.top + rect.height / 2;
      const normalized = Math.max(-1, Math.min(1, (vh / 2 - center) / vh));
      setScrollFactor(normalized);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const dir = tiltDirection === "left" ? -1 : 1;
  const rotateY = reducedMotion ? 0 : Number((dir * (4 - scrollFactor * 6)).toFixed(2));
  const rotateX = reducedMotion ? 0 : Number((scrollFactor * 3.5).toFixed(2));
  const translateY = reducedMotion ? 0 : Number((scrollFactor * -14).toFixed(1));
  const scale = reducedMotion ? 1 : Number((1 + Math.max(0, 0.03 - Math.abs(scrollFactor) * 0.03)).toFixed(3));

  return (
    <div
      ref={containerRef}
      className={cn("relative mx-auto w-full max-w-[340px] sm:max-w-[360px]", className)}
      style={{ perspective: "1200px" }}
    >
      {/* Subtle layered depth frame behind the video */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-2 rounded-3xl border-2 border-vorksy-lime/60 bg-vorksy-orange/20"
        style={
          reducedMotion
            ? undefined
            : {
                transform: `translate3d(${dir * -10}px, ${10 + translateY * 0.4}px, -40px) rotateY(${rotateY * 0.5}deg)`,
                transition: "transform 160ms ease-out",
              }
        }
      />

      <div
        className="relative overflow-hidden rounded-2xl border-2 border-black bg-black shadow-brutal-lg"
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
        <div className="relative aspect-[9/16] w-full bg-neutral-950">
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
              className="h-full w-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={posterSrc}
              alt={ariaLabel}
              className="h-full w-full object-cover"
            />
          )}

          {/* Subtle readability gradient at bottom only — preserves original video color grade */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
          />

          {/* Top Depth Badges */}
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
            <span className="rounded-md border border-black bg-vorksy-lime px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-black">
              {badgeLabel}
            </span>
            {metricBadge ? (
              <span className="rounded-md border border-black bg-vorksy-yellow px-2 py-1 font-mono text-[10px] font-black text-black">
                {metricBadge}
              </span>
            ) : null}
          </div>

          {/* Bottom Caption Overlay */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3">
            <p className="text-xs font-bold leading-snug text-white drop-shadow">{caption}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Pointer-aware 3D perspective wrapper for electrical service & sample project cards.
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
              transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
            }
      }
      className={cn("h-full", className)}
    >
      {children}
    </div>
  );
}

/**
 * Scroll-triggered 3D depth reveal for headings and sections.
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
      { threshold: 0.12 },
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
                ? "perspective(1000px) translate3d(0, 0, 0) rotateX(0deg)"
                : "perspective(1000px) translate3d(0, 24px, -30px) rotateX(4deg)",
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
 * Dimensional transition strip connecting the three cinematic video acts.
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
    <CinematicTextReveal className="flex items-center gap-3 py-2">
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
