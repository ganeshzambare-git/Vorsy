import { Building2, Factory, Home, ArrowRight } from "lucide-react";

import { ResponsiveImage } from "@/components/media/responsive-image";
import {
  CinematicTextReveal,
  CinematicTransition,
  CinematicVideoStage,
  PerspectiveCard,
} from "@/components/services/electrical/cinematic-electrical-3d";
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
import type { ElectricalScale } from "@/lib/validation/services";

interface ElectricalCategoryGroup {
  scale: ElectricalScale;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  examples: readonly string[];
  icon: typeof Home;
}

const ELECTRICAL_SERVICE_GROUPS: readonly ElectricalCategoryGroup[] = [
  {
    scale: "Residential",
    title: "Residential Electrical Services",
    description:
      "Safe wiring layouts, switchboards, backup power, and preventive residential upgrades.",
    imageSrc: "/images/electrical/residential-electrical.jpg",
    imageAlt: "Residential electrical planning and technician walkthrough",
    icon: Home,
    examples: [
      "Residential wiring",
      "New home electrical installation",
      "Switchboard installation",
      "Lighting installation",
      "Fan and appliance connections",
      "Electrical repairs",
      "Home automation",
      "Earthing and safety improvements",
      "Inverter and UPS installation",
      "Electrical maintenance",
    ],
  },
  {
    scale: "Commercial",
    title: "Commercial Electrical Services",
    description:
      "Office floors, retail showrooms, distribution boards, and structured commercial power.",
    imageSrc: "/images/electrical/commercial-electrical.jpg",
    imageAlt: "Commercial office distribution panel and lighting setup",
    icon: Building2,
    examples: [
      "Office electrical installations",
      "Retail and showroom wiring",
      "Commercial lighting",
      "Distribution boards",
      "Electrical panel installation",
      "Power distribution",
      "Commercial maintenance",
      "CCTV and electrical infrastructure",
      "Energy-efficient electrical upgrades",
    ],
  },
  {
    scale: "Industrial",
    title: "Industrial Electrical Services",
    description:
      "Heavy machinery feeders, industrial control panels, earthing grids, and factory upkeep.",
    imageSrc: "/images/electrical/industrial-electrical.jpg",
    imageAlt: "Industrial engineering review and heavy power equipment planning",
    icon: Factory,
    examples: [
      "Industrial wiring",
      "Machine electrical connections",
      "Control panels",
      "Industrial power distribution",
      "Motor and equipment connections",
      "Earthing systems",
      "Industrial lighting",
      "Preventive electrical maintenance",
      "Electrical system upgrades",
    ],
  },
];

const SAMPLE_PROJECT_GALLERY = [
  {
    scale: "Residential" as const,
    title: "3BHK Full Concealed Rewiring & MCB Upgrade",
    description:
      "Sample residential scope covering 48 electrical points, dual-source inverter changeover, and kitchen load balancing.",
    location: "Whitefield, Bengaluru (Sample PIN Area)",
    status: "Sample Scope Reference",
    imageSrc: "/images/electrical/sample-3bhk-rewiring.jpg",
  },
  {
    scale: "Commercial" as const,
    title: "12,000 sq. ft. Retail Showroom Distribution Board",
    description:
      "Sample commercial layout featuring zone lighting automation, 110+ circuit points, and surge protection.",
    location: "Bandra West, Mumbai (Sample PIN Area)",
    status: "Sample Scope Reference",
    imageSrc: "/images/electrical/sample-retail-db.jpg",
  },
  {
    scale: "Industrial" as const,
    title: "CNC Workshop 3-Phase Control Panel & Earthing",
    description:
      "Sample industrial brief specifying motor starter feeders, chemical earthing pits, and preventive diagnostics.",
    location: "Pimpri-Chinchwad, Pune (Sample PIN Area)",
    status: "Sample Scope Reference",
    imageSrc: "/images/electrical/sample-cnc-panel.jpg",
  },
] as const;

export function ElectricalShowcase({
  onSelectScale,
}: {
  onSelectScale: (scale: ElectricalScale) => void;
}) {
  return (
    <>
      <CinematicTransition
        actLabel="ACT 02 · SITE TEAMS"
        title="Residential · Commercial · Industrial"
        accent="yellow"
      />

      {/* Three Service Categories + Video 02 Parallax Stage */}
      <section id="electrical-services" aria-labelledby="electrical-cats-heading" className="space-y-6">
        <CinematicTextReveal>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Service Presentation Categories
          </p>
          <h2
            id="electrical-cats-heading"
            className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            Residential, Commercial &amp; Industrial Electrical Scopes
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Choose a scale matching your facility to preselect the electrical submission brief below.
          </p>
        </CinematicTextReveal>

        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="lg:sticky lg:top-24 lg:col-span-4">
            <CinematicVideoStage
              videoSrc="/videos/electrical/electrical-02.mp4"
              posterSrc="/videos/electrical/electrical-02-poster.jpg"
              ariaLabel="Electrical team wiring multi-tier conduit distribution board with 400V meter"
              badgeLabel="ACT 02 · 3-PHASE"
              metricBadge="400 V"
              caption="Certified teams wiring conduit risers & 3-phase distribution panels"
              tiltDirection="left"
            />
          </div>

          <div className="grid gap-6 md:grid-cols-3 lg:col-span-8 lg:grid-cols-1 xl:grid-cols-3">
            {ELECTRICAL_SERVICE_GROUPS.map((group) => {
              const Icon = group.icon;
              return (
                <PerspectiveCard key={group.scale}>
                  <Card className="flex h-full flex-col justify-between overflow-hidden">
                    <div>
                      <div className="p-4 pb-0">
                        <ResponsiveImage
                          src={group.imageSrc}
                          alt={group.imageAlt}
                          aspectRatio="16/9"
                        />
                      </div>
                      <CardHeader>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-unlocked text-brand-teal">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <Badge variant="info">{group.scale}</Badge>
                        </div>
                        <CardTitle className="pt-2">{group.title}</CardTitle>
                        <CardDescription>{group.description}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ul className="space-y-1.5 text-xs text-brand-secondary">
                          {group.examples.map((example) => (
                            <li key={example} className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden="true" />
                              <span>{example}</span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </div>
                    <CardFooter>
                      <Button
                        type="button"
                        variant="teal"
                        className="w-full rounded-full"
                        onClick={() => onSelectScale(group.scale)}
                      >
                        <span>Request This Service</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </CardFooter>
                  </Card>
                </PerspectiveCard>
              );
            })}
          </div>
        </div>
      </section>

      <CinematicTransition
        actLabel="ACT 03 · EXECUTION"
        title="Digital Blueprints to Site Sign-off"
        accent="lime"
      />

      {/* Project Showcase Gallery + Video 03 Conversion Stage */}
      <section id="electrical-gallery" aria-labelledby="electrical-gallery-heading" className="space-y-6">
        <CinematicTextReveal>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Illustration &amp; Scope Reference
          </p>
          <h2
            id="electrical-gallery-heading"
            className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            Electrical Project Reference Examples
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Representative sample briefs showing how residential, commercial, and industrial scopes
            are structured for admin review.
          </p>
        </CinematicTextReveal>

        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="grid gap-6 md:grid-cols-3 lg:col-span-8 lg:grid-cols-1 xl:grid-cols-3">
            {SAMPLE_PROJECT_GALLERY.map((item) => (
              <PerspectiveCard key={item.title}>
                <Card className="h-full overflow-hidden">
                  <div className="p-4 pb-0">
                    <ResponsiveImage
                      src={item.imageSrc}
                      alt={item.title}
                      aspectRatio="4/3"
                    />
                  </div>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="neutral">{item.scale}</Badge>
                      <Badge variant="warning">{item.status}</Badge>
                    </div>
                    <CardTitle className="pt-1 text-base">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs text-muted-foreground">
                    <p>{item.description}</p>
                    <p className="font-mono text-[11px] text-brand-primary">{item.location}</p>
                  </CardContent>
                </Card>
              </PerspectiveCard>
            ))}
          </div>

          <div className="lg:sticky lg:top-24 lg:col-span-4">
            <CinematicVideoStage
              videoSrc="/videos/electrical/electrical-03.mp4"
              posterSrc="/videos/electrical/electrical-03-poster.jpg"
              ariaLabel="Engineers inspecting copper busbars and digital blueprint tablet before sign-off"
              badgeLabel="ACT 03 · CONTROL"
              metricBadge="INSPECTED"
              caption="Copper busbar verification & digital blueprint review before handover"
              tiltDirection="right"
            />
          </div>
        </div>
      </section>

      {/* Process Summary */}
      <section aria-labelledby="electrical-process-heading" className="space-y-4">
        <CinematicTextReveal>
          <h2
            id="electrical-process-heading"
            className="font-heading text-2xl font-bold text-brand-primary"
          >
            How Electrical Project Review Works
          </h2>
        </CinematicTextReveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: "01", title: "Define Electrical Scope", text: "Select site scale, electrical point count, PIN address, and upload drawings." },
            { step: "02", title: "Quarantine Malware Scan", text: "Images & PDF SLDs enter private quarantine for inspection." },
            { step: "03", title: "Admin Moderation", text: "Reviewers inspect brief completeness before marketplace publishing." },
            { step: "04", title: "Protected Hiring & Escrow", text: "Compare applicants, release milestone escrow, and reveal contact under BR-004." },
          ].map((item) => (
            <PerspectiveCard key={item.step}>
              <Card className="h-full p-5">
                <p className="font-mono text-xs font-bold text-brand-teal">STEP {item.step}</p>
                <h3 className="mt-1 font-heading text-base font-bold text-brand-primary">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.text}</p>
              </Card>
            </PerspectiveCard>
          ))}
        </div>
      </section>
    </>
  );
}
