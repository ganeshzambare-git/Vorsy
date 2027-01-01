"use client";

import Link from "next/link";
import { ArrowRight, Camera, Cpu, Film, Megaphone, Sparkles, Zap } from "lucide-react";

import {
  CinematicTextReveal,
  CinematicTransition,
  HomeVideoCard,
  PerspectiveCard,
} from "@/components/landing/cinematic-home-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { APP_ROUTES } from "@/lib/routes";

const FIRST_SEQUENCE_ITEMS = [
  {
    id: "video-01",
    badge: "01 · PHOTOGRAPHY",
    title: "Editorial & Commercial Photography",
    description:
      "Studio portraits, fashion lookbooks, product photography, and event coverage directed by verified specialists.",
    videoSrc: "/videos/home/home-01.mp4",
    posterSrc: "/videos/home/home-01-poster.jpg",
    ariaLabel: "Photographer directing an editorial studio shoot with softbox lighting",
    caption: "Studio Direction & Portrait Photography",
    href: APP_ROUTES.serviceMediaProduction,
    ctaLabel: "Explore Photography",
    icon: Camera,
  },
  {
    id: "video-02",
    badge: "02 · VIDEO EDITING",
    title: "Video Editing & Post-Production",
    description:
      "Timeline cutting, colour grading, sound sync, and remote editing-only workflows delivered cleanly through VORKSY.",
    videoSrc: "/videos/home/home-02.mp4",
    posterSrc: "/videos/home/home-02-poster.jpg",
    ariaLabel: "Commercial fashion shoot on studio floor with dual octabox lighting",
    caption: "Creative Production & Timeline Editing",
    href: APP_ROUTES.serviceMediaProduction,
    ctaLabel: "Explore Video Editing",
    icon: Film,
  },
  {
    id: "video-03",
    badge: "03 · ADVERTISING",
    title: "Advertising & Brand Campaigns",
    description:
      "High-impact ad films, social reels, and visual storytelling campaigns curated in 3D portfolio showcases.",
    videoSrc: "/videos/home/home-03.mp4",
    posterSrc: "/videos/home/home-03-poster.jpg",
    ariaLabel: "3D architectural corridor displaying floating editorial and brand photography",
    caption: "Advertising & Commercial Exhibition",
    href: APP_ROUTES.serviceMediaProduction,
    ctaLabel: "Start Media Project",
    icon: Megaphone,
  },
] as const;

const SECOND_SEQUENCE_ITEMS = [
  {
    id: "video-04",
    badge: "04 · ELECTRICAL",
    title: "Electrical Engineering & Field Sites",
    description:
      "Residential rewiring, commercial distribution boards, and 3-phase industrial panels with admin-moderated site briefs.",
    videoSrc: "/videos/home/home-04.mp4",
    posterSrc: "/videos/home/home-04-poster.jpg",
    ariaLabel: "Electrical team wiring and inspecting a multi-tier distribution board with tablet",
    caption: "Distribution Boards & Site Installations",
    href: APP_ROUTES.serviceElectrical,
    ctaLabel: "Explore Electrical Services",
    icon: Zap,
  },
  {
    id: "video-05",
    badge: "05 · IT & SYSTEMS",
    title: "IT Software & Industrial Automation",
    description:
      "Custom web applications, CRM/ERP platforms, AI workflows, and technical control systems built with milestone escrow.",
    videoSrc: "/videos/home/home-05.mp4",
    posterSrc: "/videos/home/home-05-poster.jpg",
    ariaLabel: "Engineers inspecting three-phase MCB and rotary industrial control panel",
    caption: "Software, Control Systems & Enterprise QA",
    href: APP_ROUTES.serviceItSolutions,
    ctaLabel: "Explore IT Solutions",
    icon: Cpu,
  },
  {
    id: "video-06",
    badge: "06 · VORKSY EXECUTION",
    title: "Verified Delivery From Brief to Sign-Off",
    description:
      "Connect with vetted professionals, track milestone progress, and complete projects with transparent 10% referral rewards.",
    videoSrc: "/videos/home/home-06.mp4",
    posterSrc: "/videos/home/home-06-poster.jpg",
    ariaLabel: "Specialists using a digital diagnostic tablet alongside a live control panel",
    caption: "Digital Diagnostics & Milestone Sign-Off",
    href: APP_ROUTES.clientNewProject,
    ctaLabel: "Post Your Project",
    icon: Sparkles,
  },
] as const;

export function FirstMediaSequenceSection() {
  return (
    <section
      id="creative-media-sequence"
      aria-labelledby="creative-sequence-heading"
      className="py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
        <CinematicTransition
          actLabel="SEQUENCE 01 · CREATIVE MEDIA"
          title="Photography · Video Editing · Advertising"
          accent="yellow"
        />

        <CinematicTextReveal className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black shadow-brutal">
              Videos 01 – 03 · Media Production Showcase
            </Badge>
            <h2
              id="creative-sequence-heading"
              className="mt-3 font-heading text-3xl font-black uppercase tracking-tight text-black sm:text-4xl"
            >
              Photography, Video Editing &amp; Advertising
            </h2>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link href={APP_ROUTES.serviceMediaProduction}>
              <span>Open Media Production</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </CinematicTextReveal>

        <div className="grid gap-6 md:grid-cols-3">
          {FIRST_SEQUENCE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <PerspectiveCard key={item.id}>
                <div className="flex h-full flex-col justify-between rounded-2xl border-2 border-black bg-white p-4 shadow-brutal">
                  <div className="space-y-4">
                    <HomeVideoCard
                      videoSrc={item.videoSrc}
                      posterSrc={item.posterSrc}
                      ariaLabel={item.ariaLabel}
                      badgeLabel={item.badge}
                      caption={item.caption}
                      align="center"
                    />
                    <div className="space-y-2 px-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-vorksy-yellow text-black">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h3 className="font-heading text-lg font-black uppercase text-black">
                          {item.title}
                        </h3>
                      </div>
                      <p className="text-xs leading-relaxed text-neutral-700">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="default" size="sm" className="mt-4 w-full">
                    <Link href={item.href}>
                      <span>{item.ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </PerspectiveCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function SecondEngineeringSequenceSection() {
  return (
    <section
      id="engineering-brand-sequence"
      aria-labelledby="engineering-sequence-heading"
      className="py-12 sm:py-16"
    >
      <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
        <CinematicTransition
          actLabel="SEQUENCE 02 · EXECUTION & SCALE"
          title="Electrical · IT Systems · Brand Delivery"
          accent="lime"
        />

        <CinematicTextReveal className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Badge className="border-2 border-black bg-vorksy-yellow font-extrabold uppercase text-black shadow-brutal">
              Videos 04 – 06 · Field &amp; Digital Execution
            </Badge>
            <h2
              id="engineering-sequence-heading"
              className="mt-3 font-heading text-3xl font-black uppercase tracking-tight text-black sm:text-4xl"
            >
              Electrical, IT Solutions &amp; Verified Delivery
            </h2>
          </div>
          <Button asChild variant="default" size="sm">
            <Link href={APP_ROUTES.becomeFreelancer}>
              <span>Become a Freelancer</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </CinematicTextReveal>

        <div className="grid gap-6 md:grid-cols-3">
          {SECOND_SEQUENCE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <PerspectiveCard key={item.id}>
                <div className="flex h-full flex-col justify-between rounded-2xl border-2 border-black bg-white p-4 shadow-brutal">
                  <div className="space-y-4">
                    <HomeVideoCard
                      videoSrc={item.videoSrc}
                      posterSrc={item.posterSrc}
                      ariaLabel={item.ariaLabel}
                      badgeLabel={item.badge}
                      caption={item.caption}
                      align="center"
                    />
                    <div className="space-y-2 px-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-vorksy-lime text-black">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h3 className="font-heading text-lg font-black uppercase text-black">
                          {item.title}
                        </h3>
                      </div>
                      <p className="text-xs leading-relaxed text-neutral-700">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <Button asChild variant="secondary" size="sm" className="mt-4 w-full">
                    <Link href={item.href}>
                      <span>{item.ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </PerspectiveCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}
