import { Building2, Factory, Home, ArrowRight } from "lucide-react";

import { ResponsiveImage } from "@/components/media/responsive-image";
import {
  CinematicTextReveal,
  CinematicTransition,
  ElectricalVideoCard,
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

      {/* Act 02: Electrical Service Categories + Video 02 Card */}
      <section
        id="electrical-services"
        aria-labelledby="electrical-cats-heading"
        className="space-y-8"
      >
        <div className="grid items-center gap-6 rounded-3xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8 lg:grid-cols-12">
          <CinematicTextReveal className="space-y-4 lg:col-span-8">
            <Badge className="border-2 border-black bg-vorksy-yellow font-extrabold uppercase text-black shadow-brutal">
              Service Presentation Categories · 400 V 3-Phase Ready
            </Badge>
            <h2
              id="electrical-cats-heading"
              className="font-heading text-3xl font-black uppercase leading-[1.02] tracking-tight text-black sm:text-4xl lg:text-[2.75rem]"
            >
              Residential, Commercial &amp;{" "}
              <span className="text-vorksy-orange">Industrial Electrical</span> Scopes
            </h2>
            <p className="max-w-2xl text-base leading-relaxed text-neutral-700">
              Choose a facility scale below to preselect the electrical submission brief, point
              counts, and single-line diagram requirements.
            </p>
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  230 V Single-Phase
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Full Concealed Rewiring</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  400 V Distribution
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Retail &amp; Office Panels</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Industrial Control
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">CNC &amp; Earthing Grids</p>
              </div>
            </div>
          </CinematicTextReveal>

          <div className="flex justify-center lg:col-span-4 lg:justify-end">
            <ElectricalVideoCard
              videoSrc="/videos/electrical/electrical-02.mp4"
              posterSrc="/videos/electrical/electrical-02-poster.jpg"
              ariaLabel="Electrical team wiring multi-tier conduit distribution board with 400V meter"
              badgeLabel="400 V 3-PHASE"
              caption="Multi-Tier Conduit & Distribution Board"
              className="w-full max-w-[260px]"
            />
          </div>
        </div>

        <div className="space-y-8">

          <div className="grid gap-6 lg:grid-cols-3">
            {ELECTRICAL_SERVICE_GROUPS.map((group) => {
              const Icon = group.icon;
              return (
                <PerspectiveCard key={group.scale}>
                  <Card className="flex h-full flex-col justify-between overflow-hidden border-2 border-black bg-white/95 text-black shadow-brutal backdrop-blur-md">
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
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/15 bg-vorksy-lime text-black">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <Badge className="border border-black bg-vorksy-yellow font-bold uppercase text-black">
                            {group.scale}
                          </Badge>
                        </div>
                        <CardTitle className="pt-2 text-black">{group.title}</CardTitle>
                        <CardDescription className="text-neutral-700">
                          {group.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ul className="space-y-1.5 text-xs text-neutral-800">
                          {group.examples.map((example) => (
                            <li key={example} className="flex items-center gap-2">
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-vorksy-orange"
                                aria-hidden="true"
                              />
                              <span>{example}</span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </div>
                    <CardFooter className="border-t border-black/10">
                      <Button
                        type="button"
                        variant="default"
                        className="w-full"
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

      {/* Act 03: Sample Scope Reference + Video 03 Card */}
      <section
        id="electrical-gallery"
        aria-labelledby="electrical-gallery-heading"
        className="space-y-12"
      >
        <div className="space-y-8">
          <div className="grid items-center gap-6 rounded-3xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8 lg:grid-cols-12">
            <CinematicTextReveal className="space-y-4 lg:col-span-8">
              <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black shadow-brutal">
                Illustration &amp; Scope Reference · Copper Busbar &amp; Blueprint QA
              </Badge>
              <h2
                id="electrical-gallery-heading"
                className="font-heading text-3xl font-black uppercase leading-[1.02] tracking-tight text-black sm:text-4xl lg:text-[2.75rem]"
              >
                Electrical Project{" "}
                <span className="text-vorksy-orange">Reference Examples</span>
              </h2>
              <p className="max-w-2xl text-base leading-relaxed text-neutral-700">
                Representative sample briefs showing how residential, commercial, and industrial
                scopes are structured for admin review and safe site sign-off.
              </p>
              <div className="grid gap-3 pt-1 sm:grid-cols-3">
                <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                  <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                    3BHK Rewiring
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-black">6-Circuit RCB Layout</p>
                </div>
                <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                  <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                    1,000+ sq.ft DB
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-black">HVAC &amp; Track Load</p>
                </div>
                <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                  <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                    CNC 3-Phase
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-black">Busbar &amp; Pit Earthing</p>
                </div>
              </div>
            </CinematicTextReveal>

            <div className="flex justify-center lg:col-span-4 lg:justify-end">
              <ElectricalVideoCard
                videoSrc="/videos/electrical/electrical-03.mp4"
                posterSrc="/videos/electrical/electrical-03-poster.jpg"
                ariaLabel="Engineers inspecting copper busbars and digital blueprint tablet before sign-off"
                badgeLabel="BUSBAR & QA"
                caption="Copper Busbar & Digital Blueprint Sign-off"
                className="w-full max-w-[260px]"
              />
            </div>
          </div>

          <div className="space-y-6">

            <div className="grid gap-6 md:grid-cols-3">
              {SAMPLE_PROJECT_GALLERY.map((item) => (
                <PerspectiveCard key={item.title}>
                  <Card className="h-full overflow-hidden border-2 border-black bg-white/95 text-black shadow-brutal backdrop-blur-md">
                    <div className="p-4 pb-0">
                      <ResponsiveImage
                        src={item.imageSrc}
                        alt={item.title}
                        aspectRatio="4/3"
                      />
                    </div>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge className="border border-black bg-vorksy-cream font-bold text-black">
                          {item.scale}
                        </Badge>
                        <Badge className="border border-black bg-vorksy-yellow font-bold text-black">
                          {item.status}
                        </Badge>
                      </div>
                      <CardTitle className="pt-1 text-base text-black">{item.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs text-neutral-700">
                      <p>{item.description}</p>
                      <p className="font-mono text-[11px] font-semibold text-black">
                        {item.location}
                      </p>
                    </CardContent>
                  </Card>
                </PerspectiveCard>
              ))}
            </div>
          </div>

          <div aria-labelledby="electrical-process-heading" className="space-y-4">
            <CinematicTextReveal>
              <h2
                id="electrical-process-heading"
                className="font-heading text-2xl font-black uppercase text-black"
              >
                How Electrical Project Review Works
              </h2>
            </CinematicTextReveal>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: "01",
                  title: "Define Electrical Scope",
                  text: "Select site scale, electrical point count, PIN address, and upload drawings.",
                },
                {
                  step: "02",
                  title: "Quarantine Malware Scan",
                  text: "Images & PDF SLDs enter private quarantine for inspection.",
                },
                {
                  step: "03",
                  title: "Admin Moderation",
                  text: "Reviewers inspect brief completeness before marketplace publishing.",
                },
                {
                  step: "04",
                  title: "Protected Hiring & Escrow",
                  text: "Compare applicants, release milestone escrow, and reveal contact under BR-004.",
                },
              ].map((item) => (
                <PerspectiveCard key={item.step}>
                  <Card className="h-full border-2 border-black bg-white/95 p-5 text-black shadow-brutal backdrop-blur-md">
                    <p className="font-mono text-xs font-black text-vorksy-orange">
                      STEP {item.step}
                    </p>
                    <h3 className="mt-1 font-heading text-base font-bold text-black">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-700">{item.text}</p>
                  </Card>
                </PerspectiveCard>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
