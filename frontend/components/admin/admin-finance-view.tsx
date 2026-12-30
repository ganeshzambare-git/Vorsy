"use client";

import * as React from "react";
import { CheckCircle2, Landmark, Scale, ShieldAlert, Wallet } from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import { formatMinorToInr, majorToMinor } from "@/lib/validation/profiles";
import type { DisputeResponse, FinanceSummaryResponse } from "@/types/marketplace";

export function AdminFinanceView() {
  const { toast } = useToast();
  const [summary, setSummary] = React.useState<FinanceSummaryResponse | null>(null);
  const [disputes, setDisputes] = React.useState<DisputeResponse[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [resolveTarget, setResolveTarget] = React.useState<DisputeResponse | null>(null);
  const [resolution, setResolution] = React.useState<
    "resolved_client" | "resolved_freelancer" | "resolved_split" | "closed"
  >("resolved_freelancer");
  const [resolutionNotes, setResolutionNotes] = React.useState("");
  const [splitClientInr, setSplitClientInr] = React.useState("0");
  const [splitFreelancerInr, setSplitFreelancerInr] = React.useState("0");

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [sumRes, dispRes] = await Promise.all([
          marketplaceApi.getAdminFinanceSummary(),
          marketplaceApi.adminListDisputes(),
        ]);
        if (!active) return;
        setSummary(sumRes);
        setDisputes(dispRes);
        setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load admin finance summary.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleSettlePayout = async (payoutId: string) => {
    setBusyId(payoutId);
    try {
      await marketplaceApi.adminSettlePayout(payoutId);
      toast({ title: "Payout settled", description: "Ledger updated with TDS and payable balance." });
      setReloadTick((t) => t + 1);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Settlement blocked",
        description:
          err instanceof Error
            ? err.message
            : "Requires Finance Manager role and valid 5-minute MFA step-up.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    if (resolutionNotes.trim().length < 10) {
      toast({
        variant: "destructive",
        title: "Resolution notes required",
        description: "Provide at least 10 characters documenting the resolution.",
      });
      return;
    }
    setBusyId(resolveTarget.id);
    try {
      await marketplaceApi.adminResolveDispute(resolveTarget.id, {
        resolution,
        resolution_notes: resolutionNotes.trim(),
        ...(resolution === "resolved_split"
          ? {
              split_client_minor: majorToMinor(splitClientInr),
              split_freelancer_minor: majorToMinor(splitFreelancerInr),
            }
          : {}),
      });
      toast({ title: "Dispute resolved", description: `Outcome: ${resolution}` });
      setResolveTarget(null);
      setResolutionNotes("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Could not resolve dispute",
        description: err instanceof Error ? err.message : "Ensure 5-minute MFA step-up is active.",
      });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (error || !summary) {
    return (
      <ErrorState
        title="Admin Finance unavailable"
        message={error ?? "Requires finance:manage or support:manage permission."}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">
            Financial Operations, Reconciliation & Disputes
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Settle queued freelancer payouts, audit double-entry invariants, and resolve escrow
            disputes (5-minute MFA step-up enforced server-side).
          </p>
        </div>
        <div className="rounded-md border border-border glass-panel-3d px-4 py-2 text-right shadow-sm">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Ledger Integrity
          </p>
          <p className="font-mono text-sm font-bold text-brand-teal">
            {summary.ledger_balanced ? "BALANCED (DEBITS == CREDITS)" : "IMBALANCE DETECTED"}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Escrow Held"
          value={formatMinorToInr(summary.escrow_held_minor, "INR")}
          icon={<Landmark className="h-4 w-4" />}
        />
        <MetricCard
          label="Platform Revenue"
          value={formatMinorToInr(summary.platform_revenue_minor, "INR")}
          icon={<Wallet className="h-4 w-4" />}
        />
        <MetricCard
          label="GST & TDS Payable"
          value={formatMinorToInr(summary.tax_payable_minor, "INR")}
          icon={<Scale className="h-4 w-4" />}
        />
        <MetricCard
          label="Queued Payouts"
          value={String(summary.queued_payouts_count)}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Open Disputes"
          value={String(summary.open_disputes_count)}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </div>

      {resolveTarget ? (
        <form
          onSubmit={handleResolveDispute}
          className="space-y-4 rounded-lg border-2 border-brand-teal glass-panel-3d p-5 shadow-md"
        >
          <h2 className="font-heading text-lg font-semibold text-brand-primary">
            Resolve Dispute ({resolveTarget.reason_code})
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="admin-dispute-outcome">Outcome</Label>
              <select
                id="admin-dispute-outcome"
                value={resolution}
                onChange={(e) =>
                  setResolution(
                    e.target.value as
                      | "resolved_client"
                      | "resolved_freelancer"
                      | "resolved_split"
                      | "closed",
                  )
                }
                className="mt-1 h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm"
              >
                <option value="resolved_freelancer">Release Escrow to Freelancer</option>
                <option value="resolved_client">Refund Client</option>
                <option value="resolved_split">Custom Split (Client + Freelancer)</option>
                <option value="closed">Close Without Transfer</option>
              </select>
            </div>
            {resolution === "resolved_split" ? (
              <>
                <div>
                  <Label htmlFor="split-client-inr">Client Refund (INR)</Label>
                  <Input
                    id="split-client-inr"
                    type="number"
                    min={0}
                    value={splitClientInr}
                    onChange={(e) => setSplitClientInr(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="split-freelancer-inr">Freelancer Release (INR)</Label>
                  <Input
                    id="split-freelancer-inr"
                    type="number"
                    min={0}
                    value={splitFreelancerInr}
                    onChange={(e) => setSplitFreelancerInr(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </>
            ) : null}
          </div>

          <div>
            <Label htmlFor="admin-dispute-notes">Mandatory Resolution Audit Notes</Label>
            <Input
              id="admin-dispute-notes"
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Document evidence review and settlement rationale..."
              className="mt-1"
            />
          </div>

          <div className="flex gap-2">
            <Button type="submit" disabled={busyId === resolveTarget.id}>
              Confirm Resolution
            </Button>
            <Button type="button" variant="outline" onClick={() => setResolveTarget(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      <Tabs defaultValue="payouts">
        <TabsList>
          <TabsTrigger value="payouts">Payouts ({summary.recent_payouts.length})</TabsTrigger>
          <TabsTrigger value="disputes">Disputes ({disputes.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments ({summary.recent_payments.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="payouts" className="space-y-3">
          {summary.recent_payouts.length === 0 ? (
            <EmptyState title="No payouts recorded" description="Approved funded milestones appear here." />
          ) : (
            summary.recent_payouts.map((pout) => (
              <div
                key={pout.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border glass-panel-3d p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-primary">
                      Payout {pout.id.slice(0, 8)}
                    </span>
                    <StatusBadge status={pout.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Net: {formatMinorToInr(pout.net_payout_minor, pout.currency_code)} · TDS:{" "}
                    {formatMinorToInr(pout.withholding_tax_minor, pout.currency_code)}
                  </p>
                </div>
                {pout.status === "queued" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="teal"
                    disabled={busyId === pout.id}
                    onClick={() => void handleSettlePayout(pout.id)}
                  >
                    {busyId === pout.id ? "Settling..." : "Settle Payout"}
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="disputes" className="space-y-3">
          {disputes.length === 0 ? (
            <EmptyState title="No disputes" description="Disputed contracts appear here." />
          ) : (
            disputes.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border glass-panel-3d p-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold uppercase text-brand-primary">
                      {d.reason_code.replace(/_/g, " ")}
                    </span>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="text-sm text-brand-secondary">{d.description}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Evidence files: {d.evidence_attachments.length}
                  </p>
                </div>
                {d.status === "open" || d.status === "awaiting_evidence" || d.status === "under_review" ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setResolveTarget(d)}
                  >
                    Resolve Dispute
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="payments" className="space-y-3">
          {summary.recent_payments.length === 0 ? (
            <EmptyState title="No payments yet" description="Escrow captures appear here." />
          ) : (
            summary.recent_payments.map((pay) => (
              <div
                key={pay.id}
                className="flex items-center justify-between rounded-lg border border-border glass-panel-3d p-4 shadow-sm"
              >
                <div>
                  <span className="font-mono text-xs font-semibold text-brand-primary">
                    {pay.gateway_order_id ?? pay.id.slice(0, 8)}
                  </span>
                  <div className="mt-1">
                    <StatusBadge status={pay.status} />
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-brand-primary">
                  {formatMinorToInr(pay.gross_amount_minor, pay.currency_code)}
                </span>
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
