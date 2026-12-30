"use client";

import * as React from "react";
import Link from "next/link";
import { Award, CheckCircle2, FileText, MapPin, Star, XCircle } from "lucide-react";

import { StaffingCapacityCard } from "@/components/cards/marketplace-cards";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import type { ApplicationResponse, ClientProjectApplicantsResponse } from "@/types/marketplace";

export function ClientApplicantsView({ projectId }: { projectId: string }) {
  const { toast } = useToast();
  const [data, setData] = React.useState<ClientProjectApplicantsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [busyAppId, setBusyAppId] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");

  const [acceptTarget, setAcceptTarget] = React.useState<ApplicationResponse | null>(null);
  const [termsNotes, setTermsNotes] = React.useState("");
  const [rejectTarget, setRejectTarget] = React.useState<ApplicationResponse | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [reloadTick, setReloadTick] = React.useState(0);

  const reloadApplicants = React.useCallback(async () => {
    const res = await marketplaceApi.listClientProjectApplicants(projectId);
    setData(res);
    setError(null);
  }, [projectId]);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await marketplaceApi.listClientProjectApplicants(projectId);
        if (!active) return;
        setData(res);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load project applicants.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [projectId, reloadTick]);

  const handleShortlist = async (appId: string) => {
    setBusyAppId(appId);
    try {
      await marketplaceApi.shortlistApplicant(appId);
      toast({
        title: "Applicant shortlisted",
        description: "Application moved to shortlisted review state.",
      });
      await reloadApplicants();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Could not shortlist",
        description: err instanceof Error ? err.message : "Action failed.",
      });
    } finally {
      setBusyAppId(null);
    }
  };

  const handleConfirmAccept = async () => {
    if (!acceptTarget || !data) return;
    setBusyAppId(acceptTarget.id);
    try {
      const decision = await marketplaceApi.acceptApplicant(acceptTarget.id, {
        terms_notes: termsNotes.trim() || null,
        expected_project_version: data.project_version,
      });
      toast({
        title: "Contract frozen & freelancer hired",
        description: decision.contract
          ? `Contract ${decision.contract.contract_number} created (${decision.filled_workers}/${decision.required_workers} workers filled).`
          : "Freelancer hired.",
      });
      setAcceptTarget(null);
      setTermsNotes("");
      await reloadApplicants();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Hiring conflict or error",
        description: err instanceof Error ? err.message : "Could not accept applicant.",
      });
    } finally {
      setBusyAppId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    setBusyAppId(rejectTarget.id);
    try {
      await marketplaceApi.rejectApplicant(rejectTarget.id, {
        reason: rejectReason.trim() || null,
      });
      toast({
        title: "Application rejected",
        description: "The freelancer application has been marked rejected.",
      });
      setRejectTarget(null);
      setRejectReason("");
      await reloadApplicants();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Could not reject applicant",
        description: err instanceof Error ? err.message : "Action failed.",
      });
    } finally {
      setBusyAppId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load applicants"
        message={error ?? "Only the owning client can review project applicants."}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  const filteredItems =
    statusFilter === "ALL"
      ? data.items
      : data.items.filter((item) => item.status === statusFilter);

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/client/dashboard" },
          { label: data.project_ref },
          { label: "Applicants & Hiring" },
        ]}
      />

      <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-brand-teal">
                {data.project_ref}
              </span>
              <StatusBadge status={data.staffing_status} />
            </div>
            <h1 className="mt-1 font-heading text-2xl font-bold text-brand-primary">
              {data.project_title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Compare applicant quotes, skills, and timelines. Accepting an applicant locks the
              project worker slot and creates an immutable contract + milestones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <StaffingCapacityCard
              filled={data.filled_workers}
              required={data.required_workers}
              available={data.available_workers}
              unitLabel="hired"
              className="w-64"
            />
            {data.filled_workers > 0 ? (
              <Button asChild variant="teal" className="rounded-full">
                <Link href={`/client/projects/${data.project_id}/execution`}>
                  <FileText className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Execution &amp; Milestones
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter applicants by status">
        {["ALL", "submitted", "shortlisted", "accepted", "rejected"].map((key) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={statusFilter === key ? "default" : "outline"}
            onClick={() => setStatusFilter(key)}
          >
            {key === "ALL" ? `All (${data.items.length})` : key.toUpperCase()}
          </Button>
        ))}
      </div>

      {acceptTarget ? (
        <div
          role="dialog"
          aria-label="Confirm hire and freeze contract"
          className="space-y-3 rounded-lg border-2 border-brand-teal glass-panel-3d p-5 shadow-md"
        >
          <h2 className="font-heading text-lg font-semibold text-brand-primary">
            Hire {acceptTarget.freelancer_name} & Create Immutable Contract
          </h2>
          <p className="text-sm text-muted-foreground">
            Estimated timeline: {acceptTarget.estimated_days} days. Once accepted, assignment
            terms are recorded and locked cleanly.
          </p>
          <div>
            <Label htmlFor="contract-terms-notes">Additional Contract Notes (optional)</Label>
            <Input
              id="contract-terms-notes"
              value={termsNotes}
              onChange={(e) => setTermsNotes(e.target.value)}
              placeholder="e.g., Site safety induction and PPE required on arrival"
              className="mt-1"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busyAppId === acceptTarget.id}
              onClick={() => void handleConfirmAccept()}
            >
              {busyAppId === acceptTarget.id ? "Finalizing Contract..." : "Confirm Hire & Freeze Contract"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAcceptTarget(null);
                setTermsNotes("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {rejectTarget ? (
        <div
          role="dialog"
          aria-label="Confirm applicant rejection"
          className="space-y-3 rounded-lg border border-red-300 glass-panel-3d p-5 shadow-md"
        >
          <h2 className="font-heading text-lg font-semibold text-brand-primary">
            Reject {rejectTarget.freelancer_name}
          </h2>
          <div>
            <Label htmlFor="reject-reason-input">Rejection Reason (optional)</Label>
            <Input
              id="reject-reason-input"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Selected a contractor closer to site PIN code"
              className="mt-1"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={busyAppId === rejectTarget.id}
              onClick={() => void handleConfirmReject()}
            >
              {busyAppId === rejectTarget.id ? "Updating..." : "Confirm Rejection"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRejectTarget(null);
                setRejectReason("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {filteredItems.length === 0 ? (
        <EmptyState
          title="No applicants in this filter"
          description="Qualified freelancer proposals will appear here once submitted against your published brief."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredItems.map((app) => {
            const canHire =
              data.available_workers > 0 &&
              (app.status === "submitted" || app.status === "shortlisted");
            const canDecide = app.status === "submitted" || app.status === "shortlisted";

            return (
              <article
                key={app.id}
                className="flex flex-col justify-between rounded-lg border border-border glass-panel-3d p-5 shadow-sm"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-lg font-semibold text-brand-primary">
                        {app.freelancer_name}
                      </h2>
                      <p className="text-sm text-brand-secondary">{app.freelancer_headline}</p>
                    </div>
                    <StatusBadge status={app.status} />
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                      {app.freelancer_city ?? "Location flexible"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                      {app.freelancer_experience_years} yrs exp
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                      Rating {app.freelancer_rating}
                    </span>
                  </div>

                  {app.freelancer_skills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {app.freelancer_skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-full border border-border bg-brand-surface px-2 py-0.5 text-[11px] text-brand-primary"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="rounded-md border border-border bg-brand-surface/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-brand-primary">
                        {app.estimated_days} days estimated delivery
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm text-brand-secondary">
                      {app.cover_letter}
                    </p>
                    {app.availability_note ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Availability: {app.availability_note}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    Applied {new Date(app.submitted_at).toLocaleDateString("en-IN")}
                  </span>

                  <div className="flex flex-wrap gap-2">
                    {app.status === "submitted" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyAppId === app.id}
                        onClick={() => void handleShortlist(app.id)}
                      >
                        Shortlist
                      </Button>
                    ) : null}

                    {canHire ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="teal"
                        disabled={busyAppId === app.id}
                        onClick={() => {
                          setAcceptTarget(app);
                          setRejectTarget(null);
                        }}
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Hire & Create Contract
                      </Button>
                    ) : null}

                    {canDecide ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyAppId === app.id}
                        onClick={() => {
                          setRejectTarget(app);
                          setAcceptTarget(null);
                        }}
                      >
                        <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    ) : null}

                    {app.assignment_id ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/client/projects/${data.project_id}/execution`}>
                          Manage Contract
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
