"use client";

import Link from "next/link";
import { Lock } from "lucide-react";

import { Button } from "@/components/ui/button";

export function FreelancerEarningsView() {
  return (
    <div className="rounded-xl border border-border glass-panel-3d p-6 text-center shadow-sm">
      <Lock className="mx-auto h-8 w-8 text-brand-primary" aria-hidden="true" />
      <h2 className="mt-3 font-heading text-lg font-bold text-brand-primary">
        Financial Details Restricted
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Financial records and payouts are managed exclusively by authorized VORKSY administrators.
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link href="/freelancer/dashboard">Return to Worker Dashboard</Link>
      </Button>
    </div>
  );
}
