import Link from "next/link";
import { ArrowDown, ArrowRight, Code2, Globe2, Layers } from "lucide-react";

import {
  CinematicTextReveal,
  ItVideoCard,
} from "@/components/services/it-solutions/cinematic-it-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";

export function ItHero() {
  return (
    <section
      aria-labelledby="it-hero-heading"
      className="relative left-1/2 -mt-8 w-screen -translate-x-1/2 overflow-hidden bg-black pt-8 text-white sm:pt-10"
    >
      <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <CinematicTextReveal className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-2 border-black bg-vorksy-lime px-3 py-1 text-xs font-extrabold uppercase text-black">
                <Code2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                AI Development, IT Freelancing &amp; Enterprise Solutions
              </Badge>
              <Badge className="border-2 border-black bg-vorksy-yellow px-3 py-1 text-xs font-extrabold uppercase text-black">
                7 Solution Categories · Milestone Escrow
              </Badge>
            </div>

            <h1
              id="it-hero-heading"
              className="font-heading text-4xl font-black uppercase leading-[1.02] tracking-tight text-white sm:text-5xl lg:text-6xl"
            >
              Build Smarter{" "}
              <span className="text-vorksy-yellow">Digital Solutions</span>{" "}
              for{" "}
              <span className="text-vorksy-orange">Your Business</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
              From <strong className="font-bold text-white">modern websites &amp; landing pages</strong>{" "}
              and <strong className="font-bold text-white">CRM/ERP platforms</strong> to{" "}
              <strong className="font-bold text-white">enterprise AI automation</strong>, connect with
              vetted engineering specialists.
            </p>

            <div className="grid gap-3 rounded-2xl border-2 border-white/20 bg-neutral-950 p-3.5 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-white p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  01 · Web &amp; Brand
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  Websites, Landing Pages &amp; UI Systems
                </p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-yellow p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-black">
                  02 · Business Ops
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  CRM Pipelines, ERP &amp; Reporting
                </p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-lime p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-black">
                  03 · Enterprise &amp; AI
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  Custom Apps, LLMs &amp; Automation
                </p>
              </div>
            </div>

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
                className="rounded-full border-2 border-white/30 bg-neutral-900 text-vorksy-lime hover:bg-white/15 hover:text-white"
              >
                <Link href="/projects">Browse Open Briefs</Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-4 text-xs font-medium text-white/80">
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="h-4 w-4 text-vorksy-lime" aria-hidden="true" />
                Local India &amp; Remote / Global software delivery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-vorksy-yellow" aria-hidden="true" />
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
              className="w-full max-w-[320px]"
            />
          </div>
        </div>
      </div>
      <TornEdgeDivider fillColor="#F7F4ED" />
    </section>
  );
}
