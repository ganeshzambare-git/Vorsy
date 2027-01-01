import Link from "next/link";
import { ArrowDown, ArrowRight, ShieldCheck, Zap } from "lucide-react";

import {
  BlendedCinematicBackdrop,
  CinematicTextReveal,
} from "@/components/services/electrical/cinematic-electrical-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ElectricalHero() {
  return (
    <section
      aria-labelledby="electrical-hero-heading"
      className="relative -mx-4 overflow-hidden border-y-2 border-black bg-black px-4 py-14 text-white sm:-mx-6 sm:px-6 sm:py-20 lg:-mx-8 lg:px-8 lg:py-24"
    >
      {/* Full-bleed blended Video 01 depth backdrop */}
      <BlendedCinematicBackdrop
        videoSrc="/videos/electrical/electrical-01.mp4"
        posterSrc="/videos/electrical/electrical-01-poster.jpg"
        ariaLabel="Electrical cabinet opening to live MCB multimeter voltage inspection"
        align="right"
        focalPosition="62% 28%"
        priority
      />

      {/* Foreground 3D Content Overlay */}
      <div className="relative z-10 mx-auto max-w-7xl">
        <CinematicTextReveal className="max-w-3xl space-y-6">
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
            className="font-heading text-4xl font-black uppercase tracking-tight drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)] sm:text-5xl lg:text-6xl"
          >
            Professional Electrical Solutions for Every Space
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-white/90 drop-shadow sm:text-base">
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
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="rounded-full border border-white/25 bg-black/50 text-vorksy-lime backdrop-blur-sm hover:bg-white/15 hover:text-white"
            >
              <Link href="/projects">Browse Open Briefs</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/20 pt-4 text-xs text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-vorksy-lime" aria-hidden="true" />
              Quarantine-scanned site drawings &amp; photos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-vorksy-yellow" aria-hidden="true" />
              BR-004 privacy-controlled contact release
            </span>
          </div>
        </CinematicTextReveal>
      </div>
    </section>
  );
}
