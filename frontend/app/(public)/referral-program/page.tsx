import Link from "next/link";
import { ArrowRight, Briefcase, Gift, ShieldCheck, Sparkles, Users } from "lucide-react";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import { APP_ROUTES } from "@/lib/routes";

const REFERRAL_PATHS = [
  {
    title: "Customer Referrals",
    body: "Introduce homeowners, businesses, and startups looking for verified Electrical, Media Production, or AI & IT execution.",
    icon: Users,
  },
  {
    title: "Freelancer Referrals",
    body: "Invite skilled electricians, photographers, video editors, AI engineers, and full-stack developers to register.",
    icon: Sparkles,
  },
  {
    title: "Project Referrals",
    body: "Connect real commercial, media, or software requirements with VORKSY's moderated project pipeline.",
    icon: Briefcase,
  },
];

const REFERRAL_FAQS = [
  {
    q: "What is the referral reward amount?",
    a: "Reward Amount — Disclosed Soon. Official reward tiers and eligibility rules will be published by VORKSY administrators before the program activates.",
  },
  {
    q: "Can I claim or withdraw referral rewards right now?",
    a: "No. The referral rewards program is currently in COMING SOON announcement status. No payout claims or reward disbursements are active yet.",
  },
  {
    q: "How will referral eligibility work once launched?",
    a: "Eligibility, verification, and reward structures will be governed transparently by VORKSY's approved administrative policy.",
  },
];

export default function ReferralProgramPage() {
  return (
    <div className="flex min-h-screen flex-col bg-vorksy-cream text-black">
      <Header role="public" />
      <main className="flex-1">
        <section className="bg-black text-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
            <div className="flex flex-wrap items-center gap-3">
              <Badge className="border-2 border-black bg-vorksy-lime px-3 py-1 text-xs font-extrabold uppercase text-black">
                COMING SOON
              </Badge>
              <Badge className="border-2 border-black bg-vorksy-yellow px-3 py-1 text-xs font-extrabold uppercase text-black">
                REWARD AMOUNT — DISCLOSED SOON
              </Badge>
            </div>

            <h1 className="mt-5 max-w-4xl font-heading text-4xl font-black uppercase tracking-tight sm:text-5xl lg:text-6xl">
              YOUR NETWORK. <span className="text-vorksy-yellow">YOUR OPPORTUNITY.</span>
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">
              Help VORKSY connect with more customers, skilled professionals, and exciting projects.
              Introduce people to VORKSY and participate in our upcoming referral rewards program.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href={APP_ROUTES.register}>
                  <span>Register on VORKSY</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="accent" size="lg">
                <Link href={APP_ROUTES.becomeFreelancer}>Become a Freelancer</Link>
              </Button>
            </div>
          </div>
          <TornEdgeDivider fillColor="#F7F4ED" />
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-8 rounded-2xl border-2 border-black bg-vorksy-yellow p-6 shadow-brutal">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Gift className="mt-1 h-7 w-7 shrink-0 text-black" aria-hidden="true" />
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-black">
                    Program Status: Pre-Launch Announcement
                  </p>
                  <h2 className="mt-1 font-heading text-2xl font-black text-black">
                    REWARD AMOUNT — DISCLOSED SOON
                  </h2>
                  <p className="mt-1 text-sm text-black/85">
                    Referral rewards are configurable by VORKSY administrators and will only become
                    claimable after official activation and policy publication.
                  </p>
                </div>
              </div>
              <span className="rounded-lg border-2 border-black bg-vorksy-lime px-4 py-2 font-heading text-sm font-black uppercase text-black">
                COMING SOON
              </span>
            </div>
          </div>

          <h2 className="font-heading text-2xl font-black uppercase text-black sm:text-3xl">
            Who Can Participate &amp; How Referrals Work
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {REFERRAL_PATHS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border-2 border-black bg-white p-6 shadow-brutal"
                >
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-black bg-vorksy-lime text-black">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-heading text-lg font-extrabold text-black">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-700">{item.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="rounded-2xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-vorksy-orange" aria-hidden="true" />
              <h2 className="font-heading text-xl font-black uppercase text-black">
                Referral Program FAQ
              </h2>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {REFERRAL_FAQS.map((faq) => (
                <div
                  key={faq.q}
                  className="rounded-xl border border-black/15 bg-vorksy-cream p-4"
                >
                  <h3 className="font-heading text-sm font-bold text-black">{faq.q}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-700">{faq.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
