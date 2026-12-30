"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, FolderCheck, Shield } from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import type { AdminOverviewResponse } from "@/types/marketplace";

export function AdminOverviewView() {
  const [overview, setOverview] = React.useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<{ message: string; stepUpRequired: boolean } | null>(null);

  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await marketplaceApi.getAdminOverview();
        if (!active) return;
        setOverview(res);
        setError(null);
      } catch (err) {
        if (!active) return;
        const stepUp =
          err instanceof ApiClientError &&
          (err.code === "MFA_STEP_UP_REQUIRED" || err.status === 403);
        setError({
          message: err instanceof Error ? err.message : "Failed to load admin overview.",
          stepUpRequired: stepUp,
        });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <ErrorState
          title={error.stepUpRequired ? "Admin authorization / MFA required" : "Unable to load overview"}
          message={error.message}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadTick((t) => t + 1);
          }}
        />
        {error.stepUpRequired ? (
          <div className="flex justify-center">
            <Button asChild variant="teal">
              <Link href="/admin/mfa-verify">Verify Admin MFA</Link>
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  const counts = overview?.counts_by_status ?? {};
  const items = overview?.oldest_pending_projects ?? [];
  const slaBreached = overview?.sla_breached_count ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">
            Admin Operations Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time moderation SLA health, quarantine scan readiness, and approval queue summary.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/approvals">Open Full Approval Queue</Link>
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Pending Review"
          value={String(counts.UNDER_REVIEW ?? 0)}
          icon={<FolderCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Changes Requested"
          value={String(counts.CHANGES_REQUESTED ?? 0)}
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Published"
          value={String(counts.PUBLISHED ?? 0)}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Rejected"
          value={String(counts.REJECTED ?? 0)}
          icon={<Shield className="h-4 w-4" />}
        />
        <MetricCard
          label="SLA Alerts (>24h)"
          value={String(slaBreached)}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </div>

      <div className="rounded-lg border border-border glass-panel-3d p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-base font-semibold text-brand-primary">
            Oldest Projects Awaiting Review
          </h2>
          <Link href="/admin/approvals" className="text-xs font-medium text-brand-teal hover:underline">
            View all
          </Link>
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="Approval queue is clear"
            description="No submitted projects are currently waiting in UNDER_REVIEW."
          />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-primary">
                      {item.project_ref}
                    </span>
                    <StatusBadge status={item.lifecycle_status} />
                    {item.sla_breached ? (
                      <span className="rounded bg-destructive/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-destructive">
                        SLA {item.sla_hours_elapsed}h
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm font-medium text-brand-primary">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.client_name} · {item.category_name} ·{" "}
                    {item.all_attachments_clean
                      ? `${item.attachment_count} attachment(s) scan clean`
                      : "Pending/unsafe attachments"}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/admin/projects/${item.id}`}>Inspect & Moderate</Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
