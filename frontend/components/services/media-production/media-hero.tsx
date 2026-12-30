import Link from "next/link";
import { ArrowDown, ArrowRight, Camera, Film, Sparkles } from "lucide-react";

import { WatermarkPreview } from "@/components/media/responsive-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function MediaHero() {
  return (
    <section
      aria-labelledby="media-hero-heading"
      className="overflow-hidden rounded-2xl border border-spatial-cyan/25 bg-black p-6 text-white shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 sm:p-10"
    >
      <div className="grid items-center gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border border-spatial-cyan/25 bg-vorksy-lime font-extrabold uppercase text-spatial-text">
              <Camera className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Video Editing, Ads &amp; Photography
            </Badge>
            <Badge className="border border-spatial-cyan/25 bg-vorksy-yellow font-bold uppercase text-spatial-text">
              Shoot &amp; Remote Editing Workflows
            </Badge>
          </div>

          <h1
            id="media-hero-heading"
            className="font-heading text-3xl font-black uppercase tracking-tight sm:text-4xl lg:text-5xl"
          >
            Bring Your Creative Vision to Life
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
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
              variant="ghost"
              size="sm"
              className="rounded-full text-brand-accent hover:glass-panel-3d/10 hover:text-white"
            >
              <Link href="/projects">Browse Open Briefs</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-4 text-xs text-white/80">
            <span className="inline-flex items-center gap-1.5">
              <Film className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              On-location production &amp; remote editing-only modes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-brand-accent" aria-hidden="true" />
              8 specialized creative formats
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <WatermarkPreview
            previewUrl="/images/media/video-production.jpg"
            alt="Cinema camera crew shooting a commercial video production on set"
            serviceKey="media-production"
            isServerWatermarked={false}
          />
        </div>
      </div>
    </section>
  );
}
