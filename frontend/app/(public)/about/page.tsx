import Image from "next/image";
import Link from "next/link";
import { ExternalLink, Linkedin, UserRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import { APP_ROUTES } from "@/lib/routes";

interface TeamMemberProfile {
  name: string;
  position: string;
  description: string;
  confirmed: boolean;
  photoUrl?: string;
  linkedinUrl?: string;
}

const LEADERSHIP_TEAM: readonly TeamMemberProfile[] = [
  {
    name: "Ganesh Zambare",
    position: "Founder & Chief Executive Officer (CEO)",
    description:
      "Leading VORKSY's vision, product direction, business strategy, and overall platform development.",
    confirmed: true,
    photoUrl: "/images/team/ganesh-zambare.jpg",
    linkedinUrl: "https://www.linkedin.com/in/ganesh-zambare-10369a313/",
  },
  {
    name: "[CFO NAME — TO BE PROVIDED]",
    position: "Chief Financial Officer (CFO)",
    description:
      "Responsible for financial planning, financial governance, budgeting, and financial strategy.",
    confirmed: false,
  },
  {
    name: "[CTO NAME — TO BE PROVIDED]",
    position: "Chief Technology Officer (CTO)",
    description:
      "Responsible for technology strategy, engineering architecture, platform reliability, and technical development.",
    confirmed: false,
  },
  {
    name: "[CMO NAME — TO BE PROVIDED]",
    position: "Chief Marketing Officer (CMO)",
    description:
      "Responsible for brand positioning, marketing strategy, communications, and market growth.",
    confirmed: false,
  },
  {
    name: "[TEAM MEMBER NAME — TO BE PROVIDED]",
    position: "[APPROVED LEADERSHIP POSITION — TO BE PROVIDED] (e.g., COO / Head of Operations)",
    description:
      "Leadership profile details and photograph will be published once officially confirmed.",
    confirmed: false,
  },
];

export default function AboutPage() {
  return (
    <div className="-mx-4 -my-8 bg-spatial-blue/55 text-spatial-text backdrop-blur-sm sm:-mx-6 lg:-mx-8">
      <section className="bg-spatial-navy/45 text-spatial-text backdrop-blur-[2px]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <Badge className="border border-spatial-cyan/25 bg-vorksy-lime font-extrabold uppercase text-spatial-text">
            About VORKSY
          </Badge>
          <h1 className="mt-4 max-w-4xl font-heading text-3xl font-black uppercase tracking-tight sm:text-5xl">
            WE ARE VORKSY. <span className="text-vorksy-yellow">WHERE IDEAS MEET TALENT.</span>
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/85 sm:text-base">
            VORKSY is a services and freelancing marketplace built to connect people who have
            ideas, projects, and business requirements with skilled professionals who can bring
            them to life.
          </p>
        </div>
        <TornEdgeDivider fillColor="#F7F4ED" />
      </section>

      <section className="mx-auto max-w-6xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
        {/* Mission & Vision */}
        <div className="grid gap-6 md:grid-cols-2">
          <article className="rounded-2xl border border-spatial-cyan/25 bg-vorksy-yellow p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">Our Mission</h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              To make professional services and project opportunities more accessible by connecting
              customers and skilled talent through a structured and trustworthy digital platform.
            </p>
          </article>

          <article className="rounded-2xl border border-spatial-cyan/25 bg-vorksy-lime p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">Our Vision</h2>
            <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
              To build a scalable ecosystem where creativity, technology, professional services, and
              opportunities come together.
            </p>
          </article>
        </div>

        {/* What We Do */}
        <div className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 sm:p-8">
          <h2 className="font-heading text-2xl font-black uppercase text-spatial-text">What We Do</h2>
          <p className="mt-2 text-sm leading-relaxed text-spatial-secondary">
            VORKSY focuses on three core service categories—<strong>Electrical Services</strong>,{" "}
            <strong>Media Production &amp; Photography</strong>, and{" "}
            <strong>IT, Software &amp; AI Solutions</strong>—with moderated project intake,
            structured working guidelines, and transparent 5% platform commission rules.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              "Customers register projects",
              "VORKSY reviews submissions",
              "Qualified freelancers connect",
              "Defined working guidelines",
              "Approved commission & payments",
            ].map((step, i) => (
              <div
                key={step}
                className="rounded-xl border border-spatial-cyan/25 bg-spatial-blue/55 p-3 text-xs font-bold text-spatial-text"
              >
                <span className="font-mono text-vorksy-orange">0{i + 1}.</span> {step}
              </div>
            ))}
          </div>
        </div>

        {/* Five-Member Leadership Team */}
        <div id="our-team" className="space-y-5">
          <div>
            <Badge className="border border-spatial-cyan/25 bg-vorksy-orange font-extrabold uppercase text-white">
              Leadership Team
            </Badge>
            <h2 className="mt-2 font-heading text-2xl font-black uppercase text-spatial-text sm:text-3xl">
              MEET THE PEOPLE BEHIND VORKSY.
            </h2>
            <p className="mt-1 text-xs text-spatial-secondary">
              Confirmed founder leadership and leadership seats awaiting final member details and
              official photographs.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {LEADERSHIP_TEAM.map((member) => (
              <article
                key={member.position}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-spatial-cyan/25 glass-panel-3d shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1"
              >
                <div>
                  {member.photoUrl ? (
                    <div className="relative aspect-[4/3] overflow-hidden border-b-2 border-spatial-cyan/30 glass-panel-3d">
                      <Image
                        src={member.photoUrl}
                        alt={`${member.name} — ${member.position}`}
                        width={480}
                        height={360}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-[4/3] flex-col items-center justify-center border-b-2 border-spatial-cyan/30 bg-spatial-blue/55 p-4 text-center">
                      <UserRound
                        className="h-14 w-14 text-spatial-muted"
                        aria-label={`${member.name} photo placeholder`}
                      />
                      <span className="mt-2 rounded border border-spatial-cyan/30 glass-panel-3d px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-spatial-secondary">
                        Official Photo Pending
                      </span>
                    </div>
                  )}
                  <div className="p-5">
                    <Badge
                      className={
                        member.confirmed
                          ? "border border-spatial-cyan/25 bg-vorksy-lime font-extrabold uppercase text-spatial-text"
                          : "border border-spatial-cyan/25 bg-vorksy-yellow font-bold uppercase text-spatial-text"
                      }
                    >
                      {member.confirmed ? "Confirmed Leadership" : "Placeholder"}
                    </Badge>
                    <h3 className="mt-2.5 font-heading text-lg font-black uppercase text-spatial-text">
                      {member.name}
                    </h3>
                    <p className="text-xs font-bold uppercase text-vorksy-orange">
                      {member.position}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-spatial-secondary">
                      {member.description}
                    </p>
                    {member.linkedinUrl && (
                      <div className="mt-4">
                        <a
                          href={member.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-spatial-cyan/25 bg-vorksy-yellow px-3 py-1.5 text-xs font-extrabold uppercase text-spatial-text transition-transform hover:-translate-y-0.5"
                        >
                          <Linkedin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>LinkedIn Profile</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href={APP_ROUTES.workingGuidelines}>Read Working Guidelines</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href={APP_ROUTES.commissionStructure}>View 5% Commission Structure</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
