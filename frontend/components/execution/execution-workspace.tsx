"use client";

import * as React from "react";
import {
  CheckCircle2,
  Download,
  FileCheck2,
  FileLock2,
  RotateCcw,
  Send,
  ShieldCheck,
} from "lucide-react";

import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { QuarantineUploader } from "@/components/uploads/quarantine-uploader";
import { ContractOperationsPanel } from "@/components/finance/contract-operations-panel";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import { milestoneReworkSchema, milestoneSubmitSchema } from "@/lib/validation/execution";
import type {
  AttachmentSummaryResponse,
  ContractExecutionDetailOut,
  MilestoneOut,
} from "@/types/marketplace";

const SUBMITTABLE_STATES = new Set(["planned", "funded", "in_progress", "changes_requested"]);

export interface ExecutionWorkspaceProps {
  mode: "client" | "freelancer";
  resourceId: string;
}

function MilestoneCard({
  milestone,
  mode,
  onRefresh,
}: {
  milestone: MilestoneOut;
  mode: "client" | "freelancer";
  onRefresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [summary, setSummary] = React.useState("");
  const [evidence, setEvidence] = React.useState<AttachmentSummaryResponse[]>([]);
  const [approveNotes, setApproveNotes] = React.useState("");
  const [reworkReason, setReworkReason] = React.useState("");
  const [showReworkBox, setShowReworkBox] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const canFreelancerSubmit = mode === "freelancer" && SUBMITTABLE_STATES.has(milestone.status);
  const canClientReview = mode === "client" && milestone.status === "submitted";
  const hasUnsafeEvidence = evidence.some((att) => att.scan_status !== "clean");

  const handleDownloadEvidence = async (uploadId: string) => {
    try {
      const dl = await marketplaceApi.getUploadDownload(uploadId);
      window.open(dl.download_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Download blocked",
        description:
          err instanceof Error
            ? err.message
            : "Deliverable evidence is only downloadable once malware scanning succeeds.",
      });
    }
  };

  const handleFreelancerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = milestoneSubmitSchema.safeParse({ summary });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check milestone deliverable summary.");
      return;
    }
    if (hasUnsafeEvidence) {
      setFormError("All attached deliverable files must complete clean malware scanning before submit.");
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await marketplaceApi.submitMilestone(milestone.id, {
        summary: parsed.data.summary,
        evidence_attachment_ids: evidence.map((att) => att.id),
      });
      setSummary("");
      setEvidence([]);
      toast({
        title: "Deliverables submitted",
        description: `Milestone #${milestone.sequence_no} sent for client review.`,
      });
      await onRefresh();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Submission failed",
        description: err instanceof Error ? err.message : "Could not submit milestone.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClientApprove = async () => {
    setSubmitting(true);
    try {
      await marketplaceApi.approveMilestone(milestone.id, {
        notes: approveNotes.trim() || null,
      });
      setApproveNotes("");
      toast({
        title: "Milestone approved",
        description: `Milestone #${milestone.sequence_no} marked approved.`,
      });
      await onRefresh();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Approval failed",
        description: err instanceof Error ? err.message : "Could not approve milestone.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClientRework = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = milestoneReworkSchema.safeParse({ reason: reworkReason });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Enter clear rework instructions.");
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await marketplaceApi.requestMilestoneChanges(milestone.id, {
        reason: parsed.data.reason,
      });
      setReworkReason("");
      setShowReworkBox(false);
      toast({
        title: "Changes requested",
        description: "Freelancer notified with your revision notes.",
      });
      await onRefresh();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Request changes failed",
        description: err instanceof Error ? err.message : "Could not request changes.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border border-border glass-panel-3d p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-xs font-semibold text-brand-primary">
              Milestone #{milestone.sequence_no}
            </span>
            <StatusBadge status={milestone.status} />
          </div>
          <h3 className="mt-1.5 font-heading text-lg font-semibold text-brand-primary">
            {milestone.title}
          </h3>
          {milestone.description ? (
            <p className="mt-1 text-sm text-muted-foreground">{milestone.description}</p>
          ) : null}
        </div>
        <div className="text-right">
          {milestone.due_at ? (
            <p className="font-mono text-[11px] text-muted-foreground">
              Due {new Date(milestone.due_at).toLocaleDateString("en-IN")}
            </p>
          ) : null}
        </div>
      </div>

      {/* Submission Revision History */}
      {milestone.submissions.length > 0 ? (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Deliverable History ({milestone.submissions.length})
          </p>
          {milestone.submissions.map((sub) => (
            <div
              key={sub.id}
              className="space-y-2 rounded-md border border-border bg-brand-surface/60 p-3.5 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-brand-primary">
                  Revision #{sub.submission_no} ·{" "}
                  {new Date(sub.created_at).toLocaleString("en-IN")}
                </span>
                <StatusBadge status={sub.status} />
              </div>
              <p className="whitespace-pre-line text-brand-secondary">{sub.summary}</p>
              {sub.review_notes ? (
                <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Client Review Notes: {sub.review_notes}
                </p>
              ) : null}
              {sub.evidence_attachments.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {sub.evidence_attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center gap-2 rounded border border-border glass-panel-3d px-2.5 py-1 text-xs"
                    >
                      <FileCheck2 className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                      <span>{att.original_filename}</span>
                      <StatusBadge status={att.scan_status} />
                      {att.is_downloadable ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-xs"
                          onClick={() => void handleDownloadEvidence(att.id)}
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {/* Freelancer Submit Deliverables Form */}
      {canFreelancerSubmit ? (
        <form onSubmit={handleFreelancerSubmit} noValidate className="space-y-3 border-t border-border pt-4">
          <Label htmlFor={`ms-summary-${milestone.id}`}>Submit Deliverables</Label>
          <textarea
            id={`ms-summary-${milestone.id}`}
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Summarize completed work, test readings, site sign-offs, and deliverable files..."
            className="w-full rounded-md border border-input glass-panel-3d p-3 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
          />

          <QuarantineUploader
            entityType="milestone_submission"
            entityId={null}
            attachments={evidence}
            onAttachmentsChange={setEvidence}
            label="Attach scanned deliverable photos or inspection PDFs (only clean scanned files can be submitted)."
          />

          {formError ? (
            <p role="alert" className="text-xs font-medium text-red-700">
              {formError}
            </p>
          ) : null}

          <Button type="submit" disabled={submitting || hasUnsafeEvidence}>
            <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {submitting
              ? "Submitting Deliverables..."
              : milestone.status === "changes_requested"
                ? "Resubmit Milestone Deliverables"
                : "Submit Milestone"}
          </Button>
        </form>
      ) : null}

      {/* Client Review Actions */}
      {canClientReview ? (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <Label htmlFor={`approve-notes-${milestone.id}`} className="text-xs">
                Approval Notes (optional)
              </Label>
              <Input
                id={`approve-notes-${milestone.id}`}
                value={approveNotes}
                onChange={(e) => setApproveNotes(e.target.value)}
                placeholder="e.g., Site readings & photos verified"
                className="mt-1"
              />
            </div>
            <div className="flex items-end gap-2 sm:col-span-5">
              <Button
                type="button"
                variant="teal"
                disabled={submitting}
                onClick={() => void handleClientApprove()}
              >
                <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Approve Milestone
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setShowReworkBox((prev) => !prev)}
              >
                <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Request Changes
              </Button>
            </div>
          </div>

          {showReworkBox ? (
            <form onSubmit={handleClientRework} noValidate className="space-y-2 rounded-md border border-amber-200 bg-amber-50/50 p-3">
              <Label htmlFor={`rework-reason-${milestone.id}`} className="text-xs">
                Required Rework Instructions
              </Label>
              <Input
                id={`rework-reason-${milestone.id}`}
                value={reworkReason}
                onChange={(e) => setReworkReason(e.target.value)}
                placeholder="Specify exactly what must be corrected or re-tested..."
              />
              {formError ? (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {formError}
                </p>
              ) : null}
              <Button type="submit" size="sm" variant="destructive" disabled={submitting}>
                Send Rework Request
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function ExecutionWorkspace({ mode, resourceId }: ExecutionWorkspaceProps) {
  const [bundles, setBundles] = React.useState<ContractExecutionDetailOut[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const reloadExecution = React.useCallback(async () => {
    if (mode === "client") {
      const res = await marketplaceApi.getClientProjectExecution(resourceId);
      setBundles(res);
    } else {
      const single = await marketplaceApi.getFreelancerAssignment(resourceId);
      setBundles([single]);
    }
    setError(null);
  }, [mode, resourceId]);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (mode === "client") {
          const res = await marketplaceApi.getClientProjectExecution(resourceId);
          if (active) setBundles(res);
        } else {
          const single = await marketplaceApi.getFreelancerAssignment(resourceId);
          if (active) setBundles([single]);
        }
        if (active) setError(null);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load execution workspace.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [mode, resourceId, reloadTick]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Execution workspace unavailable"
        message={error}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  if (bundles.length === 0) {
    return (
      <div className="space-y-6">
        <Breadcrumb
          items={[
            { label: "Dashboard", href: mode === "client" ? "/client/dashboard" : "/freelancer/dashboard" },
            { label: "Execution Workspace" },
          ]}
        />
        <EmptyState
          title="No active assignments yet"
          description="Hire at least one applicant on this project to freeze an immutable contract and materialize milestones."
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Breadcrumb
        items={[
          {
            label: "Dashboard",
            href: mode === "client" ? "/client/dashboard" : "/freelancer/dashboard",
          },
          { label: bundles[0]?.project_ref ?? "Project" },
          { label: "Assignment & Milestones" },
        ]}
      />

      {bundles.map((bundle) => (
        <section key={bundle.assignment_id} className="space-y-4">
          <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-brand-teal">
                    {bundle.project_ref}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-brand-surface px-2 py-0.5 font-mono text-xs font-semibold text-brand-primary">
                    <FileLock2 className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                    {bundle.contract_number} (Immutable Terms)
                  </span>
                  <StatusBadge status={bundle.contract_status} />
                </div>
                <h1 className="mt-2 font-heading text-2xl font-bold text-brand-primary">
                  {bundle.project_title}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Contractor:{" "}
                  <span className="font-semibold text-brand-primary">
                    {bundle.freelancer_name}
                  </span>{" "}
                  ({bundle.freelancer_headline}) · Client:{" "}
                  <span className="font-semibold text-brand-primary">{bundle.client_name}</span>
                </p>
              </div>

              <div className="rounded-md border border-border bg-brand-surface px-4 py-2.5 text-right">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Contract Status
                </p>
                <p className="font-mono text-sm font-bold uppercase text-brand-primary">
                  {bundle.contract_status}
                </p>
                <p className="flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
                  <ShieldCheck className="h-3 w-3 text-brand-teal" aria-hidden="true" />
                  Created {new Date(bundle.contract_created_at).toLocaleDateString("en-IN")}
                </p>
              </div>
            </div>
          </div>

          {/* Milestone Stepper Summary */}
          {bundle.milestones.length > 0 ? (
            <div
              aria-label="Milestone progress stepper"
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {bundle.milestones.map((ms) => {
                const isDone = ms.status === "approved" || ms.status === "released";
                const isActive = ms.status === "submitted" || ms.status === "in_progress";
                return (
                  <div
                    key={`step-${ms.id}`}
                    className={
                      isDone
                        ? "rounded-xl border-2 border-brand-teal bg-brand-unlocked p-3.5"
                        : isActive
                          ? "rounded-xl border-2 border-brand-primary glass-panel-3d p-3.5 shadow-sm"
                          : "rounded-xl border border-outline-variant glass-panel-3d p-3.5"
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-brand-teal">
                        Milestone #{ms.sequence_no}
                      </span>
                      <StatusBadge status={ms.status} />
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold text-brand-primary">
                      {ms.title}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : null}

          <div className="space-y-4">
            {bundle.milestones.map((ms) => (
              <MilestoneCard
                key={ms.id}
                milestone={ms}
                mode={mode}
                onRefresh={reloadExecution}
              />
            ))}
          </div>
          <ContractOperationsPanel bundle={bundle} mode={mode} onRefresh={reloadExecution} />
        </section>
      ))}
    </div>
  );
}
