import Link from "next/link";
import { Camera, Cpu, Gift, Zap } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import { APP_ROUTES } from "@/lib/routes";

const COMMISSION_CARDS = [
  {
    title: "CARD 1 — ELECTRICAL PROJECTS",
    category: "Electrical Services",
    rate: "5%",
    icon: Zap,
    bg: "glass-panel-3d",
    description:
      "Applies to eligible approved electrical projects, including residential, commercial, and industrial work, according to the applicable fee policy.",
  },
  {
    title: "CARD 2 — MEDIA PRODUCTION PROJECTS",
    category: "Photography and Media Production",
    rate: "5%",
    icon: Camera,
    bg: "bg-vorksy-yellow",
    description:
      "Applies to eligible projects involving photography, videography, video editing, advertising, and media production.",
  },
  {
    title: "CARD 3 — IT AND AI PROJECTS",
    category: "IT, Software and AI Solutions",
    rate: "5%",
    icon: Cpu,
    bg: "bg-vorksy-lime",
    description:
      "Applies to eligible projects involving websites, applications, CRM, ERP, enterprise software, AI development, and automation.",
  },
] as const;

export default function CommissionStructurePage() {
  return (
    <div className="-mx-4 -my-8 bg-spatial-blue/55 text-spatial-text backdrop-blur-sm sm:-mx-6 lg:-mx-8">
      <section className="bg-spatial-navy/45 text-spatial-text backdrop-blur-[2px]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <Badge className="border border-spatial-cyan/25 bg-vorksy-yellow font-extrabold uppercase text-spatial-text">
            Commission Structure &amp; Breakdown
          </Badge>
          <h1 className="mt-4 max-w-4xl font-heading text-3xl font-black uppercase tracking-tight sm:text-5xl">
            A CLEAR 5% PLATFORM COMMISSION.{" "}
            <span className="text-vorksy-lime">ACROSS ALL THREE SERVICE CATEGORIES.</span>
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-white/85 sm:text-base">
            VORKSY applies a 5% platform commission to eligible projects across Electrical Services,
            Media Production, and IT &amp; AI Solutions, according to the approved platform fee
            policy (`platform_fee_bps = 500`).
          </p>
        </div>
        <TornEdgeDivider fillColor="#F7F4ED" />
      </section>

      <section className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
        {/* 6.1 Three Equal Cards */}
        <div className="grid gap-6 md:grid-cols-3">
          {COMMISSION_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.title}
                className={`flex flex-col justify-between rounded-2xl border border-spatial-cyan/25 p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 ${card.bg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-spatial-cyan/25 bg-spatial-navy/45 text-spatial-text backdrop-blur-[2px]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-heading text-4xl font-black text-vorksy-orange">
                      {card.rate}
                    </span>
                  </div>
                  <p className="mt-3 font-mono text-[11px] font-bold uppercase text-spatial-text/75">
                    {card.title}
                  </p>
                  <h2 className="mt-1 font-heading text-xl font-black uppercase text-spatial-text">
                    {card.category}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-spatial-text/85 sm:text-sm">
                    {card.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        {/* 6.2 & 6.3 Calculation Example & Formula */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-spatial-cyan/25 glass-panel-3d p-6 shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 lg:col-span-7">
            <h2 className="font-heading text-xl font-black uppercase text-spatial-text">
              6.2 Illustrative Commission Calculation (₹10,000 Example)
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-spatial-secondary sm:text-sm">
              For a hypothetical eligible project value of ₹10,000,{" "}
              <strong>5% of ₹10,000 = ₹500</strong>. Here, ₹500 represents the platform
              commission amount itself—not necessarily the final customer charge or freelancer
              deduction, as applicable taxes (such as GST/TDS metadata) and payment gateway charges
              are governed separately by the backend fee engine.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-spatial-cyan/30 bg-spatial-blue/55">
                    <th className="p-3 font-heading font-black uppercase">Service Category</th>
                    <th className="p-3 text-right font-heading font-black uppercase">
                      Example Value
                    </th>
                    <th className="p-3 text-right font-heading font-black uppercase">
                      5% Commission
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-spatial-cyan/20">
                    <td className="p-3 font-semibold">Electrical</td>
                    <td className="p-3 text-right font-mono">₹10,000</td>
                    <td className="p-3 text-right font-mono font-bold text-vorksy-orange">₹500</td>
                  </tr>
                  <tr className="border-b border-spatial-cyan/20">
                    <td className="p-3 font-semibold">Media Production</td>
                    <td className="p-3 text-right font-mono">₹10,000</td>
                    <td className="p-3 text-right font-mono font-bold text-vorksy-orange">₹500</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold">IT &amp; AI</td>
                    <td className="p-3 text-right font-mono">₹10,000</td>
                    <td className="p-3 text-right font-mono font-bold text-vorksy-orange">₹500</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-spatial-cyan/25 bg-black p-6 text-white shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 lg:col-span-5">
            <div>
              <Badge className="border border-spatial-cyan/25 bg-vorksy-lime font-extrabold uppercase text-spatial-text">
                6.3 Authoritative Backend Formula
              </Badge>
              <p className="mt-4 rounded-xl border border-white/20 bg-spatial-surface/80 p-4 font-mono text-xs text-vorksy-yellow sm:text-sm">
                Platform Commission = Eligible Commissionable Project Amount × 0.05
              </p>
              <ul className="mt-4 list-disc space-y-1.5 pl-4 text-xs text-white/85">
                <li>Calculated in backend `FeeCalculatorService` using `Decimal` arithmetic (`ROUND_HALF_UP`).</li>
                <li>Applied on eligible commissionable milestone amounts—not on excluded taxes or refunds.</li>
                <li>Milestone payments are tracked individually in the immutable double-entry ledger.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* 6.4 Referral Commission & Rewards (Separate from 5% Platform Commission) */}
        <div className="rounded-2xl border border-spatial-cyan/25 bg-vorksy-orange p-6 text-white shadow-[0_14px_34px_-10px_rgba(2,8,23,0.75)] transition-transform duration-300 hover:-translate-y-1 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Gift className="h-6 w-6 text-vorksy-yellow" aria-hidden="true" />
              <Badge className="border border-spatial-cyan/25 bg-vorksy-yellow font-extrabold uppercase text-spatial-text">
                REFERRAL REWARD AMOUNT — DISCLOSED SOON
              </Badge>
            </div>
            <Badge className="border border-spatial-cyan/25 bg-vorksy-lime font-extrabold uppercase text-spatial-text">
              COMING SOON
            </Badge>
          </div>
          <h2 className="mt-4 font-heading text-2xl font-black uppercase sm:text-3xl">
            REFER PROJECTS. HELP VORKSY GROW. EARN REWARDS.
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/95">
            Referral participation covers all three service categories: <strong>Electrical
            projects</strong>, <strong>Media Production projects</strong>, and{" "}
            <strong>IT &amp; AI projects</strong>. VORKSY&apos;s 5% platform commission is separate
            from any upcoming referral reward—qualification rules and final reward amounts will be
            officially announced before program activation.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild variant="secondary">
              <Link href={APP_ROUTES.referralProgram}>Explore Referral Program</Link>
            </Button>
            <Button asChild variant="yellow">
              <Link href={APP_ROUTES.servicesHub}>Browse All 3 Services</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
