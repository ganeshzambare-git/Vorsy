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
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Lock,
  Star,
  UserCheck,
  Wallet,
  Zap,
} from "lucide-react";

import { CategoryCard, TestimonialCard } from "@/components/cards/marketplace-cards";
import { DiscoverySearch } from "@/components/discovery/discovery-search";
import {
  HomeVideoCard,
  PerspectiveCard,
} from "@/components/landing/cinematic-home-3d";
import { SponsorBanner } from "@/components/media/sponsor-banner";
import { EmptyState } from "@/components/shared/empty-state";
import { Accordion, type AccordionItem } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  cmsApi,
  DEFAULT_HOMEPAGE_CMS,
  type HomepageCmsConfig,
  type PublicServiceReview,
} from "@/lib/api/cms";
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

const FIRST_SCREEN_CATEGORIES = [
  "Electrical Projects",
  "Photography & Videography",
  "Media Production",
  "AI Development",
  "AI Automation",
  "IT Freelancing",
  "Web & Application Development",
  "Enterprise Software Solutions",
] as const;

export function HeroSection() {
  const [cms, setCms] = React.useState<HomepageCmsConfig>(DEFAULT_HOMEPAGE_CMS);

  React.useEffect(() => {
    let active = true;
    cmsApi
      .getPublicHomepageConfig()
      .then((res) => {
        if (active) setCms(res);
      })
      .catch(() => {
        // Keep safe default CMS snapshot when backend is offline in static/unit contexts.
      });
    return () => {
      active = false;
    };
  }, []);

  const referralDisclosure = String(
    cms.extra_sections?.referral_reward_disclosure ?? "Referral Reward: Amount Disclosed Soon",
  );
  const projectCardTitle = String(
    cms.extra_sections?.project_card_title ?? "BRING YOUR PROJECTS TO VORKSY",
  );

  return (
    <section
      id="hero"
      aria-labelledby="hero-heading"
      className="relative overflow-hidden bg-black text-white"
    >
      <div className="mx-auto max-w-7xl px-4 pt-8 pb-6 sm:px-6 lg:px-8 lg:pt-10">
        {/* Hero Grid: Bold Headline + Collage Visuals */}
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="z-10 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-2 border-black bg-vorksy-lime px-3 py-1 text-xs font-extrabold uppercase text-black">
                VORKSY · Where Ideas Meet Talent
              </Badge>
              <Badge className="border-2 border-black bg-vorksy-yellow px-3 py-1 text-xs font-extrabold uppercase text-black">
                10% Site or Project Referral Commission
              </Badge>
            </div>
            <h1
              id="hero-heading"
              className="mt-4 font-heading text-4xl font-black uppercase tracking-tight sm:text-5xl lg:text-6xl lg:leading-[1.04]"
            >
              {cms.hero_headline}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
              {cms.hero_subheadline}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href={APP_ROUTES.clientNewProject}>
                  <span>{cms.hero_primary_cta_label}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="accent" size="lg">
                <Link href={APP_ROUTES.becomeFreelancer}>{cms.hero_secondary_cta_label}</Link>
              </Button>
              <Button asChild variant="yellow" size="lg">
                <Link href={APP_ROUTES.referralProgram}>Join the Referral Program</Link>
              </Button>
            </div>
          </div>

          <div className="relative lg:col-span-5">
            <div className="grid grid-cols-2 items-center gap-3">
              <HomeVideoCard
                videoSrc="/videos/home/home-01.mp4"
                posterSrc="/videos/home/home-01-poster.jpg"
                ariaLabel="Editorial studio shoot introducing VORKSY creative media services"
                badgeLabel="MEDIA · LIVE"
                priority
                align="right"
                className="w-full"
              />
              <PerspectiveCard>
                <div className="relative mt-4 overflow-hidden rounded-2xl border-2 border-vorksy-orange bg-neutral-900 shadow-brutal">
                  <Image
                    src="/images/it/it-hero.jpg"
                    alt="AI development, software engineering, and enterprise IT solutions on VORKSY"
                    width={420}
                    height={320}
                    className="h-56 w-full object-cover sm:h-64"
                  />
                  <span className="absolute bottom-2 left-2 rounded border border-black bg-vorksy-lime px-2 py-0.5 text-[10px] font-black uppercase text-black">
                    AI &amp; IT Solutions
                  </span>
                </div>
              </PerspectiveCard>
            </div>
          </div>
        </div>

        {/* Mandatory First-Screen Business Announcement Panel */}
        <div className="mt-8 rounded-2xl border-2 border-white/20 bg-neutral-950 p-4 sm:p-5">
          <p className="font-heading text-xs font-black uppercase tracking-widest text-vorksy-lime">
            MORE THAN A MARKETPLACE. A NEW WAY TO EARN.
          </p>
          <div className="mt-3 grid gap-4 md:grid-cols-3">
            {/* CARD 1: PROJECT REGISTRATION */}
            <div className="flex flex-col justify-between rounded-xl border-2 border-black bg-white p-4 text-black shadow-brutal">
              <div>
                <span className="inline-block rounded bg-vorksy-orange px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                  Project Registration
                </span>
                <h2 className="mt-2 font-heading text-base font-black uppercase">
                  {projectCardTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                  Register Electrical, Photography &amp; Media, AI Development, AI Automation, or IT
                  software projects with verified specialists.
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {FIRST_SCREEN_CATEGORIES.map((cat) => (
                    <span
                      key={cat}
                      className="rounded border border-black/20 bg-vorksy-cream px-1.5 py-0.5 text-[10px] font-semibold text-black"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              </div>
              <Button asChild size="sm" className="mt-3 w-full">
                <Link href={APP_ROUTES.servicesHub}>Register Your Project</Link>
              </Button>
            </div>

            {/* CARD 2: 10% SITE OR PROJECT REFERRAL COMMISSION */}
            <div className="flex flex-col justify-between rounded-xl border-2 border-black bg-vorksy-yellow p-4 text-black shadow-brutal">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-block rounded bg-black px-2 py-0.5 text-[10px] font-extrabold uppercase text-vorksy-yellow">
                    Site &amp; Project Referral Commission
                  </span>
                  <span className="font-heading text-3xl font-black leading-none text-vorksy-orange sm:text-4xl">
                    10%
                  </span>
                </div>
                <h2 className="mt-2 font-heading text-base font-black uppercase">
                  {cms.fee_announcement_title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-black/85">
                  {cms.fee_announcement_description}
                </p>
              </div>
              <Button asChild variant="secondary" size="sm" className="mt-3 w-full">
                <Link href={APP_ROUTES.referralProgram}>Refer a Working Site</Link>
              </Button>
            </div>

            {/* CARD 3: REFERRAL EARNING PROGRAM */}
            <div className="flex flex-col justify-between rounded-xl border-2 border-black bg-vorksy-lime p-4 text-black shadow-brutal">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-block rounded bg-black px-2 py-0.5 text-[10px] font-extrabold uppercase text-vorksy-lime">
                    Referral Program
                  </span>
                  <span className="rounded border border-black bg-vorksy-orange px-2 py-0.5 text-[10px] font-black uppercase text-white">
                    {cms.referral_badge_text}
                  </span>
                </div>
                <h2 className="mt-2 font-heading text-base font-black uppercase">
                  {cms.referral_title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-black/85">
                  {cms.referral_description}
                </p>
                <p className="mt-2 font-mono text-xs font-bold text-black">
                  {referralDisclosure}
                </p>
              </div>
              <Button asChild variant="secondary" size="sm" className="mt-3 w-full">
                <Link href={APP_ROUTES.referralProgram}>Join the Referral Program</Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Upcoming Offers Strip */}
        <div
          id="offers-upcoming"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-black bg-vorksy-orange px-4 py-3 text-white shadow-brutal"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded bg-vorksy-lime px-2 py-0.5 text-[11px] font-black uppercase text-black">
              {cms.offers_badge_text}
            </span>
            <p className="font-heading text-sm font-black uppercase tracking-wide sm:text-base">
              {cms.offers_banner_title}
            </p>
            <span className="text-xs text-white/95">{cms.offers_banner_description}</span>
          </div>
          <Button asChild variant="yellow" size="sm">
            <Link href={APP_ROUTES.register}>Stay Updated</Link>
          </Button>
        </div>
      </div>
      <TornEdgeDivider fillColor="#F7F4ED" />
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
      className="bg-vorksy-cream py-14 sm:py-16"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="space-y-4 lg:col-span-4">
          <Image
            src="/images/media/advertising-production.jpg"
            alt="Commercial media production and client project review"
            width={520}
            height={360}
            className="h-56 w-full rounded-2xl border-2 border-black object-cover shadow-brutal"
          />
          <p className="text-sm leading-relaxed text-neutral-700">
            From commercial electrical installations in Pune to brand ad shoots and enterprise IT
            platforms across India, VORKSY enforces admin moderation and financial accountability.
          </p>
        </div>

        <div className="lg:col-span-4">
          <div className="flex flex-col gap-5 rounded-2xl border-2 border-black bg-vorksy-yellow p-7 text-center shadow-brutal">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-black">
              Platform Architecture Highlights
            </span>
            <div>
              <p className="font-heading text-3xl font-black text-black tabular-nums sm:text-4xl">
                3 Verticals
              </p>
              <p className="text-xs font-semibold text-black/80">
                Electrical · Media Production · AI &amp; IT Solutions
              </p>
            </div>
            <div className="border-t-2 border-black/15 pt-4">
              <p className="font-heading text-3xl font-black text-black tabular-nums sm:text-4xl">
                10% COMMISSION
              </p>
              <p className="text-xs font-semibold text-black/80">
                For Referring Working &amp; Electrical Sites
              </p>
            </div>
            <div className="border-t-2 border-black/15 pt-4">
              <p className="font-heading text-3xl font-black text-vorksy-orange tabular-nums sm:text-4xl">
                BR-004
              </p>
              <p className="text-xs font-semibold text-black/80">Gated Client Contact Reveal</p>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <h2
            id="credibility-heading"
            className="font-heading text-2xl font-black uppercase tracking-tight text-black sm:text-3xl"
          >
            Built for trust, driven by verified skill
          </h2>
          <Image
            src="/images/it/website-development.jpg"
            alt="Modern web engineering and AI/IT workstation"
            width={520}
            height={360}
            className="h-56 w-full rounded-2xl border-2 border-black object-cover shadow-brutal"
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
      className="border-y-2 border-black bg-white px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="categories-heading"
              className="font-heading text-2xl font-black uppercase text-black sm:text-3xl"
            >
              Core Service Categories
            </h2>
            <p className="mt-1 text-sm text-neutral-700">
              {isLiveApi
                ? "Live marketplace service verticals synchronized with VORKSY."
                : "Three dedicated service verticals engineered for moderated delivery."}
            </p>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link href={APP_ROUTES.servicesHub}>Compare All 3 Services →</Link>
          </Button>
        </div>

        <div className="relative mt-6">
          <Image
            src="/images/media/video-production.jpg"
            alt="Electrical, media production, and AI & IT specialists on VORKSY"
            width={1200}
            height={420}
            className="h-52 w-full rounded-2xl border-2 border-black object-cover shadow-brutal sm:h-72"
          />
          <div className="relative z-10 -mt-10 grid gap-4 px-2 sm:px-6 md:grid-cols-3">
            {threeVerticals.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.slug] ?? Briefcase;
              const targetHref =
                cat.href ?? `${APP_ROUTES.projects}?q=${encodeURIComponent(cat.name)}`;
              return (
                <PerspectiveCard key={cat.slug}>
                  <CategoryCard
                    href={targetHref}
                    icon={<Icon className="h-5 w-5" aria-hidden="true" />}
                    title={cat.name}
                    description={cat.description}
                    badgeLabel={cat.serviceMode}
                  />
                </PerspectiveCard>
              );
            })}
          </div>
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
      className="mx-auto max-w-7xl space-y-6 px-4 py-14 sm:px-6 lg:px-8"
    >
      <div>
        <h2
          id="three-services-heading"
          className="font-heading text-2xl font-black uppercase text-black sm:text-3xl"
        >
          Three Dedicated Marketplace Verticals
        </h2>
        <p className="mt-1 text-sm text-neutral-700">
          Explore service scopes, deliverables, and intake hubs tailored for each vertical.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {THREE_SERVICE_VERTICALS.map((vertical) => {
          const Icon = CATEGORY_ICONS[vertical.key] ?? Briefcase;
          return (
            <Card
              key={vertical.key}
              className="flex flex-col justify-between rounded-2xl border-2 border-black bg-white shadow-brutal"
            >
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black bg-vorksy-yellow text-black">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge className="border-2 border-black bg-vorksy-lime text-xs font-extrabold uppercase text-black">
                    {vertical.deliveryModeLabel}
                  </Badge>
                </div>
                <CardTitle className="pt-2 font-heading font-black uppercase text-black">
                  {vertical.title}
                </CardTitle>
                <CardDescription className="text-neutral-700">{vertical.summary}</CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <ul className="space-y-1.5 text-xs font-medium text-neutral-800">
                  {vertical.deliverables.slice(0, 5).map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-vorksy-orange"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                {vertical.requiresSponsorBadge ? (
                  <SponsorBanner serviceKey="electrical" className="p-3.5" />
                ) : null}
              </CardContent>

              <CardFooter>
                <Button asChild variant="default" size="sm" className="w-full">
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

const HOMEPAGE_COMMISSION_CARDS = [
  {
    label: "Electrical Projects",
    category: "Electrical Services",
    desc: "Applies to eligible approved residential, commercial, and industrial electrical projects.",
    bg: "bg-white",
    icon: Zap,
  },
  {
    label: "Media Production Projects",
    category: "Photography & Media Production",
    desc: "Applies to eligible photography, videography, video editing, and advertising projects.",
    bg: "bg-vorksy-yellow",
    icon: Camera,
  },
  {
    label: "IT & AI Projects",
    category: "IT, Software & AI Solutions",
    desc: "Applies to eligible websites, apps, CRM, ERP, enterprise software, AI, and automation projects.",
    bg: "bg-vorksy-lime",
    icon: Cpu,
  },
] as const;

export function CommissionStructureSection() {
  return (
    <section
      id="commission-structure"
      aria-labelledby="commission-structure-heading"
      className="border-y-2 border-black bg-white px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <Badge className="border-2 border-black bg-vorksy-yellow font-extrabold uppercase text-black">
              Transparent Commission Policy
            </Badge>
            <h2
              id="commission-structure-heading"
              className="mt-2 font-heading text-2xl font-black uppercase text-black sm:text-3xl"
            >
              A CLEAR 10% PLATFORM COMMISSION. ACROSS ALL THREE SERVICE CATEGORIES.
            </h2>
            <p className="mt-1.5 text-sm text-neutral-700">
              VORKSY applies a 10% platform commission to eligible projects across Electrical
              Services, Media Production, and IT &amp; AI Solutions (for ₹10,000 eligible value,
              10% = ₹1,000), plus a 10% site or project referral commission for bringing working
              sites and projects to VORKSY.
            </p>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link href={APP_ROUTES.commissionStructure}>View Full Breakdown →</Link>
          </Button>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {HOMEPAGE_COMMISSION_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.label}
                className={`flex flex-col justify-between rounded-2xl border-2 border-black p-6 shadow-brutal ${card.bg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black bg-black text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-heading text-4xl font-black text-vorksy-orange">10%</span>
                  </div>
                  <p className="mt-3 font-mono text-[11px] font-bold uppercase text-black/75">
                    {card.label}
                  </p>
                  <h3 className="mt-1 font-heading text-lg font-black uppercase text-black">
                    {card.category}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-black/85">{card.desc}</p>
                </div>
                <p className="mt-4 border-t border-black/15 pt-3 font-mono text-xs font-bold text-black">
                  Example: ₹10,000 → ₹1,000 commission
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const ARCHITECTURE_HIGHLIGHTS = [
  { n: "01", title: "Customer Registration", body: "Customers create verified accounts and submit scoped project briefs." },
  { n: "02", title: "Three Service Categories", body: "Electrical Services, Media Production, and IT & AI Solutions." },
  { n: "03", title: "Freelancer Specialization", body: "Workers register under their locked professional specialization." },
  { n: "04", title: "Project Review & Approval", body: "Submissions follow authorized administrative moderation." },
  { n: "05", title: "Project Assignment", body: "Eligible projects connect with matching freelancers via applications." },
  { n: "06", title: "Project Execution", body: "Structured milestone delivery, scope tracking, and communication." },
  { n: "07", title: "Payment & Commission", body: "Backend-calculated 10% commission and double-entry ledger records." },
  { n: "08", title: "Reviews & Feedback", body: "Genuine reviews governed by platform moderation and privacy rules." },
  { n: "09", title: "Security & Governance", body: "RS256 JWT, RBAC, PostgreSQL RLS, and quarantine file scanning." },
] as const;

const ARCHITECTURE_FLOW_STAGES = [
  "Customer / Project Owner",
  "VORKSY Project Registration",
  "Service Category Selection",
  "Admin Review & Approval",
  "Freelancer Matching / Assignment",
  "Project Execution",
  "Payment & Commission Processing",
  "Completion & Reviews",
] as const;

export function PlatformArchitectureSection() {
  return (
    <section
      id="platform-architecture"
      aria-labelledby="platform-architecture-heading"
      className="mx-auto max-w-7xl space-y-8 px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="max-w-3xl">
        <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black">
          Platform Architecture Highlights
        </Badge>
        <h2
          id="platform-architecture-heading"
          className="mt-2 font-heading text-2xl font-black uppercase text-black sm:text-3xl"
        >
          BUILT ON A STRUCTURED PROJECT AND FREELANCER ECOSYSTEM.
        </h2>
        <p className="mt-1.5 text-sm text-neutral-700">
          VORKSY connects customers, skilled professionals, and project opportunities through a
          structured digital marketplace designed to support project registration, review,
          assignment, execution, and completion.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ARCHITECTURE_HIGHLIGHTS.map((item) => (
          <div
            key={item.n}
            className="rounded-2xl border-2 border-black bg-white p-4 shadow-brutal"
          >
            <span className="font-mono text-xs font-black text-vorksy-orange">{item.n}</span>
            <h3 className="mt-1 font-heading text-sm font-black uppercase text-black">
              {item.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-neutral-700">{item.body}</p>
          </div>
        ))}
      </div>

      {/* 8-Stage Process Flow Diagram */}
      <div className="rounded-2xl border-2 border-black bg-black p-6 text-white shadow-brutal">
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-vorksy-lime">
          End-to-End Marketplace Flow
        </p>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {ARCHITECTURE_FLOW_STAGES.map((stage, idx) => (
            <div
              key={stage}
              className="flex items-center gap-2.5 rounded-xl border border-white/20 bg-neutral-900 px-3 py-2.5 text-xs font-bold"
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-vorksy-yellow font-mono text-[11px] font-black text-black">
                {idx + 1}
              </span>
              <span>{stage}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  return (
    <section
      id="workflow"
      aria-labelledby="workflow-heading"
      className="bg-black text-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <Badge className="border-2 border-black bg-vorksy-lime text-xs font-extrabold uppercase text-black">
            Step-by-Step Workflow
          </Badge>
          <h2
            id="workflow-heading"
            className="mt-3 font-heading text-2xl font-black uppercase text-white sm:text-3xl"
          >
            How VORKSY Works
          </h2>
          <p className="mt-1 text-sm text-white/80">
            Distinct, transparent milestone journeys for hiring teams and independent specialists.
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-4 rounded-2xl border-2 border-black bg-vorksy-yellow p-6 text-black shadow-brutal sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-black uppercase">Client Journey</h3>
              <Badge className="border-2 border-black bg-black text-xs font-bold uppercase text-vorksy-yellow">
                Hire Talent
              </Badge>
            </div>
            <div className="space-y-3">
              {CLIENT_JOURNEY_STEPS.map((item) => (
                <article
                  key={item.step}
                  className="flex items-start gap-3.5 rounded-xl border-2 border-black bg-white p-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-vorksy-orange font-mono text-xs font-black text-white">
                    {item.step}
                  </span>
                  <div>
                    <h4 className="font-heading text-sm font-extrabold uppercase text-black">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-700">{item.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border-2 border-black bg-vorksy-lime p-6 text-black shadow-brutal sm:p-7">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-black uppercase">Freelancer Journey</h3>
              <Badge className="border-2 border-black bg-black text-xs font-bold uppercase text-vorksy-lime">
                Find Work
              </Badge>
            </div>
            <div className="space-y-3">
              {FREELANCER_JOURNEY_STEPS.map((item) => (
                <article
                  key={item.step}
                  className="flex items-start gap-3.5 rounded-xl border-2 border-black bg-white p-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-black font-mono text-xs font-black text-vorksy-lime">
                    {item.step}
                  </span>
                  <div>
                    <h4 className="font-heading text-sm font-extrabold uppercase text-black">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-700">{item.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
      <TornEdgeDivider fillColor="#F7F4ED" />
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
      className="border-y-2 border-black bg-white px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 id="discovery-heading" className="font-heading text-2xl font-black uppercase text-black">
            Built for On-Site Electrical, Creative Production &amp; Remote AI / IT Delivery
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-700">
            Search by keyword, city, or 6-digit Indian PIN code (`^[1-9][0-9]{5}$`) to find local
            electrical/shoot crews or remote video editors, AI engineers, and enterprise IT teams.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border-2 border-black bg-vorksy-yellow p-5 shadow-brutal">
            <p className="font-heading text-sm font-black uppercase text-black">
              On-Site Electrical &amp; Shoots
            </p>
            <p className="mt-1 text-xs text-black/80">
              Electrical panels, earthing, commercial ads, and event photography with city &amp; PIN scoping.
            </p>
          </div>
          <div className="rounded-2xl border-2 border-black bg-vorksy-lime p-5 shadow-brutal">
            <p className="font-heading text-sm font-black uppercase text-black">
              Remote Media, AI &amp; Enterprise IT
            </p>
            <p className="mt-1 text-xs text-black/80">
              Remote editing, motion graphics, AI agents, websites, CRM/ERP systems &amp; cloud deployment.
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
        <PerspectiveCard>
          <article
            id="client-benefits"
            aria-labelledby="client-benefits-heading"
            className="h-full rounded-2xl border-2 border-black bg-white p-6 shadow-brutal"
          >
            <div className="mb-3 inline-flex rounded-xl border-2 border-black bg-vorksy-orange p-2.5 text-white">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 id="client-benefits-heading" className="font-heading text-xl font-black uppercase text-black">
              For Clients
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-neutral-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-vorksy-orange" aria-hidden="true" />
                <span>Every project moderated for scope clarity before publication.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-vorksy-orange" aria-hidden="true" />
                <span>Escrow milestone funding released only on deliverable sign-off.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-vorksy-orange" aria-hidden="true" />
                <span>Immutable audit trail across proposals, contracts, and payments.</span>
              </li>
            </ul>
          </article>
        </PerspectiveCard>

        <PerspectiveCard>
          <article
            id="freelancer-benefits"
            aria-labelledby="freelancer-benefits-heading"
            className="h-full rounded-2xl border-2 border-black bg-white p-6 shadow-brutal"
          >
            <div className="mb-3 inline-flex rounded-xl border-2 border-black bg-vorksy-lime p-2.5 text-black">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="freelancer-benefits-heading"
              className="font-heading text-xl font-black uppercase text-black"
            >
              For Freelancers
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-neutral-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-black" aria-hidden="true" />
                <span>Verified funded milestones before work begins.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-black" aria-hidden="true" />
                <span>Transparent payouts, milestone tracking, and tax ledger records.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-black" aria-hidden="true" />
                <span>Controlled privacy keeping phone/address safe from scraping.</span>
              </li>
            </ul>
          </article>
        </PerspectiveCard>
      </div>
    </section>
  );
}

const BASE_COMMUNITY_REVIEWS: readonly {
  id: string;
  reviewer_name: string;
  role_label: string;
  service_vertical: "electrical" | "media_production" | "it_solutions";
  rating: number;
  quote: string;
  avatarSrc: string;
}[] = [
  {
    id: "base-1",
    reviewer_name: "Priya Nair",
    role_label: "Client · Bengaluru",
    service_vertical: "electrical",
    rating: 5,
    quote:
      "Milestone tracking and clear project scopes made it effortless to coordinate commercial electrical contractors for our Bengaluru setup.",
    avatarSrc: "/images/avatar_priya.jpg",
  },
  {
    id: "base-2",
    reviewer_name: "Rohan Deshmukh",
    role_label: "Video & IT Specialist · Pune",
    service_vertical: "media_production",
    rating: 5,
    quote:
      "Scoped milestones and verified workflows let me focus on delivering quality film edits and full-stack releases instead of chasing follow-ups.",
    avatarSrc: "/images/avatar_rohan.jpg",
  },
  {
    id: "base-3",
    reviewer_name: "Ananya Verma",
    role_label: "Operations Lead · Mumbai",
    service_vertical: "it_solutions",
    rating: 5,
    quote:
      "Comparing applicants side-by-side with staffing capacity tracking helped us hire UI/UX and IT specialists cleanly.",
    avatarSrc: "/images/avatar_ananya.jpg",
  },
];

const VERTICAL_LABELS: Record<"electrical" | "media_production" | "it_solutions", string> = {
  electrical: "Electrical Services",
  media_production: "Media Production",
  it_solutions: "AI & IT Solutions",
};

export function TestimonialsSection() {
  const [reviews, setReviews] = React.useState(
    BASE_COMMUNITY_REVIEWS.map((r) => ({ ...r })),
  );
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  const [reviewerName, setReviewerName] = React.useState("");
  const [roleLabel, setRoleLabel] = React.useState("");
  const [serviceVertical, setServiceVertical] = React.useState<
    "electrical" | "media_production" | "it_solutions"
  >("electrical");
  const [rating, setRating] = React.useState(5);
  const [quote, setQuote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitMessage, setSubmitMessage] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    cmsApi
      .listPublicReviews()
      .then((apiReviews: PublicServiceReview[]) => {
        if (!active || !Array.isArray(apiReviews) || apiReviews.length === 0) return;
        const mapped = apiReviews.map((r, idx) => ({
          id: r.id,
          reviewer_name: r.reviewer_name,
          role_label: r.role_label,
          service_vertical: r.service_vertical,
          rating: r.rating,
          quote: r.quote,
          avatarSrc:
            BASE_COMMUNITY_REVIEWS[idx % BASE_COMMUNITY_REVIEWS.length]?.avatarSrc ??
            "/images/avatar_priya.jpg",
        }));
        setReviews([...mapped, ...BASE_COMMUNITY_REVIEWS]);
      })
      .catch(() => {
        // Keep base community reviews if backend is offline.
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    if (paused || reviews.length <= 1) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % reviews.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused, reviews.length]);

  const visibleReviews = React.useMemo(() => {
    const count = Math.min(3, reviews.length);
    const out: { item: (typeof reviews)[number]; offset: number }[] = [];
    for (let offset = 0; offset < count; offset += 1) {
      const idx = (activeIndex + offset) % reviews.length;
      const item = reviews[idx];
      if (item) out.push({ item, offset });
    }
    return out;
  }, [reviews, activeIndex]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitMessage(null);
    if (reviewerName.trim().length < 2 || quote.trim().length < 10) {
      setSubmitError("Please enter your name and at least 10 characters for your review.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await cmsApi.submitPublicReview({
        reviewer_name: reviewerName.trim(),
        role_label: roleLabel.trim() || "Verified Client",
        service_vertical: serviceVertical,
        rating,
        quote: quote.trim(),
      });
      setReviews((prev) => [
        {
          id: created.id,
          reviewer_name: created.reviewer_name,
          role_label: created.role_label,
          service_vertical: created.service_vertical,
          rating: created.rating,
          quote: created.quote,
          avatarSrc: "/images/avatar_priya.jpg",
        },
        ...prev,
      ]);
      setActiveIndex(0);
      setReviewerName("");
      setRoleLabel("");
      setQuote("");
      setRating(5);
      setSubmitMessage("Thank you! Your review is now live in the community carousel.");
    } catch {
      setSubmitError("Could not submit review right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="testimonials"
      aria-labelledby="testimonials-heading"
      className="border-t-2 border-black bg-white py-14 sm:py-16"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="testimonials-heading"
              className="font-heading text-2xl font-black uppercase tracking-tight text-black sm:text-3xl"
            >
              What Our Community Says
            </h2>
            <p className="mt-1 text-xs font-medium text-neutral-600">
              Real client &amp; specialist feedback across Electrical Services, Media Production, and AI &amp; IT Solutions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous review"
              onClick={() =>
                setActiveIndex((prev) => (prev - 1 + reviews.length) % reviews.length)
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-black bg-vorksy-cream text-black hover:bg-vorksy-yellow"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next review"
              onClick={() => setActiveIndex((prev) => (prev + 1) % reviews.length)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-black bg-vorksy-cream text-black hover:bg-vorksy-yellow"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {visibleReviews.map(({ item, offset }) => (
            <TestimonialCard
              key={`${item.id}-${offset}`}
              quote={item.quote}
              name={item.reviewer_name}
              roleLabel={`${item.role_label} · ${VERTICAL_LABELS[item.service_vertical]} · ${"★".repeat(item.rating)}`}
              avatarSrc={item.avatarSrc}
              highlighted={offset === 1}
            />
          ))}
        </div>

        {/* Public Service Review Submission Box */}
        <form
          onSubmit={(e) => void handleSubmitReview(e)}
          className="mt-10 rounded-2xl border-2 border-black bg-vorksy-cream p-6 shadow-brutal"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-black uppercase text-black">
                Share Your Experience with VORKSY
              </h3>
              <p className="text-xs text-neutral-700">
                Post a review of our Electrical, Media Production, or AI &amp; IT services.
              </p>
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} stars`}
                  onClick={() => setRating(star)}
                  className="rounded p-1 hover:scale-110"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= rating
                        ? "fill-vorksy-orange text-vorksy-orange"
                        : "text-neutral-400"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Your Name (e.g., Aarav Sharma)"
              aria-label="Reviewer Name"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              className="h-10 rounded-lg border-2 border-black bg-white px-3 text-sm text-black placeholder:text-neutral-500"
            />
            <input
              type="text"
              placeholder="Role & City (e.g., Client · Pune)"
              aria-label="Role and City"
              value={roleLabel}
              onChange={(e) => setRoleLabel(e.target.value)}
              className="h-10 rounded-lg border-2 border-black bg-white px-3 text-sm text-black placeholder:text-neutral-500"
            />
            <select
              aria-label="Service Category"
              value={serviceVertical}
              onChange={(e) =>
                setServiceVertical(
                  e.target.value as "electrical" | "media_production" | "it_solutions",
                )
              }
              className="h-10 rounded-lg border-2 border-black bg-white px-3 text-sm font-medium text-black"
            >
              <option value="electrical">Electrical Services</option>
              <option value="media_production">Media Production</option>
              <option value="it_solutions">AI &amp; IT Solutions</option>
            </select>
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              required
              minLength={10}
              placeholder="Write your review (minimum 10 characters)..."
              aria-label="Review Message"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              className="h-10 flex-1 rounded-lg border-2 border-black bg-white px-3 text-sm text-black placeholder:text-neutral-500"
            />
            <Button type="submit" disabled={submitting} size="default">
              {submitting ? "Posting..." : "Post Review"}
            </Button>
          </div>

          {submitMessage ? (
            <p role="status" className="mt-2 text-xs font-bold text-emerald-700">
              {submitMessage}
            </p>
          ) : null}
          {submitError ? (
            <p role="alert" className="mt-2 text-xs font-bold text-red-700">
              {submitError}
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}

export function TrustAndSafetySection() {
  return (
    <section
      id="trust-safety"
      aria-labelledby="trust-safety-heading"
      className="bg-black text-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 text-vorksy-lime">
          <Lock className="h-5 w-5" aria-hidden="true" />
          <span className="font-mono text-xs font-bold uppercase tracking-wider">
            Security Architecture
          </span>
        </div>
        <h2 id="trust-safety-heading" className="mt-2 font-heading text-2xl font-black uppercase">
          Trust, Safety &amp; Privacy by Design
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border-2 border-vorksy-lime/60 bg-neutral-950 p-5">
            <h3 className="font-heading text-sm font-bold uppercase text-vorksy-lime">
              Hardened Authentication
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/80">
              Argon2id (64 MB) password hashing, HIBP k-anonymity screening, RS256 access tokens,
              and atomic refresh-token replay protection.
            </p>
          </div>
          <div className="rounded-2xl border-2 border-vorksy-yellow/60 bg-neutral-950 p-5">
            <h3 className="font-heading text-sm font-bold uppercase text-vorksy-yellow">
              Database Row-Level Security
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/80">
              Least-privilege PostgreSQL runtime role (`NOBYPASSRLS`) and immutable append-only
              financial and audit ledgers.
            </p>
          </div>
          <div className="rounded-2xl border-2 border-vorksy-orange/70 bg-neutral-950 p-5">
            <h3 className="font-heading text-sm font-bold uppercase text-vorksy-orange">
              5-Role Admin MFA Governance
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/80">
              Enforced PyOTP MFA and 5-minute step-up re-verification for administrative RBAC
              operations.
            </p>
          </div>
        </div>
      </div>
      <TornEdgeDivider fillColor="#F7F4ED" />
    </section>
  );
}

export function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="bg-vorksy-cream px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 id="faq-heading" className="font-heading text-2xl font-black uppercase text-black sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-sm text-neutral-700">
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
      className="bg-vorksy-cream px-4 pb-16 pt-4 sm:px-6 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl items-center overflow-hidden rounded-2xl border-2 border-black bg-vorksy-orange text-white shadow-brutal lg:grid-cols-12">
        <div className="h-64 lg:col-span-5 lg:h-full">
          <Image
            src="/images/team/ganesh-zambare-hd.jpg"
            alt="Ganesh Zambare — Founder & CEO, VORKSY"
            width={800}
            height={800}
            quality={95}
            className="h-full w-full object-cover object-top"
          />
        </div>
        <div className="flex flex-col gap-5 p-8 lg:col-span-7 lg:p-12">
          <h2 id="cta-heading" className="font-heading text-2xl font-black uppercase sm:text-3xl">
            Ready to start on VORKSY?
          </h2>
          <p className="max-w-xl text-sm text-white/95 sm:text-base">
            Register as a Client or Freelancer with 6-digit OTP verification in under two minutes,
            or explore Electrical, Media Production, and AI &amp; IT projects across India.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="secondary" size="lg">
              <Link href={APP_ROUTES.register}>
                <span>Create Free Account</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="yellow" size="lg">
              <Link href={APP_ROUTES.projects}>Browse Open Projects</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
