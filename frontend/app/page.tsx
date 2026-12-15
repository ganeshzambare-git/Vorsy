import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Wallet } from "lucide-react";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const WORKFLOW_PILLARS = [
  {
    title: "Moderated Multi-Service Marketplace",
    description:
      "Clients publish projects across technical, creative, and local-service categories with admin moderation.",
    icon: ShieldCheck,
  },
  {
    title: "Milestone-Protected Escrow",
    description:
      "Contracts break work into funded milestones with auditable submissions, reviews, and platform-managed payouts.",
    icon: Wallet,
  },
  {
    title: "Controlled Contact Visibility",
    description:
      "Phone and email remain protected behind explicit approval workflows and immutable access logs.",
    icon: Lock,
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-surface">
      <Header role="public" />
      <main className="flex-1">
        <section className="bg-brand-primary px-4 py-20 text-white sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Badge variant="info" className="border-brand-accent/50 bg-brand-secondary text-brand-accent">
              Phase 1 Foundation · India-First, Globally Ready
            </Badge>
            <h1 className="mt-5 max-w-3xl font-heading text-4xl font-bold tracking-tight sm:text-5xl">
              Hire verified freelancers and manage milestone contracts with built-in trust.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-white/80 sm:text-lg">
              VORKSY brings multi-service project publishing, structured proposals, escrow-backed
              milestones, and privacy-first contact controls into one secure marketplace.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="accent" size="lg">
                <Link href="/projects">
                  Browse Open Projects
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="border-white/30 bg-transparent text-white hover:bg-brand-secondary hover:text-white"
              >
                <Link href="/services">Explore Categories</Link>
              </Button>
            </div>
          </div>
        </section>

        <section id="workflow" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            {WORKFLOW_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="rounded-lg border border-border bg-white p-6 shadow-sm"
                >
                  <div className="mb-4 inline-flex rounded-md bg-brand-surface p-2.5 text-brand-teal">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="font-heading text-lg font-semibold text-brand-primary">
                    {pillar.title}
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">{pillar.description}</p>
                </article>
              );
            })}
          </div>

          <div className="mt-10 rounded-lg border border-border bg-white p-6 shadow-sm">
            <h2 className="font-heading text-lg font-semibold text-brand-primary">
              Role Workspaces
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Dedicated shells for Clients, Freelancers, and Administrators—guarded by server-side
              RBAC and per-request CSP nonces.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button asChild variant="outline" size="sm">
                <Link href="/client">
                  <CheckCircle2 className="h-4 w-4 text-brand-teal" aria-hidden="true" />
                  Client Dashboard
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/freelancer">
                  <CheckCircle2 className="h-4 w-4 text-brand-teal" aria-hidden="true" />
                  Freelancer Dashboard
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/admin">
                  <CheckCircle2 className="h-4 w-4 text-brand-teal" aria-hidden="true" />
                  Admin Moderation
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
