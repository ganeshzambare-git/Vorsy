import Link from "next/link";
import { ArrowDown, ArrowRight, Code2, Globe2, Layers } from "lucide-react";

import {
  CinematicTextReveal,
  ItVideoCard,
} from "@/components/services/it-solutions/cinematic-it-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ItHero() {
  return (
    <section
      aria-labelledby="it-hero-heading"
      className="rounded-3xl border-2 border-black bg-white px-6 py-10 text-black shadow-brutal sm:px-10 sm:py-12"
    >
      <div className="grid items-center gap-8 lg:grid-cols-12">
        <CinematicTextReveal className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black shadow-brutal">
              <Code2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              AI Development, IT Freelancing &amp; Enterprise Solutions
            </Badge>
            <Badge className="border-2 border-black bg-vorksy-yellow font-bold uppercase text-black shadow-brutal">
              7 Solution Categories · Milestone Escrow
            </Badge>
          </div>

          <h1
            id="it-hero-heading"
            className="font-heading text-3xl font-black uppercase tracking-tight text-black sm:text-4xl lg:text-5xl"
          >
            Build Smarter Digital Solutions for Your Business
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-neutral-700 sm:text-base">
            From modern websites and AI automation to enterprise applications and custom digital
            products, connect with technology professionals who can help bring your ideas to life.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild variant="default" size="lg">
              <a href="#it-project-form">
                <span>Start Your IT Project</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="yellow" size="lg">
              <a href="#it-solutions-showcases">
                <span>Explore IT Solutions</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="rounded-full border-2 border-black"
            >
              <Link href="/projects">Browse Open Briefs</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-black/15 pt-4 text-xs text-neutral-700">
            <span className="inline-flex items-center gap-1.5">
              <Globe2 className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
              Local India &amp; Remote / Global software delivery
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
              UI references &amp; requirement specs scanned in private quarantine
            </span>
          </div>
        </CinematicTextReveal>

        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          <ItVideoCard
            videoSrc="/videos/it/it-01.mp4"
            posterSrc="/videos/it/it-01-poster.jpg"
            ariaLabel="Software engineering team collaborating at dual-monitor workstations with analytics and server racks"
            badgeLabel="ENGINEERING STUDIO"
            caption="Full-Stack Engineering & Architecture"
            priority
            align="right"
            className="w-full max-w-[300px]"
          />
        </div>
      </div>
    </section>
  );
}
