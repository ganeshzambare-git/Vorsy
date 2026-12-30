import { ArrowRight, Camera, Clapperboard, Film, Megaphone, Scissors, Sparkles } from "lucide-react";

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
import type { MediaProjectType } from "@/lib/validation/services";

interface MediaCardSpec {
  title: string;
  description: string;
  imageSrc: string;
  presetType: MediaProjectType;
  items: readonly string[];
  icon: typeof Film;
}

const VIDEO_AND_AD_CARDS: readonly MediaCardSpec[] = [
  {
    title: "Video Production",
    description: "End-to-end scripting, cinema camera crews, lighting, and direction for brand storytelling.",
    imageSrc: "/images/media/video-production.jpg",
    presetType: "Short Film",
    icon: Film,
    items: [
      "Short film production",
      "Corporate videos",
      "Brand videos",
      "Promotional videos",
      "Social media videos",
      "Product videos",
    ],
  },
  {
    title: "Advertising Production",
    description: "Performance-driven ad films, creator UGC spots, and high-retention launch reels.",
    imageSrc: "/images/media/advertising-production.jpg",
    presetType: "Video Ad",
    icon: Megaphone,
    items: [
      "Video advertisements",
      "UGC advertisements",
      "Advertising reels",
      "Brand campaigns",
      "Social media advertisements",
      "Promotional campaigns",
    ],
  },
  {
    title: "Video Editing",
    description: "Premiere Pro & DaVinci Resolve timeline cuts, color grading, sound sync, and motion titles.",
    imageSrc: "/images/media/video-editing.jpg",
    presetType: "Raw Editing Only",
    icon: Scissors,
    items: [
      "Raw footage editing",
      "Cutting and sequencing",
      "Color correction",
      "Color grading",
      "Sound synchronization",
      "Subtitles and captions",
      "Transitions",
      "Motion graphics",
    ],
  },
];

const PHOTOGRAPHY_CARDS: readonly {
  title: string;
  description: string;
  presetType: MediaProjectType;
  imageSrc: string;
}[] = [
  {
    title: "Model Photography",
    description: "Lookbooks, fashion portfolios, and studio editorial shoots.",
    presetType: "Model Shoot",
    imageSrc: "/images/media/model-photography-editorial.jpg",
  },
  {
    title: "Product Photography",
    description: "Commercial product ads, tabletop styling, and studio hero visuals.",
    presetType: "Video Ad",
    imageSrc: "/images/media/product-photography.jpg",
  },
  {
    title: "Wedding Photography",
    description: "Candid storytelling, ceremonies, and curated multi-day coverage.",
    presetType: "Wedding Photography",
    imageSrc: "/images/media/wedding-photography.jpg",
  },
  {
    title: "Pre-Wedding Photography",
    description: "Golden-hour couple sessions, heritage locations, and graded galleries.",
    presetType: "Pre-Wedding Shoot",
    imageSrc: "/images/media/pre-wedding-photography.jpg",
  },
  {
    title: "Event Branding & Photography",
    description: "Corporate conferences, brand launches, stage coverage, and founder portraits.",
    presetType: "Model Shoot",
    imageSrc: "/images/media/event-photography.jpg",
  },
  {
    title: "Professional Portrait Photography",
    description: "Executive headshots and artist profiles with studio lighting.",
    presetType: "Model Shoot",
    imageSrc: "/images/media/portrait-photography.jpg",
  },
];

const MODEL_PHOTOSHOOT_GALLERY = [
  {
    src: "/images/media/model-shoot-1.jpg",
    alt: "Editorial fashion model photoshoot",
    caption: "Editorial Fashion Lookbook",
  },
  {
    src: "/images/media/model-shoot-2.jpg",
    alt: "Studio model photoshoot session",
    caption: "Studio Portfolio Session",
  },
  {
    src: "/images/media/model-shoot-3.jpg",
    alt: "High-fashion model runway and portrait shoot",
    caption: "Campaign & Runway Coverage",
  },
] as const;

const POST_PRODUCTION_SERVICES = [
  "Raw footage editing",
  "Video trimming",
  "Color grading",
  "Audio cleanup",
  "Sound design",
  "Motion graphics",
  "Visual effects",
  "Photo retouching",
  "Photo color correction",
  "Final export and delivery",
] as const;

export function MediaShowcaseSections({
  onSelectProjectType,
}: {
  onSelectProjectType: (type: MediaProjectType, options?: { enableRemote?: boolean }) => void;
}) {
  return (
    <>
      {/* 5.3 Video Production, Advertising & Editing */}
      <section
        id="video-production-services"
        aria-labelledby="video-production-heading"
        className="space-y-5"
      >
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Video, Ads &amp; Editing
          </p>
          <h2
            id="video-production-heading"
            className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            Video Production, Advertising &amp; Post-Editing
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Select any discipline below to preselect the matching project format in the creative brief.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {VIDEO_AND_AD_CARDS.map((card) => {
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
                      <Badge variant="info">{card.presetType}</Badge>
                    </div>
                    <CardTitle className="pt-2">{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-1.5 text-xs text-brand-secondary">
                      {card.items.map((item) => (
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
                    onClick={() => onSelectProjectType(card.presetType)}
                  >
                    <span>Start {card.presetType} Brief</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 5.4 Photography Services */}
      <section aria-labelledby="photography-services-heading" className="space-y-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
            Photography Verticals
          </p>
          <h2
            id="photography-services-heading"
            className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
          >
            Commercial, Event &amp; Portrait Photography
          </h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PHOTOGRAPHY_CARDS.map((card) => (
            <Card
              key={card.title}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-spatial-cyan/25 glass-panel-3d shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1"
            >
              <div>
                <div className="p-4 pb-0">
                  <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="4/3" />
                </div>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
                    <Badge className="border border-spatial-cyan/25 bg-vorksy-yellow text-xs font-extrabold uppercase text-spatial-text">
                      {card.presetType}
                    </Badge>
                  </div>
                  <CardTitle className="pt-1 font-heading text-base font-black uppercase text-spatial-text">
                    {card.title}
                  </CardTitle>
                  <CardDescription className="text-spatial-secondary">{card.description}</CardDescription>
                </CardHeader>
              </div>
              <CardFooter>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => onSelectProjectType(card.presetType)}
                >
                  Request {card.title}
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>

        {/* Model Photoshoot Reference Gallery */}
        <div className="rounded-2xl border border-spatial-cyan/25 bg-vorksy-yellow p-5 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-black uppercase text-spatial-text">
                Model Photoshoot Reference Gallery
              </h3>
              <p className="text-xs font-medium text-spatial-secondary">
                Editorial, studio, and campaign lookbook photography styles available on VORKSY.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onSelectProjectType("Model Shoot")}
            >
              Book Model Shoot
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {MODEL_PHOTOSHOOT_GALLERY.map((shot) => (
              <figure
                key={shot.src}
                className="overflow-hidden rounded-xl border border-spatial-cyan/25 glass-panel-3d shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1"
              >
                <ResponsiveImage src={shot.src} alt={shot.alt} aspectRatio="4/3" />
                <figcaption className="border-t-2 border-spatial-cyan/30 glass-panel-3d px-3 py-2 text-xs font-bold uppercase text-spatial-text">
                  {shot.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 5.5 Post-Production & Editing-Only Distinction */}
      <section
        aria-labelledby="post-production-heading"
        className="rounded-2xl border border-brand-teal/30 glass-panel-3d p-6 shadow-subtle sm:p-8"
      >
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-5">
            <Badge variant="unlocked">Remote Editing Only Supported</Badge>
            <h2
              id="post-production-heading"
              className="font-heading text-2xl font-bold text-brand-primary"
            >
              Post-Production &amp; Editing-Only Projects
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Already have raw footage or RAW photographs? Submit an editing-only brief with HTTPS
              footage links and check <strong>Remote Editing Only</strong>—no physical shoot
              location or shoot date required.
            </p>
            <Button
              type="button"
              variant="teal"
              className="rounded-full"
              onClick={() => onSelectProjectType("Raw Editing Only", { enableRemote: true })}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Start Editing-Only Brief</span>
            </Button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:col-span-7">
            {POST_PRODUCTION_SERVICES.map((service) => (
              <div
                key={service}
                className="flex items-center gap-2.5 rounded-xl border border-outline-variant bg-brand-surface px-3.5 py-2.5 text-xs font-medium text-brand-primary"
              >
                <Clapperboard className="h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
                <span>{service}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
