import Link from "next/link";
import { AlertTriangle, Camera, CheckCircle2, Cpu, Zap } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import { APP_ROUTES } from "@/lib/routes";

export default function WorkingGuidelinesPage() {
  return (
    <div className="-mx-4 -my-8 bg-vorksy-cream text-black sm:-mx-6 lg:-mx-8">
      <section className="bg-black text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <Badge className="border-2 border-black bg-vorksy-lime font-extrabold uppercase text-black">
            Working Guidelines
          </Badge>
          <h1 className="mt-4 max-w-4xl font-heading text-3xl font-black uppercase tracking-tight sm:text-5xl">
            HOW WE WORK. <span className="text-vorksy-yellow">HOW WE GROW.</span> HOW WE DELIVER.
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/85 sm:text-base">
            VORKSY brings customers and skilled professionals together through a structured project
            workflow. Our working guidelines explain the responsibilities, expectations, and
            standards that help every project move forward professionally.
          </p>
        </div>
        <TornEdgeDivider fillColor="#F7F4ED" />
      </section>

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6 lg:px-8">
        {/* 5.1 & 5.2 Customer & Freelancer Guidelines */}
        <div className="grid gap-6 md:grid-cols-2">
          <article className="rounded-2xl border-2 border-black bg-white p-6 shadow-brutal">
            <h2 className="font-heading text-xl font-black uppercase text-black">
              5.1 Customer Working Guidelines
            </h2>
            <ul className="mt-4 space-y-2 text-xs text-neutral-800 sm:text-sm">
              {[
                "Submit accurate project information and select the correct service category.",
                "Provide clear requirements, reference documents, and accurate site/location details for physical work.",
                "Provide accurate contact details and review project estimates and applicable fees.",
                "Respond to clarification requests, follow agreed milestones, and confirm completion cleanly.",
                "Respect freelancer time and raise any disputes through the platform dispute workflow.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-vorksy-orange" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="rounded-2xl border-2 border-black bg-vorksy-yellow p-6 text-black shadow-brutal">
            <h2 className="font-heading text-xl font-black uppercase text-black">
              5.2 Freelancer Working Guidelines
            </h2>
            <ul className="mt-4 space-y-2 text-xs text-black/90 sm:text-sm">
              {[
                "Register with accurate identity details and select your true specialization.",
                "Maintain a genuine profile, accurate skills, and authentic portfolio items.",
                "Apply only to suitable projects after reviewing full requirements.",
                "Communicate professionally, follow agreed timelines, and report blockers early.",
                "Maintain strict confidentiality—never share customer files without authorization.",
                "Submit genuine work following all applicable quality and safety standards.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-black" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>

        {/* 5.3, 5.4, 5.5 Service-Specific Guidelines */}
        <div className="grid gap-6 lg:grid-cols-3">
          <article className="rounded-2xl border-2 border-black bg-white p-6 shadow-brutal">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black bg-vorksy-orange text-white">
              <Zap className="h-5 w-5" />
            </div>
            <h2 className="mt-3 font-heading text-lg font-black uppercase">
              5.3 Electrical Project Guidelines
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-700">
              Covers Residential, Commercial, and Industrial electrical projects. Requires site
              address, scale, point counts, site photos, and technical drawings.
            </p>
            <div className="mt-3 rounded-xl border-2 border-black bg-vorksy-cream p-3 text-xs font-semibold text-black">
              <div className="flex items-center gap-1.5 text-vorksy-orange">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Mandatory Safety Rules</span>
              </div>
              <p className="mt-1 font-normal text-neutral-800">
                Work must be performed only by qualified, authorized professionals following safety
                regulations and site approvals. Customers must never attempt hazardous electrical
                work themselves.
              </p>
            </div>
          </article>

          <article className="rounded-2xl border-2 border-black bg-white p-6 shadow-brutal">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black bg-vorksy-lime text-black">
              <Camera className="h-5 w-5" />
            </div>
            <h2 className="mt-3 font-heading text-lg font-black uppercase">
              5.4 Media Production Guidelines
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-700">
              Covers Photography, Videography, Video Editing, Advertising, Brand Content, Product
              Photography, and Event Media.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-neutral-800">
              <li>Requires clear creative briefs, deliverables, aspect ratios, and timelines.</li>
              <li>Agreed revision limits and final delivery formats must be defined upfront.</li>
              <li>Never publish customer media or identifiable people without explicit permission.</li>
            </ul>
          </article>

          <article className="rounded-2xl border-2 border-black bg-white p-6 shadow-brutal">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black bg-black text-vorksy-lime">
              <Cpu className="h-5 w-5" />
            </div>
            <h2 className="mt-3 font-heading text-lg font-black uppercase">
              5.5 IT &amp; AI Project Guidelines
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-700">
              Covers Websites, Apps, CRM/ERP, Custom Software, AI Applications, AI Automation,
              Machine Learning, Generative AI, and Enterprise Systems.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-neutral-800">
              <li>Requires defined scope, security/testing expectations, documentation, and handover.</li>
              <li>Freelancers must never access unauthorized systems, datasets, or credentials.</li>
            </ul>
          </article>
        </div>

        {/* 5.6, 5.7, 5.8 Communication, Quality & Disputes */}
        <div className="grid gap-6 md:grid-cols-3">
          <article className="rounded-2xl border-2 border-black bg-white p-5 shadow-brutal">
            <h2 className="font-heading text-base font-black uppercase">
              5.6 Project Communication
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-700">
              Use authorized project communication channels, document scope changes in writing
              before execution, and escalate blockers promptly to VORKSY support.
            </p>
          </article>
          <article className="rounded-2xl border-2 border-black bg-white p-5 shadow-brutal">
            <h2 className="font-heading text-base font-black uppercase">5.7 Quality Standards</h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-700">
              All participants are expected to uphold accuracy, reliability, technical quality,
              confidentiality, timely milestone reporting, and respectful professional conduct.
            </p>
          </article>
          <article className="rounded-2xl border-2 border-black bg-white p-5 shadow-brutal">
            <h2 className="font-heading text-base font-black uppercase">
              5.8 Cancellations &amp; Disputes
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-neutral-700">
              Scope disagreements, missed deadlines, or quality concerns may be escalated via the
              dispute console with supporting evidence for admin review. Outcomes depend on
              submitted evidence and platform policy—no automatic refunds are guaranteed.
            </p>
          </article>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href={APP_ROUTES.commissionStructure}>View 10% Commission Structure</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href={APP_ROUTES.privacyPolicy}>Read Privacy &amp; Policies</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
