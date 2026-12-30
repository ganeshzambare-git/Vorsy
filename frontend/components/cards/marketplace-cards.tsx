import Image from "next/image";
import Link from "next/link";
import type * as React from "react";
import { Lock, Mail, MapPin, Phone, Quote, ShieldCheck, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * Standardized skill / metadata pill tag across cards.
 */
export function SkillTag({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-outline-variant bg-brand-surface px-2.5 py-0.5 text-xs font-medium text-brand-secondary",
        className,
      )}
    >
      {label}
    </span>
  );
}

/**
 * Clickable service category showcase card matching Stitch `card-interactive`.
 */
export function CategoryCard({
  href,
  icon,
  title,
  description,
  badgeLabel,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  badgeLabel?: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col justify-between gap-3 rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-5 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 transition-all hover:-translate-y-0.5 hover:bg-vorksy-yellow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vorksy-orange"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-spatial-cyan/25 bg-vorksy-orange text-white">
          {icon}
        </span>
        {badgeLabel ? (
          <Badge className="border border-spatial-cyan/25 bg-vorksy-lime text-[11px] font-extrabold uppercase text-spatial-text">
            {badgeLabel}
          </Badge>
        ) : null}
      </div>
      <div>
        <h3 className="font-heading text-base font-extrabold uppercase text-spatial-text">
          {title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-spatial-secondary">{description}</p>
      </div>
    </Link>
  );
}

/**
 * Staffing capacity indicator showing filled vs. required workers.
 */
export function StaffingCapacityCard({
  filled,
  required,
  available,
  unitLabel = "Filled",
  className,
}: {
  filled: number;
  required: number;
  available: number;
  unitLabel?: string;
  className?: string;
}) {
  const pct = required > 0 ? Math.min(100, Math.round((filled / required) * 100)) : 0;

  return (
    <div
      className={cn(
        "rounded-xl border border-outline-variant bg-brand-surface p-4",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-primary">
          <Users className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
          Staffing Capacity
        </span>
        <span className="font-mono text-xs font-semibold text-brand-teal tabular-nums">
          {filled} / {required} {unitLabel}
        </span>
      </div>
      <div
        className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-outline-variant"
        role="progressbar"
        aria-valuenow={filled}
        aria-valuemin={0}
        aria-valuemax={required}
        aria-label="Project staffing capacity"
      >
        <div
          className="h-full rounded-full bg-brand-teal transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
        {available > 0
          ? `${available} slot${available === 1 ? "" : "s"} remaining`
          : "All worker positions filled"}
      </p>
    </div>
  );
}

/**
 * BR-004 contact visibility card: locked pre-application vs. #F0FDFA / #0F766E unlocked state.
 */
export function ContactUnlockCard({
  unlocked,
  contactName,
  companyName,
  phone,
  email,
  address,
  notice,
  action,
}: {
  unlocked: boolean;
  contactName?: string | null;
  companyName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notice?: string;
  action?: React.ReactNode;
}) {
  if (!unlocked) {
    return (
      <div className="rounded-2xl border border-outline-variant glass-panel-3d p-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-surface text-brand-secondary">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-heading text-sm font-semibold text-brand-primary">
              Client Contact Protected (BR-004)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {notice ??
                "Client phone and business address remain hidden until your authorized application is submitted."}
            </p>
            {action ? <div className="mt-3">{action}</div> : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="br004-unlocked-contact-card"
      className="rounded-2xl border-2 border-brand-teal bg-brand-unlocked p-5 text-brand-primary"
    >
      <div className="flex items-center gap-2 text-brand-teal">
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        <h3 className="font-heading text-sm font-bold text-brand-teal">
          Client Contact Unlocked
        </h3>
      </div>
      {contactName || companyName ? (
        <p className="mt-2 text-sm font-semibold text-brand-primary">
          {[contactName, companyName].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      <div className="mt-2 space-y-1.5 text-xs text-brand-secondary">
        {phone ? (
          <p className="flex items-center gap-2 font-mono font-medium text-brand-teal">
            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{phone}</span>
          </p>
        ) : null}
        {email ? (
          <p className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
            <span>{email}</span>
          </p>
        ) : null}
        {address ? (
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
            <span>{address}</span>
          </p>
        ) : null}
      </div>
      {notice ? <p className="mt-2 text-[11px] text-brand-teal/90">{notice}</p> : null}
    </div>
  );
}

/**
 * Three-column editorial testimonial card (supports dark highlighted variant + explicit sample tag).
 */
export function TestimonialCard({
  quote,
  name,
  roleLabel,
  avatarSrc,
  highlighted = false,
}: {
  quote: string;
  name: string;
  roleLabel: string;
  avatarSrc: string;
  highlighted?: boolean;
}) {
  return (
    <article
      className={cn(
        "flex flex-col justify-between gap-6 rounded-2xl border border-spatial-cyan/25 p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1",
        highlighted ? "bg-vorksy-orange text-white" : "glass-panel-3d text-spatial-text",
      )}
    >
      <div>
        <Quote
          className={cn(
            "h-7 w-7",
            highlighted ? "text-vorksy-yellow" : "text-vorksy-orange",
          )}
          aria-hidden="true"
        />
        <p
          className={cn(
            "mt-3 text-sm leading-relaxed sm:text-base",
            highlighted ? "text-white" : "text-spatial-secondary",
          )}
        >
          {quote}
        </p>
      </div>
      <div
        className={cn(
          "flex items-center gap-3 border-t-2 pt-4",
          highlighted ? "border-white/25" : "border-spatial-cyan/20",
        )}
      >
        <Image
          src={avatarSrc}
          alt={name}
          width={40}
          height={40}
          className="h-10 w-10 rounded-full border border-spatial-cyan/25 object-cover"
        />
        <div>
          <p className="text-sm font-extrabold uppercase">{name}</p>
          <p
            className={cn(
              "text-xs font-medium",
              highlighted ? "text-vorksy-yellow" : "text-spatial-muted",
            )}
          >
            {roleLabel}
          </p>
        </div>
      </div>
    </article>
  );
}
