import Link from "next/link";
import { ArrowDown, ArrowRight, ShieldCheck, Zap } from "lucide-react";

import {
  CinematicTextReveal,
  ElectricalVideoCard,
} from "@/components/services/electrical/cinematic-electrical-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ElectricalHero() {
  return (
    <section
      aria-labelledby="electrical-hero-heading"
      className="rounded-3xl border-2 border-black bg-white px-6 py-10 text-black shadow-brutal sm:px-10 sm:py-12"
    >
      <div className="grid items-center gap-8 lg:grid-cols-12">
        <CinematicTextReveal className="space-y-6 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black shadow-brutal">
              <Zap className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Electrical Engineering &amp; Field Services
            </Badge>
            <Badge className="border-2 border-black bg-vorksy-yellow font-bold uppercase text-black shadow-brutal">
              Admin Moderated Intake · 230.4 V / 400 V
            </Badge>
          </div>

          <h1
            id="electrical-hero-heading"
            className="font-heading text-4xl font-black uppercase tracking-tight text-black sm:text-5xl lg:text-6xl"
          >
            Professional Electrical Solutions for Every Space
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-neutral-700 sm:text-base">
            From residential wiring and commercial installations to industrial electrical systems,
            connect with skilled professionals for reliable electrical solutions.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild variant="default" size="lg">
              <a href="#electrical-project-form">
                <span>Submit Your Project</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="yellow" size="lg">
              <a href="#electrical-services">
                <span>Explore Services</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="outline" size="sm" className="rounded-full border-2 border-black">
              <Link href="/projects">Browse Open Briefs</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-black/15 pt-4 text-xs text-neutral-700">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
              Quarantine-scanned site drawings &amp; photos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
              BR-004 privacy-controlled contact release
            </span>
          </div>
        </CinematicTextReveal>

        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          <ElectricalVideoCard
            videoSrc="/videos/electrical/electrical-01.mp4"
            posterSrc="/videos/electrical/electrical-01-poster.jpg"
            ariaLabel="Electrical cabinet opening to live MCB multimeter voltage inspection"
            badgeLabel="LIVE INSPECTION · 230.4 V"
            caption="MCB Panel & Multimeter Safety Check"
            priority
            className="w-full max-w-[300px]"
          />
        </div>
      </div>
    </section>
  );
}
