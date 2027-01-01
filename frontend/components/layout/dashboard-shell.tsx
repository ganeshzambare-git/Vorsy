"use client";

import Link from "next/link";
import * as React from "react";
import { ArrowUpRight } from "lucide-react";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TornEdgeDivider } from "@/components/ui/torn-edge";
import { rehydrateSession } from "@/lib/apiclient";
import { APP_ROUTES } from "@/lib/routes";
import type { UserRole } from "@/types";

export interface DashboardShellProps {
  role: Exclude<UserRole, "public">;
  children: React.ReactNode;
}

const WORKSPACE_META: Record<
  Exclude<UserRole, "public">,
  { badge: string; title: string; subtitle: string; ctaLabel: string; ctaHref: string }
> = {
  client: {
    badge: "CLIENT WORKSPACE",
    title: "Manage Projects & Milestone Escrow",
    subtitle: "Submit moderated Electrical, Media, and IT briefs, review applicants, and track delivery.",
    ctaLabel: "New Project",
    ctaHref: APP_ROUTES.clientNewProject,
  },
  freelancer: {
    badge: "FREELANCER WORKSPACE",
    title: "Discover Briefs & Deliver Milestones",
    subtitle: "Browse specialization-matched projects, submit proposals, and track verified payouts.",
    ctaLabel: "Browse Projects",
    ctaHref: APP_ROUTES.projects,
  },
  admin: {
    badge: "ADMIN GOVERNANCE",
    title: "Moderation, RBAC & Financial Controls",
    subtitle: "Inspect project submissions, oversee disputes, and manage platform CMS & catalogs.",
    ctaLabel: "Approval Queue",
    ctaHref: APP_ROUTES.adminApprovals,
  },
};

export function DashboardShell({ role, children }: DashboardShellProps) {
  React.useEffect(() => {
    void rehydrateSession();
  }, []);

  const meta = WORKSPACE_META[role];

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-vorksy-cream text-black">
      <Header role={role} showSidebarToggle />
      <div className="flex flex-1">
        <Sidebar role={role} />
        <div className="flex min-w-0 flex-1 flex-col">
          <section className="bg-black text-white">
            <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="border-2 border-black bg-vorksy-lime px-2.5 py-0.5 text-[11px] font-black uppercase text-black">
                    {meta.badge}
                  </Badge>
                  <Badge className="border-2 border-black bg-vorksy-yellow px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-black">
                    10% Site or Project Referral Commission
                  </Badge>
                </div>
                <h2 className="font-heading text-xl font-black uppercase tracking-tight text-white sm:text-2xl">
                  {meta.title}
                </h2>
                <p className="max-w-2xl text-xs text-white/80 sm:text-sm">{meta.subtitle}</p>
              </div>
              <Button asChild size="sm" variant="default">
                <Link href={meta.ctaHref}>
                  <span>{meta.ctaLabel}</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
            <TornEdgeDivider fillColor="#F7F4ED" />
          </section>
          <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
      <Footer />
    </div>
  );
}
