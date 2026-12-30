import Link from "next/link";
import { ArrowRight, Camera, CheckCircle2, Code2, ShieldCheck, Zap } from "lucide-react";

import { WatermarkPreview } from "@/components/media/responsive-image";
import { SponsorBanner } from "@/components/media/sponsor-banner";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { APP_ROUTES, THREE_SERVICE_VERTICALS, type ServiceVerticalKey } from "@/lib/routes";

const VERTICAL_ICONS = {
  electrical: Zap,
  "media-production": Camera,
  "it-solutions": Code2,
} as const;

const VERTICAL_IMAGES: Record<ServiceVerticalKey, { src: string; alt: string }> = {
  electrical: {
    src: "/images/stats_tech_right.jpg",
    alt: "Electrical engineering and field inspection showcase",
  },
  "media-production": {
    src: "/images/services_banner.jpg",
    alt: "Creative video editing, commercial ads, and photography studio",
  },
  "it-solutions": {
    src: "/images/hero_freelancer.jpg",
    alt: "Software engineers and UI/UX designers building enterprise apps",
  },
};

export function ServiceVerticalShowcase({ verticalKey }: { verticalKey: ServiceVerticalKey }) {
  const vertical =
    THREE_SERVICE_VERTICALS.find((v) => v.key === verticalKey) ?? THREE_SERVICE_VERTICALS[0]!;
  const Icon = VERTICAL_ICONS[vertical.key];
  const showcaseMedia = VERTICAL_IMAGES[vertical.key];

  return (
    <div className="space-y-10">
      <Breadcrumb
        items={[
          { label: "Home", href: APP_ROUTES.home },
          { label: "Services", href: APP_ROUTES.servicesHub },
          { label: vertical.title },
        ]}
      />

      {/* Service Hero */}
      <section
        aria-labelledby={`service-hero-${vertical.key}`}
        className="overflow-hidden rounded-2xl bg-brand-primary p-6 text-white shadow-elevated sm:p-10"
      >
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="info"
                className="border-brand-accent/40 bg-brand-secondary text-brand-accent"
              >
                <Icon className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {vertical.deliveryModeLabel}
              </Badge>
              <Badge variant="neutral" className="border-white/20 glass-panel-3d/10 text-white">
                5-Constraint Verified Intake
              </Badge>
            </div>
            <h1
              id={`service-hero-${vertical.key}`}
              className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl"
            >
              {vertical.title}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
              {vertical.heroTagline} {vertical.summary}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button asChild variant="accent" size="lg" className="rounded-full font-semibold">
                <Link href={`${APP_ROUTES.projects}?q=${encodeURIComponent(vertical.shortLabel)}`}>
                  <span>Explore Open Briefs</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="rounded-full border-white/30 bg-transparent text-white hover:bg-brand-secondary hover:text-white"
              >
                <Link href={APP_ROUTES.clientNewProject}>Start Standard Client Brief</Link>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <WatermarkPreview
              previewUrl={showcaseMedia.src}
              alt={showcaseMedia.alt}
              serviceKey={vertical.key}
              isServerWatermarked={false}
            />
          </div>
        </div>
      </section>

      {/* Electrical-only sponsor banner */}
      <SponsorBanner serviceKey={vertical.key} />

      {/* Scope Coverage Matrix */}
      <section aria-labelledby={`scope-${vertical.key}`} className="space-y-4">
        <div>
          <h2
            id={`scope-${vertical.key}`}
            className="font-heading text-2xl font-bold text-brand-primary"
          >
            Approved {vertical.shortLabel} Scope &amp; Deliverables
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Every submitted brief is admin-moderated (`projects:moderate`) and protected by
            milestone escrow and BR-004 contact gating.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {vertical.deliverables.map((item) => (
            <Card key={item} className="rounded-xl">
              <CardContent className="flex items-center gap-3 p-4">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-unlocked text-brand-teal">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-brand-primary">{item}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Block 4/5/6 Form Schedule Callout */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-brand-teal">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider">
              Dedicated Vertical Intake Preview
            </span>
          </div>
          <CardTitle>5-Constraint Vertical Upload Window</CardTitle>
          <CardDescription>
            The custom {vertical.shortLabel} 5-constraint project form (media upload, location /
            remote rules, contact validation, 50+ char scope, and vertical parameters) activates in
            the dedicated vertical form block. Existing clients can create briefs immediately via the
            8-step project wizard.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild variant="teal" className="rounded-full">
            <Link href={APP_ROUTES.clientNewProject}>Open 8-Step Project Wizard</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <Link href={APP_ROUTES.servicesHub}>Compare All 3 Services</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
