import Link from "next/link";
import { ArrowDown, ArrowRight, Camera, Film, Sparkles } from "lucide-react";

import {
  CinematicTextReveal,
  MediaVideoCard,
} from "@/components/services/media-production/cinematic-media-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";

export function MediaHero() {
  return (
    <section
      aria-labelledby="media-hero-heading"
      className="relative left-1/2 -mt-8 w-screen -translate-x-1/2 overflow-hidden bg-black pt-8 text-white sm:pt-10"
    >
      <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <CinematicTextReveal className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-2 border-black bg-vorksy-lime px-3 py-1 text-xs font-extrabold uppercase text-black">
                <Camera className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Video Editing, Ads &amp; Photography
              </Badge>
              <Badge className="border-2 border-black bg-vorksy-yellow px-3 py-1 text-xs font-extrabold uppercase text-black">
                Shoot &amp; Remote Editing Workflows
              </Badge>
            </div>

            <h1
              id="media-hero-heading"
              className="font-heading text-4xl font-black uppercase leading-[1.02] tracking-tight text-white sm:text-5xl lg:text-6xl"
            >
              Bring Your{" "}
              <span className="text-vorksy-yellow">Creative Vision</span>{" "}
              <span className="text-vorksy-orange">To Life</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
              From <strong className="font-bold text-white">cinematic video production</strong> and{" "}
              <strong className="font-bold text-white">commercial advertisements</strong> to{" "}
              <strong className="font-bold text-white">editorial photography &amp; post-editing</strong>,
              collaborate with vetted creative specialists.
            </p>

            <div className="grid gap-3 rounded-2xl border-2 border-white/20 bg-neutral-950 p-3.5 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-white p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  01 · Production
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  Brand Films, Reels &amp; Ad Campaigns
                </p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-yellow p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-black">
                  02 · Post-Editing
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  Premiere Pro, Resolve &amp; Color Grading
                </p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-lime p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-black">
                  03 · Photography
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  Model, Product, Wedding &amp; Events
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild variant="default" size="lg">
                <a href="#media-project-form">
                  <span>Start Your Creative Project</span>
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
              <Button asChild variant="yellow" size="lg">
                <a href="#video-production-services">
                  <span>Explore Our Services</span>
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
                <Film className="h-4 w-4 text-vorksy-lime" aria-hidden="true" />
                On-location production &amp; remote editing-only modes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-vorksy-yellow" aria-hidden="true" />
                8 specialized creative formats
              </span>
            </div>
          </CinematicTextReveal>

          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <MediaVideoCard
              videoSrc="/videos/media/media-01.mp4"
              posterSrc="/videos/media/media-01-poster.jpg"
              ariaLabel="Studio photographer directing editorial portrait and video shoot with softbox lighting"
              badgeLabel="STUDIO DIRECTION · 60 FPS"
              caption="Editorial Studio Shoot & Video Direction"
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
