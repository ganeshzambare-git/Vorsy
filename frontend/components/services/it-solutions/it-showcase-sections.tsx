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

export function ItShowcaseSections({
  onSelectSolution,
}: {
  onSelectSolution: (category: ItSolutionCategory) => void;
}) {
  return (
    <div id="it-solutions-showcases" className="space-y-12">
      {/* 3.3 Websites & Landing Pages */}
      <section aria-labelledby="it-websites-heading" className="space-y-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Web Engineering
          </p>
          <h2
            id="it-websites-heading"
            className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            Websites &amp; Landing Pages
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {WEB_AND_LANDING_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title} className="flex flex-col justify-between overflow-hidden">
                <div>
                  <div className="p-4 pb-0">
                    <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="16/9" />
                  </div>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-unlocked text-brand-teal">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <Badge variant="info">{card.category}</Badge>
                    </div>
                    <CardTitle className="pt-2">{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="grid gap-1.5 text-xs text-brand-secondary sm:grid-cols-2">
                      {card.deliverables.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden="true" />
                          <span>{item}</span>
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
                    onClick={() => onSelectSolution(card.category)}
                  >
                    <span>Discuss This Solution</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3.4 CRM, ERP & Business Software */}
      <section aria-labelledby="it-software-heading" className="space-y-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Operational Platforms
          </p>
          <h2
            id="it-software-heading"
            className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            CRM, ERP &amp; Business Software
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Custom software scopes built around your workflows. Third-party system integrations are
            scoped per project brief rather than pre-bundled.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {BUSINESS_SOFTWARE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title} className="flex flex-col justify-between overflow-hidden">
                <div>
                  <div className="p-4 pb-0">
                    <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="16/9" />
                  </div>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-unlocked text-brand-teal">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <Badge variant="info">{card.category}</Badge>
                    </div>
                    <CardTitle className="pt-2">{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="grid gap-1.5 text-xs text-brand-secondary sm:grid-cols-2">
                      {card.deliverables.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </div>
                <CardFooter>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-full"
                    onClick={() => onSelectSolution(card.category)}
                  >
                    <span>Discuss This Solution</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3.5 Enterprise & Custom Applications */}
      <section aria-labelledby="it-enterprise-heading" className="space-y-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Bespoke Engineering
          </p>
          <h2
            id="it-enterprise-heading"
            className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            Enterprise &amp; Custom Applications
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {ENTERPRISE_AND_CUSTOM_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title} className="flex flex-col justify-between overflow-hidden">
                <div>
                  <div className="p-4 pb-0">
                    <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="16/9" />
                  </div>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-unlocked text-brand-teal">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <Badge variant="neutral">{card.category}</Badge>
                    </div>
                    <CardTitle className="pt-2">{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="grid gap-1.5 text-xs text-brand-secondary sm:grid-cols-2">
                      {card.deliverables.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </div>
                <CardFooter>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-full"
                    onClick={() => onSelectSolution(card.category)}
                  >
                    <span>Discuss This Solution</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 3.6 Branding & Design Showcase */}
      <section
        aria-labelledby="it-branding-heading"
        className="rounded-2xl border border-brand-accent/40 bg-brand-primary p-6 text-white shadow-elevated sm:p-8"
      >
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-5">
            <Badge
              variant="info"
              className="border-brand-accent/40 bg-brand-secondary text-brand-accent"
            >
              <Palette className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Branding &amp; Logo Design
            </Badge>
            <h2 id="it-branding-heading" className="font-heading text-2xl font-bold sm:text-3xl">
              Product UI/UX, Design Systems &amp; Brand Identity
            </h2>
            <p className="text-sm leading-relaxed text-white/85">
              Establish a consistent visual system, logo suite, and clickable Figma/UI blueprint
              before writing production code.
            </p>
            <Button
              type="button"
              variant="accent"
              className="rounded-full font-semibold"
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
                className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-brand-secondary/70 px-3.5 py-2.5 text-xs font-medium text-white"
              >
                <span className="h-2 w-2 rounded-full bg-brand-accent" aria-hidden="true" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Services Section (Part G 8.1) */}
      <section
        aria-labelledby="it-ai-heading"
        className="rounded-3xl border border-spatial-cyan/25 bg-vorksy-yellow p-6 text-spatial-text shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 sm:p-8"
      >
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-5">
            <Badge className="border border-spatial-cyan/25 bg-black text-vorksy-lime">
              <Cpu className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              AI Development &amp; Automation
            </Badge>
            <h2 id="it-ai-heading" className="font-heading text-2xl font-black uppercase sm:text-3xl">
              AI Applications, LLM Agents &amp; Data Intelligence
            </h2>
            <p className="text-sm leading-relaxed text-spatial-text/85">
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
                className="flex items-center gap-2 rounded-xl border border-spatial-cyan/25 glass-panel-3d px-3.5 py-2.5 text-xs font-bold text-spatial-text"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-vorksy-orange" aria-hidden="true" />
                <span>{aiItem}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
