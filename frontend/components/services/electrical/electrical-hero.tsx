import Link from "next/link";
import { ArrowDown, ArrowRight, ShieldCheck, Zap } from "lucide-react";

import {
  CinematicTextReveal,
  ElectricalVideoCard,
} from "@/components/services/electrical/cinematic-electrical-3d";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";

export function ElectricalHero() {
  return (
    <section
      aria-labelledby="electrical-hero-heading"
      className="relative left-1/2 -mt-8 w-screen -translate-x-1/2 overflow-hidden bg-black pt-8 text-white sm:pt-10"
    >
      <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <CinematicTextReveal className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-2 border-black bg-vorksy-lime px-3 py-1 text-xs font-extrabold uppercase text-black">
                <Zap className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Electrical Engineering &amp; Field Services
              </Badge>
              <Badge className="border-2 border-black bg-vorksy-yellow px-3 py-1 text-xs font-extrabold uppercase text-black">
                Admin Moderated Intake · 230.4 V / 400 V
              </Badge>
            </div>

            <h1
              id="electrical-hero-heading"
              className="font-heading text-4xl font-black uppercase leading-[1.02] tracking-tight text-white sm:text-5xl lg:text-6xl"
            >
              Professional{" "}
              <span className="text-vorksy-yellow">Electrical Solutions</span>{" "}
              for{" "}
              <span className="text-vorksy-orange">Every Space</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
              From <strong className="font-bold text-white">residential rewiring</strong> and{" "}
              <strong className="font-bold text-white">commercial distribution boards</strong> to{" "}
              <strong className="font-bold text-white">industrial 400 V systems</strong>, connect with
              verified specialists for reliable execution.
            </p>

            <div className="grid gap-3 rounded-2xl border-2 border-white/20 bg-neutral-950 p-3.5 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-black bg-white p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-vorksy-orange">
                  01 · Residential
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  3BHK Conduit Rewiring &amp; MCB Upgrades
                </p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-yellow p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-black">
                  02 · Commercial
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  Showroom DBs &amp; Balanced Load Panels
                </p>
              </div>
              <div className="rounded-xl border-2 border-black bg-vorksy-lime p-3 text-black shadow-brutal">
                <p className="font-mono text-[11px] font-black uppercase text-black">
                  03 · Industrial
                </p>
                <p className="mt-1 text-xs font-bold text-black">
                  400 V 3-Phase CNC Panels &amp; Earthing
                </p>
              </div>
            </div>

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
                variant="outline"
                size="sm"
                className="rounded-full border-2 border-white/30 bg-neutral-900 text-vorksy-lime hover:bg-white/15 hover:text-white"
              >
                <Link href="/projects">Browse Open Briefs</Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-4 text-xs font-medium text-white/80">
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

          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <ElectricalVideoCard
              videoSrc="/videos/electrical/electrical-01.mp4"
              posterSrc="/videos/electrical/electrical-01-poster.jpg"
              ariaLabel="Electrical cabinet opening to live MCB multimeter voltage inspection"
              badgeLabel="LIVE INSPECTION · 230.4 V"
              caption="MCB Panel & Multimeter Safety Check"
              priority
              className="w-full max-w-[320px]"
            />
          </div>
        </div>
      </div>
      <TornEdgeDivider fillColor="#F7F4ED" />
    </section>
  );
}
