import Link from "next/link";
import { ArrowDown, ArrowRight, Camera, Film, Sparkles } from "lucide-react";

import {
  CinematicTextReveal,
  MediaVideoCard,
} from "@/components/services/media-production/cinematic-media-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function MediaHero() {
  return (
    <section
      aria-labelledby="media-hero-heading"
      className="rounded-3xl border-2 border-black bg-white px-6 py-10 text-black shadow-brutal sm:px-10 sm:py-12"
    >
      <div className="grid items-center gap-8 lg:grid-cols-12">
        <CinematicTextReveal className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black shadow-brutal">
              <Camera className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Video Editing, Ads &amp; Photography
            </Badge>
            <Badge className="border-2 border-black bg-vorksy-yellow font-bold uppercase text-black shadow-brutal">
              Shoot &amp; Remote Editing Workflows
            </Badge>
          </div>

          <h1
            id="media-hero-heading"
            className="font-heading text-3xl font-black uppercase tracking-tight text-black sm:text-4xl lg:text-5xl"
          >
            Bring Your Creative Vision to Life
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-neutral-700 sm:text-base">
            From cinematic video production and engaging advertisements to professional photography
            and post-production, find creative professionals for your next project.
          </p>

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
              className="rounded-full border-2 border-black"
            >
              <Link href="/projects">Browse Open Briefs</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-black/15 pt-4 text-xs text-neutral-700">
            <span className="inline-flex items-center gap-1.5">
              <Film className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
              On-location production &amp; remote editing-only modes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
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
            className="w-full max-w-[300px]"
          />
        </div>
      </div>
    </section>
  );
}
