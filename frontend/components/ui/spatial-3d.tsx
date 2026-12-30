"use client";

import { motion, useReducedMotion } from "framer-motion";
import * as React from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * GlassPanel3D — Core spatial frosted glass container with teal/cyan rim lighting.
 */
export function GlassPanel3D({
  children,
  className,
  glow = false,
}: {
  children: React.ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <div
      className={cn(
        "glass-panel-3d rounded-2xl transition-all duration-300",
        glow && "border-spatial-cyan/45 shadow-[0_0_32px_-8px_rgba(34,211,238,0.28)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * FloatingCard3D — Pointer-aware 3D tilt card with clamped rotation & reduced-motion fallback.
 */
export function FloatingCard3D({
  children,
  className,
  maxTilt = 6,
}: {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const prefersReduced = useReducedMotion();
  const [tilt, setTilt] = React.useState({ rx: 0, ry: 0 });

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * maxTilt * 2).toFixed(2)),
      ry: Number((px * maxTilt * 2).toFixed(2)),
    });
  };

  return (
    <div
      onPointerMove={handleMove}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={
        prefersReduced
          ? undefined
          : {
              transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
            }
      }
      className={cn(
        "glass-panel-3d rounded-2xl border border-spatial-teal-light/20 hover:border-spatial-cyan/50",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * PerspectiveCard — Elevation & depth wrapper for service, project, and profile cards.
 */
export function PerspectiveCard({
  children,
  className,
  interactive = true,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div
      className={cn(
        "glass-panel-3d rounded-2xl transition-all duration-300",
        interactive &&
          "hover:-translate-y-1 hover:border-spatial-cyan/55 hover:shadow-[0_20px_48px_-12px_rgba(2,8,23,0.9),0_0_24px_-6px_rgba(34,211,238,0.25)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * DepthSection — Standardized spatial section container with subtle depth border & padding.
 */
export function DepthSection({
  id,
  children,
  className,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn("relative z-10 px-4 py-14 sm:px-6 lg:px-8", className)}
    >
      {children}
    </section>
  );
}

/**
 * Interactive3DButton — Spatial button with subtle 3D press depth and teal/cyan highlight.
 */
export function Interactive3DButton({
  children,
  className,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
}) {
  const variantStyles = {
    primary:
      "bg-gradient-to-r from-spatial-teal to-spatial-cyan text-slate-950 font-bold shadow-[0_8px_24px_-6px_rgba(34,211,238,0.55)] hover:brightness-110",
    secondary:
      "glass-panel-3d text-spatial-text border-spatial-cyan/35 hover:border-spatial-cyan/70",
    ghost: "text-spatial-secondary hover:text-spatial-cyan hover:bg-spatial-surface/60",
  }[variant];

  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm transition-all duration-200 active:translate-y-0.5 disabled:opacity-50",
        variantStyles,
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * FloatingActionButton — Fixed spatial action button for quick navigation or project creation.
 */
export function FloatingActionButton({
  children,
  className,
  onClick,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  ariaLabel: string;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      whileHover={prefersReduced ? undefined : { scale: 1.05, y: -2 }}
      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
      className={cn(
        "fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-spatial-teal to-spatial-cyan px-4 py-3 text-sm font-bold text-slate-950 shadow-[0_12px_30px_rgba(20,184,166,0.45)]",
        className,
      )}
    >
      {children}
    </motion.button>
  );
}

/**
 * HolographicModal — Accessible Radix Dialog styled with 3D spatial glassmorphism.
 */
export function HolographicModal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel-3d border-spatial-cyan/40 bg-spatial-surface/95 text-spatial-text">
        <DialogHeader>
          <DialogTitle className="text-spatial-text">{title}</DialogTitle>
          {description && (
            <DialogDescription className="text-spatial-secondary">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/**
 * SpatialDashboardCard — KPI / metric card for Client, Freelancer, and Admin 3D dashboards.
 */
export function SpatialDashboardCard({
  label,
  value,
  hint,
  icon,
  className,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <FloatingCard3D className={cn("p-5", className)} maxTilt={4}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-spatial-muted">
            {label}
          </p>
          <p className="mt-2 font-heading text-2xl font-extrabold text-spatial-text">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-spatial-secondary">{hint}</p>}
        </div>
        {icon && (
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-spatial-cyan/30 bg-spatial-blue/80 text-spatial-cyan">
            {icon}
          </div>
        )}
      </div>
    </FloatingCard3D>
  );
}

/**
 * OrbitNavigation & DepthNavigation — Spatial nav wrappers with active teal/cyan indicator.
 */
export function OrbitNavigation({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <nav
      className={cn(
        "glass-panel-3d sticky top-0 z-40 border-b border-spatial-teal-light/15 bg-spatial-navy/85 backdrop-blur-xl",
        className,
      )}
    >
      {children}
    </nav>
  );
}

export function DepthNavigation({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <aside
      className={cn(
        "glass-panel-3d border-r border-spatial-teal-light/15 bg-spatial-blue/85",
        className,
      )}
    >
      {children}
    </aside>
  );
}
