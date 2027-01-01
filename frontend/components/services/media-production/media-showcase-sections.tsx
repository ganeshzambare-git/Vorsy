import { ArrowRight, Camera, Clapperboard, Film, Megaphone, Scissors, Sparkles } from "lucide-react";

import { ResponsiveImage } from "@/components/media/responsive-image";
import {
  CinematicTextReveal,
  CinematicTransition,
  MediaVideoCard,
  PerspectiveCard,
} from "@/components/services/media-production/cinematic-media-3d";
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
      <CinematicTransition
        actLabel="ACT 02 · PRODUCTION & ADS"
        title="Video Production · Commercials · Editing"
        accent="yellow"
      />

      {/* 5.3 Video Production, Advertising & Editing */}
      <section
        id="video-production-services"
        aria-labelledby="video-production-heading"
        className="space-y-8"
      >
        <div className="grid items-center gap-6 rounded-3xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8 lg:grid-cols-12">
          <CinematicTextReveal className="space-y-4 lg:col-span-8">
            <Badge className="border-2 border-black bg-vorksy-yellow font-extrabold uppercase text-black shadow-brutal">
              Video, Ads &amp; Editing
            </Badge>
            <h2
              id="video-production-heading"
              className="font-heading text-3xl font-black uppercase leading-[1.02] tracking-tight text-black sm:text-4xl lg:text-[2.75rem]"
            >
              Video Production,{" "}
              <span className="text-vorksy-orange">Advertising</span> &amp; Post-Editing
            </h2>
            <p className="max-w-2xl text-base leading-relaxed text-neutral-700">
              Select any creative discipline below to preselect the matching project format, shoot
              mode, and editing requirements in the brief.
            </p>
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Short Film &amp; Brand
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Cinema Camera &amp; Direction</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Video Ads &amp; UGC
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Launch &amp; Social Reels</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Remote Editing
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Color, Audio &amp; Motion</p>
              </div>
            </div>
          </CinematicTextReveal>

          <div className="flex justify-center lg:col-span-4 lg:justify-end">
            <MediaVideoCard
              videoSrc="/videos/media/media-02.mp4"
              posterSrc="/videos/media/media-02-poster.jpg"
              ariaLabel="Commercial fashion shoot with tripod camera and dual octabox studio lighting"
              badgeLabel="COMMERCIAL SET"
              caption="Advertising & Campaign Production"
              align="right"
              className="w-full max-w-[260px]"
            />
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {VIDEO_AND_AD_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <PerspectiveCard key={card.title}>
                <Card className="flex h-full flex-col justify-between overflow-hidden border-2 border-black bg-white shadow-brutal">
                  <div>
                    <div className="p-4 pb-0">
                      <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="16/9" />
                    </div>
                    <CardHeader>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/15 bg-vorksy-lime text-black">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <Badge className="border border-black bg-vorksy-yellow font-bold uppercase text-black">
                          {card.presetType}
                        </Badge>
                      </div>
                      <CardTitle className="pt-2 text-black">{card.title}</CardTitle>
                      <CardDescription className="text-neutral-700">{card.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-1.5 text-xs text-neutral-800">
                        {card.items.map((item) => (
                          <li key={item} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-vorksy-orange" aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </div>
                  <CardFooter className="border-t border-black/10">
                    <Button
                      type="button"
                      variant="default"
                      className="w-full"
                      onClick={() => onSelectProjectType(card.presetType)}
                    >
                      <span>Start {card.presetType} Brief</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </CardFooter>
                </Card>
              </PerspectiveCard>
            );
          })}
        </div>
      </section>

      <CinematicTransition
        actLabel="ACT 03 · PHOTOGRAPHY & PORTFOLIO"
        title="Editorial · Product · Wedding · Events"
        accent="lime"
      />

      {/* 5.4 Photography Services */}
      <section aria-labelledby="photography-services-heading" className="space-y-8">
        <div className="grid items-center gap-6 rounded-3xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8 lg:grid-cols-12">
          <CinematicTextReveal className="space-y-4 lg:col-span-8">
            <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black shadow-brutal">
              Photography Verticals &amp; 3D Gallery
            </Badge>
            <h2
              id="photography-services-heading"
              className="font-heading text-3xl font-black uppercase leading-[1.02] tracking-tight text-black sm:text-4xl lg:text-[2.75rem]"
            >
              Commercial, Event &amp;{" "}
              <span className="text-vorksy-orange">Portrait Photography</span>
            </h2>
            <p className="max-w-2xl text-base leading-relaxed text-neutral-700">
              Curated editorial lookbooks, product tables, weddings, and executive portraits with
              layered visual storytelling and colour-accurate delivery.
            </p>
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Model &amp; Fashion
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Editorial Lookbooks</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Product &amp; Brand
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Studio Tabletop Shoots</p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-cream p-3">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  Weddings &amp; Events
                </p>
                <p className="mt-0.5 text-xs font-bold text-black">Multi-Day &amp; Stage Sets</p>
              </div>
            </div>
          </CinematicTextReveal>

          <div className="flex justify-center lg:col-span-4 lg:justify-end">
            <MediaVideoCard
              videoSrc="/videos/media/media-03.mp4"
              posterSrc="/videos/media/media-03-poster.jpg"
              ariaLabel="3D floating portrait and editorial fashion photography exhibition corridor"
              badgeLabel="3D PORTFOLIO"
              caption="Editorial & Portrait Exhibition"
              align="right"
              className="w-full max-w-[260px]"
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PHOTOGRAPHY_CARDS.map((card) => (
            <PerspectiveCard key={card.title}>
              <Card
                className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border-2 border-black bg-white shadow-brutal"
              >
                <div>
                  <div className="p-4 pb-0">
                    <ResponsiveImage src={card.imageSrc} alt={card.title} aspectRatio="4/3" />
                  </div>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Camera className="h-4 w-4 text-vorksy-orange" aria-hidden="true" />
                      <Badge className="border-2 border-black bg-vorksy-yellow text-xs font-extrabold uppercase text-black">
                        {card.presetType}
                      </Badge>
                    </div>
                    <CardTitle className="pt-1 font-heading text-base font-black uppercase text-black">
                      {card.title}
                    </CardTitle>
                    <CardDescription className="text-neutral-700">{card.description}</CardDescription>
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
            </PerspectiveCard>
          ))}
        </div>

        {/* Model Photoshoot Reference Gallery */}
        <CinematicTextReveal className="rounded-2xl border-2 border-black bg-vorksy-yellow p-5 shadow-brutal sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-black uppercase text-black">
                Model Photoshoot Reference Gallery
              </h3>
              <p className="text-xs font-medium text-black/80">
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
              <PerspectiveCard key={shot.src}>
                <figure
                  className="h-full overflow-hidden rounded-xl border-2 border-black bg-white shadow-brutal"
                >
                  <ResponsiveImage src={shot.src} alt={shot.alt} aspectRatio="4/3" />
                  <figcaption className="border-t-2 border-black bg-white px-3 py-2 text-xs font-bold uppercase text-black">
                    {shot.caption}
                  </figcaption>
                </figure>
              </PerspectiveCard>
            ))}
          </div>
        </CinematicTextReveal>
      </section>

      {/* 5.5 Post-Production & Editing-Only Distinction */}
      <CinematicTextReveal>
        <section
          aria-labelledby="post-production-heading"
          className="rounded-2xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <Badge className="border border-black bg-vorksy-lime font-extrabold uppercase text-black">
                Remote Editing Only Supported
              </Badge>
              <h2
                id="post-production-heading"
                className="font-heading text-2xl font-black uppercase text-black"
              >
                Post-Production &amp; Editing-Only Projects
              </h2>
              <p className="text-sm leading-relaxed text-neutral-700">
                Already have raw footage or RAW photographs? Submit an editing-only brief with HTTPS
                footage links and check <strong>Remote Editing Only</strong>—no physical shoot
                location or shoot date required.
              </p>
              <Button
                type="button"
                variant="default"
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
                  className="flex items-center gap-2.5 rounded-xl border-2 border-black/15 bg-vorksy-cream px-3.5 py-2.5 text-xs font-semibold text-black"
                >
                  <Clapperboard className="h-4 w-4 shrink-0 text-vorksy-orange" aria-hidden="true" />
                  <span>{service}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </CinematicTextReveal>
    </>
  );
}
