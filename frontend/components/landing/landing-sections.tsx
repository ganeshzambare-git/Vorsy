"use client";

import Image from "next/image";
import Link from "next/link";
import * as React from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Camera,
  CheckCircle2,
  Code2,
  Lock,
  ReceiptIndianRupee,
  Shield,
  ShieldCheck,
  UserCheck,
  Wallet,
  Zap,
} from "lucide-react";

import { CategoryCard, TestimonialCard } from "@/components/cards/marketplace-cards";
import { DiscoverySearch } from "@/components/discovery/discovery-search";
import { SponsorBanner } from "@/components/media/sponsor-banner";
import { EmptyState } from "@/components/shared/empty-state";
import { Accordion, type AccordionItem } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { APP_ROUTES, THREE_SERVICE_VERTICALS } from "@/lib/routes";

export interface PublicCategoryTile {
  slug: string;
  name: string;
  description: string;
  serviceMode: string;
  href?: string;
}

const DEFAULT_THREE_SERVICE_TILES: PublicCategoryTile[] = THREE_SERVICE_VERTICALS.map((v) => ({
  slug: v.key,
  name: v.title,
  description: v.summary,
  serviceMode: v.deliveryModeLabel,
  href: v.href,
}));

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  electrical: Zap,
  "media-production": Camera,
  "it-solutions": Code2,
};

const CLIENT_JOURNEY_STEPS = [
  {
    step: "01",
    title: "Select Service & Scope",
    body: "Choose Electrical Services, Media Production, or IT Solutions and provide verified project media, location/remote mode, and deliverables.",
  },
  {
    step: "02",
    title: "Moderation & Shortlisting",
    body: "VORKSY Project Reviewers validate project clarity, assets, and contact privacy before publication.",
  },
  {
    step: "03",
    title: "Approve Milestones & Pay",
    body: "Fund milestones via UPI, Cards, or NetBanking and release payouts only on deliverable sign-off.",
  },
];

const FREELANCER_JOURNEY_STEPS = [
  {
    step: "01",
    title: "Discover Vertical Projects",
    body: "Filter moderated Electrical, Media, and IT projects by city, 6-digit PIN code, budget in INR, and experience tier.",
  },
  {
    step: "02",
    title: "Apply & Unlock Contact (BR-004)",
    body: "Submit your proposal and access authorized client contact details safely inside the workflow.",
  },
  {
    step: "03",
    title: "Deliver & Request Payouts",
    body: "Upload scanned milestone deliverables, track ledger balances, and request KYC-verified payouts.",
  },
];

const FAQ_ITEMS: AccordionItem[] = [
  {
    id: "three-verticals",
    question: "Which service verticals are supported on VORKSY?",
    answer:
      "VORKSY focuses on three specialized verticals: Electrical Services, Video Editing, Ads & Photography, and IT Freelancing & Enterprise Solutions.",
  },
  {
    id: "contact-privacy",
    question: "How does VORKSY protect client and freelancer contact details?",
    answer:
      "Client phone numbers and addresses remain hidden on public listings and unlock strictly through authorized application submission with immutable contact_access_logs tracking.",
  },
  {
    id: "milestone-payments",
    question: "How do milestone-protected payments work?",
    answer:
      "Contracts split work into discrete milestones. Clients fund milestones into platform escrow via approved gateways, and payouts release only after deliverable approval and zero active disputes.",
  },
  {
    id: "admin-governance",
    question: "Who moderates projects and disputes?",
    answer:
      "Dedicated administrative roles — Super Admin, Project Reviewer, User Manager, Finance Manager, and Support Manager — operate under strict server-side RBAC, PyOTP MFA, and 5-minute step-up verification.",
  },
];

export function HeroSection() {
  return (
    <section
      id="hero"
      aria-labelledby="hero-heading"
      className="relative overflow-hidden bg-brand-primary px-4 py-14 text-white sm:px-6 lg:px-8 lg:py-20"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="z-10 lg:col-span-6">
          <Badge
            variant="info"
            className="border-brand-accent/40 bg-brand-secondary px-3 py-1 text-brand-accent"
          >
            India-First Marketplace · Electrical · Media · IT Solutions
          </Badge>
          <h1
            id="hero-heading"
            className="mt-5 font-heading text-3xl font-extrabold tracking-tight sm:text-5xl sm:leading-[1.12]"
          >
            Trusted specialists for Electrical, Media Production, and IT Solutions.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">
            Publish moderated briefs across our three dedicated service verticals, compare verified
            talent, protect every milestone in escrow, and keep personal contact gated until approved.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild variant="accent" size="lg" className="rounded-full px-6 font-semibold">
              <Link href={APP_ROUTES.projects}>
                <span>Explore Projects</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="rounded-full border-brand-accent/60 bg-brand-secondary px-6 text-white hover:bg-brand-teal hover:text-white"
            >
              <Link href={APP_ROUTES.register}>Hire Talent or Join</Link>
            </Button>
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-6 text-xs text-white/80">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              <span>Milestone Escrow Protected</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ReceiptIndianRupee className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              <span>GST &amp; UPI Ready (INR)</span>
            </span>
          </div>
        </div>

        <div className="relative flex items-center justify-center lg:col-span-6">
          <div className="relative w-full max-w-md">
            <div
              className="absolute -inset-3 rotate-3 rounded-2xl bg-brand-teal/80"
              aria-hidden="true"
            />
            <div
              className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-brand-accent/90"
              aria-hidden="true"
            />
            <Image
              src="/images/hero_freelancer.jpg"
              alt="Indian engineers, creators, and technical specialists on VORKSY"
              width={640}
              height={480}
              priority
              className="relative z-10 h-80 w-full rounded-2xl border-2 border-brand-accent object-cover shadow-xl sm:h-96"
            />
            <div className="absolute -bottom-5 -left-3 z-20 flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-brand-primary bg-brand-accent p-2 text-center text-brand-primary shadow-lg sm:h-28 sm:w-28">
              <Zap className="h-5 w-5" aria-hidden="true" />
              <span className="mt-1 font-heading text-[10px] font-extrabold uppercase leading-tight sm:text-xs">
                Get Started
              </span>
            </div>
            <div className="absolute -right-5 top-6 z-20 hidden items-center gap-2.5 rounded-xl border border-outline-variant bg-white px-4 py-3 text-brand-primary shadow-lg sm:flex">
              <ShieldCheck className="h-5 w-5 shrink-0 text-brand-teal" aria-hidden="true" />
              <div>
                <p className="text-xs font-bold text-brand-primary">3 Verified Verticals</p>
                <p className="text-[11px] text-muted-foreground">Pan-India &amp; Remote</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SearchSection() {
  return (
    <section
      id="search"
      aria-label="Keyword and location discovery"
      className="relative z-20 mx-auto -mt-8 max-w-7xl px-4 sm:px-6 lg:px-8"
    >
      <DiscoverySearch targetPath={APP_ROUTES.projects} />
    </section>
  );
}

export function CredibilityStatsSection() {
  return (
    <section
      id="credibility"
      aria-labelledby="credibility-heading"
      className="bg-white py-14 sm:py-16"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-4 lg:col-span-4">
          <Image
            src="/images/stats_collab_left.jpg"
            alt="Client and specialist reviewing project requirements together"
            width={520}
            height={360}
            className="h-56 w-full rounded-2xl border border-outline-variant object-cover"
          />
          <p className="text-sm leading-relaxed text-muted-foreground">
            From commercial electrical installations in Pune to brand ad shoots and enterprise IT
            platforms across India, VORKSY enforces admin moderation and financial accountability.
          </p>
        </div>

        <div className="lg:col-span-4">
          <div className="flex flex-col gap-5 rounded-2xl border-2 border-brand-teal bg-brand-unlocked p-7 text-center">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-brand-teal">
              Sample Platform Targets (Demo)
            </span>
            <div>
              <p className="font-heading text-3xl font-extrabold text-brand-primary tabular-nums sm:text-4xl">
                3 Verticals
              </p>
              <p className="text-xs text-muted-foreground">
                Electrical · Media Production · IT Solutions
              </p>
            </div>
            <div className="border-t border-outline-variant pt-4">
              <p className="font-heading text-3xl font-extrabold text-brand-primary tabular-nums sm:text-4xl">
                100%
              </p>
              <p className="text-xs text-muted-foreground">
                Double-Entry Escrow &amp; Audit Ledger
              </p>
            </div>
            <div className="border-t border-outline-variant pt-4">
              <p className="font-heading text-3xl font-extrabold text-brand-teal tabular-nums sm:text-4xl">
                BR-004
              </p>
              <p className="text-xs text-muted-foreground">Gated Client Contact Reveal</p>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <h2
            id="credibility-heading"
            className="font-heading text-2xl font-bold uppercase tracking-tight text-brand-primary sm:text-3xl"
          >
            Built for trust, driven by verified skill
          </h2>
          <Image
            src="/images/stats_tech_right.jpg"
            alt="Field specialist inspecting work with digital checklist"
            width={520}
            height={360}
            className="h-56 w-full rounded-2xl border border-outline-variant object-cover"
          />
        </div>
      </div>
    </section>
  );
}

export function CategoryTilesSection({
  categories = DEFAULT_THREE_SERVICE_TILES,
  isLiveApi = false,
}: {
  categories?: PublicCategoryTile[];
  isLiveApi?: boolean;
}) {
  const threeVerticals = categories.slice(0, 3);

  return (
    <section
      id="categories"
      aria-labelledby="categories-heading"
      className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="categories-heading"
            className="font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            Core Service Categories
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLiveApi
              ? "Live marketplace service verticals synchronized with VORKSY."
              : "Three dedicated service verticals engineered for moderated delivery."}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href={APP_ROUTES.servicesHub}>Compare All 3 Services →</Link>
        </Button>
      </div>

      <div className="relative mt-6">
        <Image
          src="/images/services_banner.jpg"
          alt="Electrical engineers, media creators, and IT software specialists on VORKSY"
          width={1200}
          height={420}
          className="h-52 w-full rounded-2xl border border-outline-variant object-cover sm:h-72"
        />
        <div className="relative z-10 -mt-10 grid gap-4 px-2 sm:px-6 md:grid-cols-3">
          {threeVerticals.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.slug] ?? Briefcase;
            const targetHref = cat.href ?? `${APP_ROUTES.projects}?q=${encodeURIComponent(cat.name)}`;
            return (
              <CategoryCard
                key={cat.slug}
                href={targetHref}
                icon={<Icon className="h-5 w-5" aria-hidden="true" />}
                title={cat.name}
                description={cat.description}
                badgeLabel={cat.serviceMode}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Detailed 3-service showcase sections matching Block 3 (`Electrical`, `Media Production`, `IT Solutions`).
 */
export function ThreeServiceVerticalsSection() {
  return (
    <section
      id="three-services"
      aria-labelledby="three-services-heading"
      className="mx-auto max-w-7xl space-y-6 px-4 pb-14 sm:px-6 lg:px-8"
    >
      <div>
        <h2
          id="three-services-heading"
          className="font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
        >
          Three Dedicated Marketplace Verticals
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Explore service scopes, deliverables, and intake hubs tailored for each vertical.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {THREE_SERVICE_VERTICALS.map((vertical) => {
          const Icon = CATEGORY_ICONS[vertical.key] ?? Briefcase;
          return (
            <Card key={vertical.key} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-unlocked text-brand-teal">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge variant="neutral">{vertical.deliveryModeLabel}</Badge>
                </div>
                <CardTitle className="pt-2">{vertical.title}</CardTitle>
                <CardDescription>{vertical.summary}</CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <ul className="space-y-1.5 text-xs text-brand-secondary">
                  {vertical.deliverables.slice(0, 5).map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                {vertical.requiresSponsorBadge ? (
                  <SponsorBanner serviceKey="electrical" className="p-3.5" />
                ) : null}
              </CardContent>

              <CardFooter>
                <Button asChild variant="teal" size="sm" className="w-full rounded-full">
                  <Link href={vertical.href}>
                    <span>Explore {vertical.shortLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  return (
    <section
      id="workflow"
      aria-labelledby="workflow-heading"
      className="border-y border-outline-variant bg-white px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2
            id="workflow-heading"
            className="font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            How VORKSY Works
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Distinct, transparent milestone journeys for hiring teams and independent specialists.
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-4 rounded-2xl border border-outline-variant bg-brand-surface p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-bold text-brand-primary">Client Journey</h3>
              <Badge variant="neutral">Hire Talent</Badge>
            </div>
            <div className="space-y-3">
              {CLIENT_JOURNEY_STEPS.map((item) => (
                <article
                  key={item.step}
                  className="flex items-start gap-3.5 rounded-xl border border-outline-variant bg-white p-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-primary font-mono text-xs font-bold text-white">
                    {item.step}
                  </span>
                  <div>
                    <h4 className="font-heading text-sm font-semibold text-brand-primary">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border border-brand-teal bg-brand-unlocked p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-bold text-brand-primary">
                Freelancer Journey
              </h3>
              <Badge variant="unlocked">Find Work</Badge>
            </div>
            <div className="space-y-3">
              {FREELANCER_JOURNEY_STEPS.map((item) => (
                <article
                  key={item.step}
                  className="flex items-start gap-3.5 rounded-xl border border-outline-variant bg-white p-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-teal font-mono text-xs font-bold text-white">
                    {item.step}
                  </span>
                  <div>
                    <h4 className="font-heading text-sm font-semibold text-brand-primary">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FeaturedProjectsSection() {
  return (
    <section
      id="featured-projects"
      aria-labelledby="featured-projects-heading"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="featured-projects-heading" className="font-heading text-2xl font-bold text-brand-primary">
            Featured Projects
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Live moderated client briefs on the discovery board (never fabricated).
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="rounded-full">
          <Link href={APP_ROUTES.projects}>Open Project Board</Link>
        </Button>
      </div>
      <EmptyState
        title="Browse live moderated projects"
        description="Approved public briefs with remaining worker slots appear directly on the Project Discovery board."
        action={
          <Button asChild variant="teal" className="rounded-full">
            <Link href={APP_ROUTES.projects}>Explore Open Projects</Link>
          </Button>
        }
      />
    </section>
  );
}

export function FeaturedFreelancersSection() {
  return (
    <section
      id="featured-freelancers"
      aria-labelledby="featured-freelancers-heading"
      className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8"
    >
      <div className="mb-5">
        <h2
          id="featured-freelancers-heading"
          className="font-heading text-2xl font-bold text-brand-primary"
        >
          Featured Freelancers
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Verified specialists across Electrical Services, Media Production, and IT Solutions.
        </p>
      </div>
      <EmptyState
        title="Public freelancer showcase activates after KYC verification"
        description="Create a verified profile with skills, service radius, and scanned portfolio items to collaborate on funded projects."
      />
    </section>
  );
}

export function ServiceDiscoverySection() {
  return (
    <section
      id="discovery"
      aria-labelledby="discovery-heading"
      className="border-y border-outline-variant bg-white px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 id="discovery-heading" className="font-heading text-2xl font-bold text-brand-primary">
            Built for On-Site Electrical, Creative Production &amp; Remote IT Delivery
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Search by keyword, city, or 6-digit Indian PIN code (`^[1-9][0-9]{5}$`) to find local
            electrical/shoot crews or remote video editors and enterprise IT teams.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-outline-variant bg-brand-surface/70 p-5">
            <p className="font-heading text-sm font-semibold text-brand-primary">
              On-Site Electrical &amp; Shoots
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Electrical panels, earthing, commercial ads, and event photography with city &amp; PIN scoping.
            </p>
          </div>
          <div className="rounded-2xl border border-brand-teal/40 bg-brand-unlocked p-5">
            <p className="font-heading text-sm font-semibold text-brand-primary">
              Remote Media &amp; Enterprise IT
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Remote editing, motion graphics, websites, CRM/ERP systems, cloud deployment &amp; UI/UX.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ClientAndFreelancerBenefitsSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid gap-6 md:grid-cols-2">
        <article
          id="client-benefits"
          aria-labelledby="client-benefits-heading"
          className="rounded-2xl border border-outline-variant bg-white p-6 shadow-sm"
        >
          <div className="mb-3 inline-flex rounded-full bg-brand-surface p-2.5 text-brand-teal">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 id="client-benefits-heading" className="font-heading text-xl font-bold text-brand-primary">
            For Clients
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <span>Every project moderated for scope clarity before publication.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <span>Escrow milestone funding released only on deliverable sign-off.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <span>Immutable audit trail across proposals, contracts, and payments.</span>
            </li>
          </ul>
        </article>

        <article
          id="freelancer-benefits"
          aria-labelledby="freelancer-benefits-heading"
          className="rounded-2xl border border-outline-variant bg-white p-6 shadow-sm"
        >
          <div className="mb-3 inline-flex rounded-full bg-brand-unlocked p-2.5 text-brand-teal">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2
            id="freelancer-benefits-heading"
            className="font-heading text-xl font-bold text-brand-primary"
          >
            For Freelancers
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <span>Verified funded milestones before work begins.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <span>Transparent platform-managed payouts and tax ledger records.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <span>Controlled privacy keeping phone/address safe from scraping.</span>
            </li>
          </ul>
        </article>
      </div>
    </section>
  );
}

export function TestimonialsSection() {
  return (
    <section
      id="testimonials"
      aria-labelledby="testimonials-heading"
      className="border-t border-outline-variant bg-brand-surface py-14 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="testimonials-heading"
            className="font-heading text-2xl font-bold uppercase tracking-tight text-brand-primary sm:text-3xl"
          >
            What Our Community Says
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Sample demo testimonials illustrating client and freelancer marketplace journeys.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          <TestimonialCard
            quote="Milestone tracking and clear fee breakdowns made it effortless to coordinate commercial electrical contractors for our Bengaluru setup."
            name="Priya Nair"
            roleLabel="Client · Sample Demo"
            avatarSrc="/images/avatar_priya.jpg"
          />
          <TestimonialCard
            quote="Scoped milestones and verified escrow funding let me focus on delivering quality film edits and full-stack releases instead of chasing invoices."
            name="Rohan Deshmukh"
            roleLabel="Specialist · Sample Demo"
            avatarSrc="/images/avatar_rohan.jpg"
            highlighted
          />
          <TestimonialCard
            quote="Comparing applicants side-by-side with staffing capacity tracking helped us hire UI/UX and IT specialists cleanly."
            name="Ananya Verma"
            roleLabel="Operations Lead · Sample Demo"
            avatarSrc="/images/avatar_ananya.jpg"
          />
        </div>
      </div>
    </section>
  );
}

export function TrustAndSafetySection() {
  return (
    <section
      id="trust-safety"
      aria-labelledby="trust-safety-heading"
      className="bg-brand-secondary px-4 py-14 text-white sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex items-center gap-2 text-brand-accent">
          <Lock className="h-5 w-5" aria-hidden="true" />
          <span className="font-mono text-xs uppercase tracking-wider">Security Architecture</span>
        </div>
        <h2 id="trust-safety-heading" className="mt-2 font-heading text-2xl font-bold">
          Trust, Safety &amp; Privacy by Design
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/15 bg-brand-primary/65 p-5">
            <h3 className="font-heading text-sm font-semibold text-brand-accent">
              Hardened Authentication
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/80">
              Argon2id (64 MB) password hashing, HIBP k-anonymity screening, RS256 access tokens,
              and atomic refresh-token replay protection.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-brand-primary/65 p-5">
            <h3 className="font-heading text-sm font-semibold text-brand-accent">
              Database Row-Level Security
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/80">
              Least-privilege PostgreSQL runtime role (`NOBYPASSRLS`) and immutable append-only
              financial and audit ledgers.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-brand-primary/65 p-5">
            <h3 className="font-heading text-sm font-semibold text-brand-accent">
              5-Role Admin MFA Governance
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/80">
              Enforced PyOTP MFA and 5-minute step-up re-verification for administrative RBAC
              operations.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="bg-white px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 id="faq-heading" className="font-heading text-2xl font-bold text-brand-primary sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Clear answers on VORKSY&apos;s three service verticals, BR-004 contact privacy,
            milestone escrow, and role-based governance.
          </p>
        </div>
        <div className="lg:col-span-8">
          <Accordion items={FAQ_ITEMS} defaultOpenIndex={0} />
        </div>
      </div>
    </section>
  );
}

export function CtaSection() {
  return (
    <section
      id="cta"
      aria-labelledby="cta-heading"
      className="bg-white px-4 pb-16 pt-4 sm:px-6 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl items-center overflow-hidden rounded-2xl bg-brand-teal text-white lg:grid-cols-12">
        <div className="h-60 lg:col-span-5 lg:h-full">
          <Image
            src="/images/cta_talent.jpg"
            alt="Smiling Indian specialist collaborating on VORKSY"
            width={600}
            height={420}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="flex flex-col gap-5 p-8 lg:col-span-7 lg:p-12">
          <h2 id="cta-heading" className="font-heading text-2xl font-extrabold sm:text-3xl">
            Ready to start on VORKSY?
          </h2>
          <p className="max-w-xl text-sm text-white/90 sm:text-base">
            Register as a Client or Freelancer with 6-digit OTP verification in under two minutes,
            or explore Electrical, Media Production, and IT projects across India.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="default" size="lg" className="rounded-full px-6">
              <Link href={APP_ROUTES.register}>
                <span>Create Free Account</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="accent" size="lg" className="rounded-full px-6 font-semibold">
              <Link href={APP_ROUTES.projects}>Browse Open Projects</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
