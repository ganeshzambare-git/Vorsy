import Link from "next/link";
import { ArrowDown, ArrowRight, Code2, Globe2, Layers } from "lucide-react";

import { WatermarkPreview } from "@/components/media/responsive-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ItHero() {
  return (
    <section
      aria-labelledby="it-hero-heading"
      className="overflow-hidden rounded-2xl bg-brand-primary p-6 text-white shadow-elevated sm:p-10"
    >
      <div className="grid items-center gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="info"
              className="border-brand-accent/40 bg-brand-secondary text-brand-accent"
            >
              <Code2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              IT Freelancing &amp; Enterprise Solutions
            </Badge>
            <Badge variant="neutral" className="border-white/20 bg-white/10 text-white">
              7 Solution Categories · Milestone Escrow
            </Badge>
          </div>

          <h1
            id="it-hero-heading"
            className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl"
          >
            Build Smarter Digital Solutions for Your Business
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
            From modern websites and business software to enterprise applications and custom digital
            products, connect with technology professionals who can help bring your ideas to life.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild variant="accent" size="lg" className="rounded-full font-semibold">
              <a href="#it-project-form">
                <span>Start Your IT Project</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="rounded-full border-white/30 bg-transparent text-white hover:bg-brand-secondary hover:text-white"
            >
              <a href="#it-solutions-showcases">
                <span>Explore IT Solutions</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="rounded-full text-brand-accent hover:bg-white/10 hover:text-white"
            >
              <Link href="/projects">Browse Open Briefs</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-4 text-xs text-white/80">
            <span className="inline-flex items-center gap-1.5">
              <Globe2 className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              Local India &amp; Remote / Global software delivery
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              UI references &amp; requirement specs scanned in private quarantine
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <WatermarkPreview
            previewUrl="/images/hero_freelancer.jpg"
            alt="Full-stack software engineering, architecture planning, and UI design"
            serviceKey="it-solutions"
            isServerWatermarked={false}
          />
        </div>
      </div>
    </section>
  );
}
