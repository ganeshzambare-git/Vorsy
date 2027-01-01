import {
  ArrowRight,
  Building,
  Cpu,
  Database,
  Globe,
  LayoutTemplate,
  Palette,
  Workflow,
} from "lucide-react";

import { ResponsiveImage } from "@/components/media/responsive-image";
import {
  CinematicTextReveal,
  CinematicTransition,
  ItVideoCard,
  PerspectiveCard,
} from "@/components/services/it-solutions/cinematic-it-3d";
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
import type { ItSolutionCategory } from "@/lib/validation/services";

interface ItSolutionCardSpec {
  category: ItSolutionCategory;
  title: string;
  description: string;
  deliverables: readonly string[];
  imageSrc: string;
  icon: typeof Globe;
}

const WEB_AND_LANDING_CARDS: readonly ItSolutionCardSpec[] = [
  {
    category: "Website",
    title: "Website Development",
    description:
      "Fast, responsive business platforms structured around maintainable code and clear navigation.",
    imageSrc: "/images/it/website-development.jpg",
    icon: Globe,
    deliverables: [
      "Business websites",
      "Corporate websites",
      "E-commerce websites",
      "Portfolio websites",
      "Service marketplace websites",
      "Web application interfaces",
    ],
  },
  {
    category: "Landing Page",
    title: "Landing-Page Development",
    description:
      "Focused single-flow pages engineered for product launches, campaigns, and event registrations.",
    imageSrc: "/images/it/landing-page.jpg",
    icon: LayoutTemplate,
    deliverables: [
      "Product landing pages",
      "Lead-generation landing pages",
      "Campaign landing pages",
      "Startup landing pages",
      "Conversion-focused pages",
      "Event registration pages",
    ],
  },
];

const BUSINESS_SOFTWARE_CARDS: readonly ItSolutionCardSpec[] = [
  {
    category: "CRM",
    title: "CRM Solutions",
    description:
      "Structured customer pipelines, communication logs, and team reporting workflows.",
    imageSrc: "/images/it/crm-solutions.jpg",
    icon: Workflow,
    deliverables: [
      "Customer relationship management",
      "Lead management",
      "Sales pipeline management",
      "Customer communication tracking",
      "Customer reporting dashboards",
      "Workflow automation",
    ],
  },
  {
    category: "ERP Software",
    title: "ERP & Business Software",
    description:
      "Tailored inventory, order operations, billing workflows, and internal reporting systems.",
    imageSrc: "/images/it/erp-software.jpg",
    icon: Database,
    deliverables: [
      "Inventory management",
      "Order management",
      "Business operations",
      "Finance workflow management",
      "Employee management",
      "Integrated reporting",
    ],
  },
];

const ENTERPRISE_AND_CUSTOM_CARDS: readonly ItSolutionCardSpec[] = [
  {
    category: "Enterprise App",
    title: "Enterprise Applications",
    description:
      "Multi-role portals, approval queues, and enterprise dashboards aligned with access controls.",
    imageSrc: "/images/it/enterprise-app.jpg",
    icon: Building,
    deliverables: [
      "Internal enterprise portals",
      "Workflow applications",
      "Employee-facing applications",
      "Business management platforms",
      "Multi-role applications",
      "Enterprise dashboards",
    ],
  },
  {
    category: "Custom Application",
    title: "Custom Applications",
    description:
      "Bespoke web applications, API-driven SaaS platforms, internal tools, and automation suites.",
    imageSrc: "/images/it/custom-application.jpg",
    icon: Cpu,
    deliverables: [
      "Custom web applications",
      "SaaS platforms",
      "API-driven applications",
      "Internal tools",
      "Automation applications",
      "Custom software solutions",
    ],
  },
];

const BRANDING_DELIVERABLES = [
  "Branding strategy",
  "Logo design",
  "Brand identity",
  "UI/UX design",
  "Website interface design",
  "Application interface design",
  "Design systems",
  "Brand assets",
] as const;

const DELIVERY_STAGES = [
  { step: "01", title: "Business Requirements", detail: "Capture objectives, user roles, and functional scope." },
  { step: "02", title: "Solution Planning", detail: "Define system architecture, milestones, and UI blueprints." },
  { step: "03", title: "Software Development", detail: "Iterative frontend, backend, and database engineering." },
  { step: "04", title: "Integration", detail: "Connect approved APIs, authentication, and data pipelines." },
  { step: "05", title: "Testing", detail: "Functional QA, security validation, and stakeholder review." },
  { step: "06", title: "Delivery", detail: "Milestone sign-off, production handoff, and documentation." },
] as const;

export function ItShowcaseSections({
  onSelectSolution,
}: {
  onSelectSolution: (category: ItSolutionCategory) => void;
}) {
  return (
    <div id="it-solutions-showcases" className="space-y-12">
      <CinematicTransition
        actLabel="ACT 02 · SOFTWARE ENGINEERING"
        title="Websites · Landing Pages · CRM · ERP"
        accent="yellow"
      />

      {/* 3.3 Websites & Landing Pages + Video 02 */}
      <section aria-labelledby="it-websites-heading" className="space-y-8">
        <div className="grid items-center gap-6 rounded-3xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8 lg:grid-cols-12">
          <CinematicTextReveal className="space-y-4 lg:col-span-8">
            <Badge className="border-2 border-black bg-vorksy-yellow font-extrabold uppercase text-black shadow-brutal">
              Web Engineering &amp; Interface Architecture
            </Badge>
            <h2
              id="it-websites-heading"
              className="font-heading text-3xl font-black uppercase leading-[1.02] tracking-tight text-black sm:text-4xl lg:text-[2.75rem]"
            >
              Websites, Landing Pages &amp;{" "}
              <span className="text-vorksy-orange">Operational Platforms</span>
            </h2>
            <p className="max-w-2xl text-base leading-relaxed text-neutral-700">
              Select a software category below to preselect the matching engineering brief,
              deliverables, and milestone scope in the project form.
            </p>
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Web &amp; Landing
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Responsive Business Sites</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  CRM Systems
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Pipelines &amp; Lead Tracking</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  ERP Platforms
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Inventory &amp; Ops Workflows</p>
              </div>
            </div>
          </CinematicTextReveal>

          <div className="flex justify-center lg:col-span-4 lg:justify-end">
            <ItVideoCard
              videoSrc="/videos/it/it-02.mp4"
              posterSrc="/videos/it/it-02-poster.jpg"
              ariaLabel="Floating 3D desktop display showcasing structured web and UI wireframe layout"
              badgeLabel="3D UI WIREFRAME"
              caption="Responsive Web & Interface Architecture"
              align="right"
              className="w-full max-w-[260px]"
            />
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {WEB_AND_LANDING_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <PerspectiveCard key={card.title}>
                <Card className="flex h-full flex-col justify-between overflow-hidden border-2 border-black bg-white shadow-brutal">
                  <div>
                    <div className="p-4 pb-0">
                      <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="16/9" />
                    </div>
                    <CardHeader>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/15 bg-vorksy-lime text-black">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <Badge className="border border-black bg-vorksy-yellow font-bold uppercase text-black">
                          {card.category}
                        </Badge>
                      </div>
                      <CardTitle className="pt-2 text-black">{card.title}</CardTitle>
                      <CardDescription className="text-neutral-700">{card.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="grid gap-1.5 text-xs text-neutral-800 sm:grid-cols-2">
                        {card.deliverables.map((item) => (
                          <li key={item} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-vorksy-orange" aria-hidden="true" />
                            <span>{item}</span>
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
                      onClick={() => onSelectSolution(card.category)}
                    >
                      <span>Discuss This Solution</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </CardFooter>
                </Card>
              </PerspectiveCard>
            );
          })}
        </div>
      </section>

      {/* 3.4 CRM, ERP & Business Software */}
      <section aria-labelledby="it-software-heading" className="space-y-5">
        <CinematicTextReveal>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-vorksy-orange">
            Operational Platforms
          </p>
          <h2
            id="it-software-heading"
            className="mt-1 font-heading text-2xl font-black uppercase text-black sm:text-3xl"
          >
            CRM, ERP &amp; Business Software
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-700">
            Custom software scopes built around your workflows. Third-party system integrations are
            scoped per project brief rather than pre-bundled.
          </p>
        </CinematicTextReveal>

        <div className="grid gap-6 md:grid-cols-2">
          {BUSINESS_SOFTWARE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <PerspectiveCard key={card.title}>
                <Card className="flex h-full flex-col justify-between overflow-hidden border-2 border-black bg-white shadow-brutal">
                  <div>
                    <div className="p-4 pb-0">
                      <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="16/9" />
                    </div>
                    <CardHeader>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/15 bg-vorksy-lime text-black">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <Badge className="border border-black bg-vorksy-yellow font-bold uppercase text-black">
                          {card.category}
                        </Badge>
                      </div>
                      <CardTitle className="pt-2 text-black">{card.title}</CardTitle>
                      <CardDescription className="text-neutral-700">{card.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="grid gap-1.5 text-xs text-neutral-800 sm:grid-cols-2">
                        {card.deliverables.map((item) => (
                          <li key={item} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-vorksy-orange" aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </div>
                  <CardFooter className="border-t border-black/10">
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full"
                      onClick={() => onSelectSolution(card.category)}
                    >
                      <span>Discuss This Solution</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </CardFooter>
                </Card>
              </PerspectiveCard>
            );
          })}
        </div>
      </section>

      <CinematicTransition
        actLabel="ACT 03 · ENTERPRISE & AI"
        title="Enterprise Apps · Custom AI · Delivery"
        accent="lime"
      />

      {/* 3.5 Enterprise & Custom Applications + Video 03 */}
      <section aria-labelledby="it-enterprise-heading" className="space-y-8">
        <div className="grid items-center gap-6 rounded-3xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8 lg:grid-cols-12">
          <CinematicTextReveal className="space-y-4 lg:col-span-8">
            <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black shadow-brutal">
              Bespoke Engineering &amp; AI Core
            </Badge>
            <h2
              id="it-enterprise-heading"
              className="font-heading text-3xl font-black uppercase leading-[1.02] tracking-tight text-black sm:text-4xl lg:text-[2.75rem]"
            >
              Enterprise &amp;{" "}
              <span className="text-vorksy-orange">Custom Applications</span>
            </h2>
            <p className="max-w-2xl text-base leading-relaxed text-neutral-700">
              Multi-role enterprise portals, API-driven SaaS platforms, and AI-assisted workflows
              scoped through 6-stage milestone-backed delivery.
            </p>
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Enterprise Portals
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">RBAC &amp; Approval Queues</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Custom SaaS
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">APIs &amp; Automation</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  AI &amp; LLM Agents
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Chatbots, RAG &amp; BI</p>
              </div>
            </div>
          </CinematicTextReveal>

          <div className="flex justify-center lg:col-span-4 lg:justify-end">
            <ItVideoCard
              videoSrc="/videos/it/it-03.mp4"
              posterSrc="/videos/it/it-03-poster.jpg"
              ariaLabel="Glowing cyan holographic circular AI core platform in dark architectural chamber"
              badgeLabel="AI & ENTERPRISE CORE"
              caption="Enterprise Systems & AI Automation"
              align="right"
              className="w-full max-w-[260px]"
            />
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {ENTERPRISE_AND_CUSTOM_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <PerspectiveCard key={card.title}>
                <Card className="flex h-full flex-col justify-between overflow-hidden border-2 border-black bg-white shadow-brutal">
                  <div>
                    <div className="p-4 pb-0">
                      <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="16/9" />
                    </div>
                    <CardHeader>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/15 bg-vorksy-lime text-black">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <Badge className="border border-black bg-vorksy-cream font-bold uppercase text-black">
                          {card.category}
                        </Badge>
                      </div>
                      <CardTitle className="pt-2 text-black">{card.title}</CardTitle>
                      <CardDescription className="text-neutral-700">{card.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="grid gap-1.5 text-xs text-neutral-800 sm:grid-cols-2">
                        {card.deliverables.map((item) => (
                          <li key={item} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-vorksy-orange" aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </div>
                  <CardFooter className="border-t border-black/10">
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full"
                      onClick={() => onSelectSolution(card.category)}
                    >
                      <span>Discuss This Solution</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </CardFooter>
                </Card>
              </PerspectiveCard>
            );
          })}
        </div>

        {/* 6-Stage Software Delivery Workflow */}
        <div className="space-y-4">
          <CinematicTextReveal>
            <h3 className="font-heading text-xl font-black uppercase text-black">
              Enterprise Delivery Workflow
            </h3>
          </CinematicTextReveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DELIVERY_STAGES.map((stage) => (
              <PerspectiveCard key={stage.step}>
                <Card className="h-full border-2 border-black bg-white p-4 shadow-brutal">
                  <p className="font-mono text-xs font-black text-vorksy-orange">
                    STAGE {stage.step}
                  </p>
                  <h4 className="mt-1 font-heading text-sm font-black uppercase text-black">
                    {stage.title}
                  </h4>
                  <p className="mt-1 text-xs text-neutral-700">{stage.detail}</p>
                </Card>
              </PerspectiveCard>
            ))}
          </div>
        </div>
      </section>

      {/* 3.6 Branding & Design Showcase */}
      <CinematicTextReveal>
        <section
          aria-labelledby="it-branding-heading"
          className="rounded-3xl border-2 border-black bg-white p-6 text-black shadow-brutal sm:p-8"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black">
                <Palette className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Branding &amp; Logo Design
              </Badge>
              <h2 id="it-branding-heading" className="font-heading text-2xl font-black uppercase sm:text-3xl">
                Product UI/UX, Design Systems &amp; Brand Identity
              </h2>
              <p className="text-sm leading-relaxed text-neutral-700">
                Establish a consistent visual system, logo suite, and clickable Figma/UI blueprint
                before writing production code.
              </p>
              <Button
                type="button"
                variant="default"
                onClick={() => onSelectSolution("Branding & Logo Design")}
              >
                <span>Discuss Branding &amp; Logo Design</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:col-span-7">
              {BRANDING_DELIVERABLES.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2.5 rounded-xl border-2 border-black/15 bg-vorksy-cream px-3.5 py-2.5 text-xs font-semibold text-black"
                >
                  <span className="h-2 w-2 rounded-full bg-vorksy-orange" aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </CinematicTextReveal>

      {/* AI Services Section (Part G 8.1) */}
      <CinematicTextReveal>
        <section
          aria-labelledby="it-ai-heading"
          className="rounded-3xl border-2 border-black bg-vorksy-yellow p-6 text-black shadow-brutal sm:p-8"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <Badge className="border-2 border-black bg-black text-vorksy-lime">
                <Cpu className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                AI Development &amp; Automation
              </Badge>
              <h2 id="it-ai-heading" className="font-heading text-2xl font-black uppercase sm:text-3xl">
                AI Applications, LLM Agents &amp; Data Intelligence
              </h2>
              <p className="text-sm leading-relaxed text-black/85">
                Submit custom AI engineering briefs for chatbots, RAG pipelines, workflow automation,
                and machine learning applications built by vetted specialists.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => onSelectSolution("Custom Application")}
              >
                <span>Start an AI &amp; Automation Project</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:col-span-7">
              {[
                "AI Application Development",
                "AI Chatbot Development",
                "AI Workflow Automation",
                "Generative AI Applications",
                "LLM & API Integrations",
                "RAG Knowledge Systems",
                "Autonomous AI Agents",
                "Data Analytics & BI",
                "Machine Learning Models",
                "Enterprise AI Copilots",
              ].map((aiItem) => (
                <div
                  key={aiItem}
                  className="flex items-center gap-2 rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-xs font-bold text-black"
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-vorksy-orange" aria-hidden="true" />
                  <span>{aiItem}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </CinematicTextReveal>
    </div>
  );
}
