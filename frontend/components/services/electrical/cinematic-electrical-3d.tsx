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

export interface ElectricalVideoCardProps {
  videoSrc: string;
  posterSrc: string;
  ariaLabel: string;
  badgeLabel?: string;
  caption?: string;
  priority?: boolean;
  className?: string;
}

/**
 * Clean 3D perspective card displaying an uncropped 9:16 electrical video
 * without any black background or blended edge mask.
 */
export function ElectricalVideoCard({
  videoSrc,
  posterSrc,
  ariaLabel,
  badgeLabel,
  caption,
  priority = false,
  className,
}: ElectricalVideoCardProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const reducedMotion = usePrefersReducedMotion();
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
                // Autoplay blocked; poster remains visible on the card.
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

  return (
    <PerspectiveCard className={className}>
      <div className="overflow-hidden rounded-2xl border-2 border-black bg-white shadow-brutal">
        <div className="relative aspect-[9/16] w-full overflow-hidden bg-vorksy-cream">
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
          {badgeLabel ? (
            <span className="absolute left-3 top-3 rounded-md border-2 border-black bg-vorksy-lime px-2.5 py-1 font-mono text-[10px] font-black uppercase text-black shadow-brutal">
              {badgeLabel}
            </span>
          ) : null}
        </div>
        {caption ? (
          <div className="border-t-2 border-black bg-white px-3.5 py-2.5">
            <p className="font-mono text-[11px] font-bold text-black">{caption}</p>
          </div>
        ) : null}
      </div>
    </PerspectiveCard>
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
