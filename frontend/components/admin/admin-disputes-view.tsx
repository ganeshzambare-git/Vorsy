"use client";

import * as React from "react";
import { Download, Scale, ShieldAlert } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import { majorToMinor } from "@/lib/validation/profiles";
import type { DisputeResponse } from "@/types/marketplace";

export function AdminDisputesView() {
  const { toast } = useToast();
  const [disputes, setDisputes] = React.useState<DisputeResponse[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [resolveTarget, setResolveTarget] = React.useState<DisputeResponse | null>(null);
  const [resolution, setResolution] = React.useState<
    "resolved_client" | "resolved_freelancer" | "resolved_split" | "closed"
  >("resolved_freelancer");
  const [resolutionNotes, setResolutionNotes] = React.useState("");
  const [splitClientInr, setSplitClientInr] = React.useState("0");
  const [splitFreelancerInr, setSplitFreelancerInr] = React.useState("0");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    marketplaceApi
      .adminListDisputes()
      .then((rows) => {
        if (!active) return;
        setDisputes(rows);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load disputes queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleOpenAttachment = async (attachmentId: string) => {
    try {
      const res = await marketplaceApi.getUploadDownload(attachmentId);
      window.open(res.download_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast({
        variant: "destructive",
        title: "File access blocked",
        description:
          err instanceof Error
            ? err.message
            : "Only clean malware-scanned evidence files can be downloaded.",
      });
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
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
      toast({ title: "Dispute resolved", description: `Resolution '${resolution}' committed.` });
      setResolveTarget(null);
      setResolutionNotes("");
      setReloadTick((t) => t + 1);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Resolution failed",
        description:
          err instanceof Error
            ? err.message
            : "Requires Finance/Support Manager RBAC and active 5-minute MFA step-up.",
      });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <Skeleton className="h-64 w-full" />;
  if (error) {
    return (
      <ErrorState
        title="Admin Disputes unavailable"
        message={error}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-brand-primary">
          Admin Disputes & Clean Evidence Console
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review 7-day clean-scanned dispute evidence and execute full refund, freelancer release, or
          split escrow decisions (5m MFA step-up required).
        </p>
      </div>

      {resolveTarget ? (
        <form
          onSubmit={handleResolve}
          className="space-y-3 rounded-lg border border-teal-300 glass-panel-3d p-5 shadow-md"
        >
          <h2 className="font-heading text-base font-bold text-brand-primary">
            Resolve Dispute ({resolveTarget.reason_code.replace(/_/g, " ")})
          </h2>
          <div>
            <Label htmlFor="admin-disp-res">Decision Outcome</Label>
            <select
              id="admin-disp-res"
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
              className="mt-1 w-full rounded-md border border-border glass-panel-3d px-3 py-2 text-sm"
            >
              <option value="resolved_freelancer">Award Freelancer (Release Payout)</option>
              <option value="resolved_client">Refund Client (Escrow Reversal)</option>
              <option value="resolved_split">Split Escrow Between Parties</option>
              <option value="closed">Close Without Financial Transfer</option>
            </select>
          </div>
          {resolution === "resolved_split" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="disp-split-c">Client Refund (INR)</Label>
                <Input
                  id="disp-split-c"
                  type="number"
                  min={0}
                  value={splitClientInr}
                  onChange={(e) => setSplitClientInr(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="disp-split-f">Freelancer Payout (INR)</Label>
                <Input
                  id="disp-split-f"
                  type="number"
                  min={0}
                  value={splitFreelancerInr}
                  onChange={(e) => setSplitFreelancerInr(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
          ) : null}
          <div>
            <Label htmlFor="admin-disp-notes">Audit Resolution Notes</Label>
            <Input
              id="admin-disp-notes"
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Document review findings and ledger decision rationale..."
              className="mt-1"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={busyId === resolveTarget.id}>
              {busyId === resolveTarget.id ? "Applying..." : "Commit Resolution"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setResolveTarget(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {disputes.length === 0 ? (
        <EmptyState title="No disputes filed" description="Active contract disputes appear here." />
      ) : (
        <div className="space-y-3">
          {disputes.map((d) => (
            <div
              key={d.id}
              className="space-y-3 rounded-lg border border-border glass-panel-3d p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span className="font-mono text-xs font-semibold uppercase text-brand-primary">
                    {d.reason_code.replace(/_/g, " ")}
                  </span>
                  <StatusBadge status={d.status} />
                </div>
                {d.evidence_deadline_at ? (
                  <span className="text-xs text-muted-foreground">
                    Evidence deadline: {new Date(d.evidence_deadline_at).toLocaleDateString()}
                  </span>
                ) : null}
              </div>

              <p className="text-sm text-brand-secondary">{d.description}</p>

              {d.evidence_attachments.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {d.evidence_attachments.map((att) => (
                    <Button
                      key={att.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleOpenAttachment(att.id)}
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      {att.original_filename} ({att.scan_status})
                    </Button>
                  ))}
                </div>
              ) : null}

              {["open", "under_review", "awaiting_evidence"].includes(d.status) ? (
                <Button type="button" size="sm" onClick={() => setResolveTarget(d)}>
                  <Scale className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Resolve Dispute
                </Button>
              ) : d.resolution_notes ? (
                <p className="text-xs text-muted-foreground">Resolution: {d.resolution_notes}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
