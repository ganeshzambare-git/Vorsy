"use client";

import Link from "next/link";
import { Lock } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ClientFinanceView() {
  return (
    <div className="rounded-xl border border-border glass-panel-3d p-6 text-center shadow-sm">
      <Lock className="mx-auto h-8 w-8 text-brand-primary" aria-hidden="true" />
      <h2 className="mt-3 font-heading text-lg font-bold text-brand-primary">
        Financial Details Restricted
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Escrow and payment operations are restricted exclusively to authorized VORKSY administrators.
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link href="/client/dashboard">Return to Customer Dashboard</Link>
      </Button>
    </div>
  );
}
