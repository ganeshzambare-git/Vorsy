"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Eye, FileText, ShieldAlert, XCircle } from "lucide-react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import { formatMinorToInr } from "@/lib/validation/profiles";
import type {
  AdminProjectHistoryResponse,
  AdminProjectResponse,
  AttachmentSummaryResponse,
} from "@/types/marketplace";

export function AdminProjectInspector({ projectId }: { projectId: string }) {
  const { toast } = useToast();
  const [project, setProject] = React.useState<AdminProjectResponse | null>(null);
  const [history, setHistory] = React.useState<AdminProjectHistoryResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [approveOpen, setApproveOpen] = React.useState(false);
  const [changesOpen, setChangesOpen] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [actionBusy, setActionBusy] = React.useState(false);

  const [reasonCode, setReasonCode] = React.useState("CHANGES_REQUIRED");
  const [notes, setNotes] = React.useState("");
  const [changeItemsText, setChangeItemsText] = React.useState("");

  const [previewAsset, setPreviewAsset] = React.useState<{
    filename: string;
    mimeType: string;
    url: string;
  } | null>(null);

  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [proj, hist] = await Promise.all([
          marketplaceApi.getAdminProject(projectId),
          marketplaceApi.getAdminProjectHistory(projectId),
        ]);
        if (!active) return;
        setProject(proj);
        setHistory(hist);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load project inspection details.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [projectId, reloadTick]);

  const handleOpenPreview = async (att: AttachmentSummaryResponse) => {
    try {
      const res = await marketplaceApi.getUploadDownload(att.id);
      setPreviewAsset({
        filename: res.original_filename,
        mimeType: res.mime_type,
        url: res.download_url,
      });
    } catch (err) {
      toast({
        title: "Preview blocked",
        description: err instanceof Error ? err.message : "Attachment cannot be previewed.",
        variant: "destructive",
      });
    }
  };

  const handleApprove = async () => {
    if (!project) return;
    setActionBusy(true);
    try {
      const updated = await marketplaceApi.approveAdminProject(project.id, {
        notes: "Approved after 8-step scope and clean attachment verification.",
        expected_version: project.version,
      });
      setProject(updated);
      setApproveOpen(false);
      const hist = await marketplaceApi.getAdminProjectHistory(project.id);
      setHistory(hist);
      toast({
        title: "Project published",
        description: `${updated.project_ref} transitioned to PUBLISHED.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Approval failed",
        description: err instanceof Error ? err.message : "Could not approve project.",
        variant: "destructive",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRequestChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || notes.trim().length < 10) return;
    setActionBusy(true);
    try {
      const items = changeItemsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const updated = await marketplaceApi.requestChangesAdminProject(project.id, {
        reason_code: reasonCode.trim() || "CHANGES_REQUIRED",
        notes: notes.trim(),
        change_items: items,
        expected_version: project.version,
      });
      setProject(updated);
      setChangesOpen(false);
      setNotes("");
      setChangeItemsText("");
      const hist = await marketplaceApi.getAdminProjectHistory(project.id);
      setHistory(hist);
      toast({ title: "Changes requested", description: `${updated.project_ref} returned to client.` });
    } catch (err) {
      toast({
        title: "Action failed",
        description: err instanceof Error ? err.message : "Could not request changes.",
        variant: "destructive",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || notes.trim().length < 10) return;
    setActionBusy(true);
    try {
      const updated = await marketplaceApi.rejectAdminProject(project.id, {
        reason_code: reasonCode.trim() || "POLICY_VIOLATION",
        notes: notes.trim(),
        expected_version: project.version,
      });
      setProject(updated);
      setRejectOpen(false);
      setNotes("");
      const hist = await marketplaceApi.getAdminProjectHistory(project.id);
      setHistory(hist);
      toast({ title: "Project rejected", description: `${updated.project_ref} has been rejected.` });
    } catch (err) {
      toast({
        title: "Rejection failed",
        description: err instanceof Error ? err.message : "Could not reject project.",
        variant: "destructive",
      });
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (error || !project) {
    return (
      <ErrorState
        title="Unable to inspect project"
        message={error ?? "Project not found."}
        onRetry={() => {
          setLoading(true);
          setError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  const allAttachmentsClean = project.attachments.every(
    (att) => att.scan_status === "clean" && att.is_downloadable,
  );
  const canModerate = project.lifecycle_status === "UNDER_REVIEW";

  return (
    <div className="space-y-6">
      {/* Header & Moderation Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border glass-panel-3d p-5 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm font-bold text-brand-primary">{project.project_ref}</span>
            <StatusBadge status={project.lifecycle_status} />
            <span className="font-mono text-xs text-muted-foreground">v{project.version}</span>
          </div>
          <h1 className="mt-1 font-heading text-2xl font-bold text-brand-primary">{project.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/admin/approvals">Back to Queue</Link>
          </Button>
          {canModerate ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setReasonCode("CHANGES_REQUIRED");
                  setNotes("");
                  setChangesOpen(true);
                }}
              >
                Request Changes
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setReasonCode("POLICY_VIOLATION");
                  setNotes("");
                  setRejectOpen(true);
                }}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Reject
              </Button>
              <Button
                type="button"
                variant="teal"
                disabled={!allAttachmentsClean}
                onClick={() => setApproveOpen(true)}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Approve & Publish
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {!allAttachmentsClean ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Approval is blocked until all attached files pass malware scanning (scan_status = clean).</span>
        </div>
      ) : null}

      {/* 8-Step Read-Only Inspector */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-lg border border-border glass-panel-3d p-5 shadow-sm space-y-3">
            <h2 className="font-heading text-base font-semibold text-brand-primary">
              Steps 1–2: Basics, Description & Scope
            </h2>
            <p className="text-xs font-mono text-muted-foreground">
              Mode: {project.service_mode} · Submitted:{" "}
              {project.submitted_at ? new Date(project.submitted_at).toLocaleString("en-IN") : "—"}
            </p>
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Description</p>
              <p className="mt-1 whitespace-pre-line text-sm text-brand-primary">{project.description}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Scope of Work</p>
              <p className="mt-1 whitespace-pre-line text-sm text-brand-primary">
                {project.scope_of_work ?? "—"}
              </p>
            </div>
            {project.objectives ? (
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Objectives</p>
                <p className="mt-1 text-sm text-brand-primary">{project.objectives}</p>
              </div>
            ) : null}
          </section>

          <section className="rounded-lg border border-border glass-panel-3d p-5 shadow-sm space-y-3">
            <h2 className="font-heading text-base font-semibold text-brand-primary">
              Steps 3–5: Site Location, Budget & Skills
            </h2>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Location</p>
                <p className="font-medium text-brand-primary">
                  {[project.address_line, project.city, project.region_state, project.postal_code, project.country_code]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Budget ({project.budget_type})</p>
                <p className="font-mono font-semibold text-brand-primary">
                  {formatMinorToInr(project.budget_min_minor, project.currency_code)} –{" "}
                  {formatMinorToInr(project.budget_max_minor, project.currency_code)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Experience Level</p>
                <p className="font-medium text-brand-primary">{project.experience_level ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Required Skills</p>
                <p className="font-medium text-brand-primary">
                  {project.required_skills.join(", ") || "—"}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-border glass-panel-3d p-5 shadow-sm space-y-3">
            <h2 className="font-heading text-base font-semibold text-brand-primary">
              Steps 6–8: Milestones, Attachments & Acknowledgements
            </h2>
            {project.draft_milestones.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {project.draft_milestones.map((m, idx) => (
                  <li
                    key={`inspect-ms-${idx}`}
                    className="flex items-center justify-between rounded border border-border px-3 py-2"
                  >
                    <span>
                      <strong className="font-mono text-xs">#{idx + 1}</strong> {m.title}
                    </span>
                    <span className="font-mono font-semibold">
                      {formatMinorToInr(m.amount_minor, project.currency_code)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">No milestones attached.</p>
            )}

            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Attachments ({project.attachments.length})
              </p>
              {project.attachments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No attachments uploaded.</p>
              ) : (
                <ul className="space-y-2">
                  {project.attachments.map((att) => (
                    <li
                      key={att.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-brand-teal" />
                        <span>{att.original_filename}</span>
                        <span className="font-mono text-xs text-muted-foreground">{att.mime_type}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={att.scan_status} />
                        {att.scan_status === "clean" && att.is_downloadable ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleOpenPreview(att)}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Preview
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        {/* History & Audit Sidebar */}
        <aside className="rounded-lg border border-border glass-panel-3d p-5 shadow-sm space-y-4">
          <h2 className="font-heading text-base font-semibold text-brand-primary">
            Moderation History & Audit Log
          </h2>
          {history && history.moderation_actions.length > 0 ? (
            <ul className="space-y-2 text-xs">
              {history.moderation_actions.map((act) => (
                <li key={act.id} className="rounded border border-border bg-brand-surface/50 p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <StatusBadge status={act.decision} />
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {new Date(act.created_at).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <p className="font-semibold text-brand-primary">{act.reason_code}</p>
                  {act.notes ? <p className="text-muted-foreground">{act.notes}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No moderation decisions recorded yet.</p>
          )}

          {history && history.audit_events.length > 0 ? (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="font-mono text-[11px] font-semibold uppercase text-muted-foreground">
                Immutable Audit Trail
              </p>
              <ul className="space-y-1.5 text-xs">
                {history.audit_events.map((ev) => (
                  <li key={ev.id} className="rounded border border-border px-2.5 py-2">
                    <p className="font-mono font-semibold text-brand-primary">{ev.action}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {ev.actor_role} · {new Date(ev.created_at).toLocaleString("en-IN")}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>

      {/* Approve Confirm */}
      <ConfirmDialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        title="Approve & Publish Project"
        description={`Confirm publishing ${project.project_ref} (${project.title}) to the live marketplace.`}
        confirmLabel="Approve & Publish"
        isLoading={actionBusy}
        onConfirm={() => void handleApprove()}
      />

      {/* Request Changes Modal */}
      <Dialog open={changesOpen} onOpenChange={setChangesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Project Changes</DialogTitle>
            <DialogDescription>
              Specify required edits before this project can be approved. Minimum 10 characters required.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleRequestChanges(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="chg_reason_code">Reason Code</Label>
              <Input
                id="chg_reason_code"
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="chg_notes">Required Changes Notes *</Label>
              <textarea
                id="chg_notes"
                rows={3}
                required
                minLength={10}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="chg_items">Checklist Items (one per line)</Label>
              <textarea
                id="chg_items"
                rows={2}
                value={changeItemsText}
                onChange={(e) => setChangeItemsText(e.target.value)}
                placeholder="Clarify panel breaker rating&#10;Confirm site completion date"
                className="w-full rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChangesOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={actionBusy} disabled={notes.trim().length < 10}>
                Send Change Request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Modal */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Project</DialogTitle>
            <DialogDescription>
              Provide an official rejection reason recorded into the immutable moderation history.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleReject(e)} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="rej_reason_code">Rejection Code</Label>
              <Input
                id="rej_reason_code"
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rej_notes">Mandatory Justification (min 10 chars) *</Label>
              <textarea
                id="rej_notes"
                rows={3}
                required
                minLength={10}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                isLoading={actionBusy}
                disabled={notes.trim().length < 10}
              >
                Confirm Rejection
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Authorized Clean Photo / PDF Preview Lightbox */}
      <Dialog open={Boolean(previewAsset)} onOpenChange={(open) => !open && setPreviewAsset(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewAsset?.filename}</DialogTitle>
            <DialogDescription>
              Short-lived authorized download preview for malware-clean attachment.
            </DialogDescription>
          </DialogHeader>
          {previewAsset ? (
            previewAsset.mimeType === "application/pdf" ? (
              <div className="space-y-3">
                <iframe
                  title={`PDF preview for ${previewAsset.filename}`}
                  src={previewAsset.url}
                  className="h-96 w-full rounded border border-border"
                />
                <Button asChild variant="outline" size="sm">
                  <a href={previewAsset.url} target="_blank" rel="noopener noreferrer">
                    Open PDF in New Tab
                  </a>
                </Button>
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewAsset.url}
                alt={previewAsset.filename}
                className="max-h-[70vh] w-full rounded border border-border object-contain"
              />
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
