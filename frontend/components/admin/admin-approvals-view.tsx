"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Eye, FileText, ShieldAlert, XCircle } from "lucide-react";

import { SearchInput } from "@/components/forms/search-input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import { formatMinorToInr } from "@/lib/validation/profiles";
import { useAuthStore } from "@/stores/use-auth-store";
import type {
  AdminProjectHistoryResponse,
  AdminProjectResponse,
  AttachmentSummaryResponse,
  ModerationQueueItemResponse,
} from "@/types/marketplace";

const QUEUE_STATUS_TABS = [
  { key: "UNDER_REVIEW", label: "Pending Review", summaryLabel: "Pending Queue" },
  { key: "CHANGES_REQUESTED", label: "Changes Requested", summaryLabel: "Changes Queue" },
  { key: "PUBLISHED", label: "Published", summaryLabel: "Approved / Published" },
  { key: "REJECTED", label: "Rejected", summaryLabel: "Rejected Archive" },
] as const;

const SERVICE_SEGMENT_TABS = [
  { key: "ALL", label: "All Services" },
  { key: "electrical", label: "Electrical" },
  { key: "media", label: "Media Production" },
  { key: "it", label: "IT Solutions" },
] as const;

type ServiceSegmentKey = (typeof SERVICE_SEGMENT_TABS)[number]["key"];

function matchesServiceSegment(categoryName: string, segment: ServiceSegmentKey): boolean {
  if (segment === "ALL") return true;
  const lower = categoryName.toLowerCase();
  if (segment === "electrical") return lower.includes("electrical");
  if (segment === "media") {
    return (
      lower.includes("media") ||
      lower.includes("video") ||
      lower.includes("photo")
    );
  }
  if (segment === "it") {
    return (
      lower.includes("it ") ||
      lower.includes("enterprise") ||
      lower.includes("software") ||
      lower.includes("solutions")
    );
  }
  return true;
}

export function AdminApprovalsView() {
  const { toast } = useToast();
  const authUser = useAuthStore((s) => s.user);
  const canModeratePermission =
    authUser === null ||
    authUser.account_type !== "admin" ||
    authUser.admin_roles.includes("super_admin") ||
    authUser.permissions.includes("projects:moderate");

  const [items, setItems] = React.useState<ModerationQueueItemResponse[]>([]);
  const [countsByStatus, setCountsByStatus] = React.useState<Record<string, number>>({});
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState("UNDER_REVIEW");
  const [serviceSegment, setServiceSegment] = React.useState<ServiceSegmentKey>("ALL");
  const [search, setSearch] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");
  const [loading, setLoading] = React.useState(canModeratePermission);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  // Quick-Review Drawer state
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [selectedProject, setSelectedProject] = React.useState<AdminProjectResponse | null>(null);
  const [selectedHistory, setSelectedHistory] =
    React.useState<AdminProjectHistoryResponse | null>(null);
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [changesOpen, setChangesOpen] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [actionBusy, setActionBusy] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [notesError, setNotesError] = React.useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = React.useState<{
    filename: string;
    mimeType: string;
    url: string;
    isWatermarked: boolean;
  } | null>(null);

  const pageSize = 20;

  React.useEffect(() => {
    if (!canModeratePermission) {
      return;
    }
    let active = true;
    async function load() {
      try {
        const res = await marketplaceApi.listAdminProjects({
          status: statusFilter,
          search: appliedSearch,
          page,
          page_size: pageSize,
        });
        if (!active) return;
        setItems(res.items);
        setCountsByStatus(res.counts_by_status ?? {});
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load approval queue.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [canModeratePermission, statusFilter, appliedSearch, page, reloadTick]);

  const filteredItems = React.useMemo(
    () => items.filter((item) => matchesServiceSegment(item.category_name, serviceSegment)),
    [items, serviceSegment],
  );

  const handleOpenQuickReview = async (projectId: string) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    setSelectedProject(null);
    setSelectedHistory(null);
    try {
      const [proj, hist] = await Promise.all([
        marketplaceApi.getAdminProject(projectId),
        marketplaceApi.getAdminProjectHistory(projectId),
      ]);
      setSelectedProject(proj);
      setSelectedHistory(hist);
    } catch (err) {
      toast({
        title: "Failed to load submission details",
        description: err instanceof Error ? err.message : "Could not retrieve project detail.",
        variant: "destructive",
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenPreview = async (att: AttachmentSummaryResponse) => {
    try {
      const useProcessed = Boolean(
        att.processed_preview_available && att.mime_type !== "application/pdf",
      );
      const res = useProcessed
        ? await marketplaceApi.getUploadProcessedPreview(att.id)
        : await marketplaceApi.getUploadDownload(att.id);
      setPreviewAsset({
        filename: res.original_filename,
        mimeType: res.mime_type,
        url: res.download_url,
        isWatermarked: useProcessed && Boolean(att.watermark_applied),
      });
    } catch (err) {
      toast({
        title: "Preview blocked",
        description: err instanceof Error ? err.message : "Attachment cannot be previewed.",
        variant: "destructive",
      });
    }
  };

  const handleAssignReviewer = async (projectId: string, version?: number) => {
    if (!canModeratePermission) return;
    setActionBusy(true);
    try {
      const updated = await marketplaceApi.assignAdminProjectReviewer(projectId, {
        ...(version ? { expected_version: version } : {}),
      });
      if (selectedProject?.id === updated.id) {
        await refreshSelectedAndQueue(updated);
      } else {
        setReloadTick((t) => t + 1);
      }
      toast({
        title: "Reviewer Assigned",
        description: `${updated.project_ref} assigned to ${updated.assigned_reviewer_name ?? "you"}.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Assignment failed",
        description: err instanceof Error ? err.message : "Could not assign reviewer.",
        variant: "destructive",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const refreshSelectedAndQueue = async (updated: AdminProjectResponse) => {
    setSelectedProject(updated);
    try {
      const hist = await marketplaceApi.getAdminProjectHistory(updated.id);
      setSelectedHistory(hist);
    } catch {
      // History stays unchanged if secondary fetch fails.
    }
    setReloadTick((t) => t + 1);
  };

  const handleApprove = async () => {
    if (!selectedProject || !canModeratePermission) return;
    setActionBusy(true);
    try {
      const updated = await marketplaceApi.approveAdminProject(selectedProject.id, {
        notes: "Approved after verifying constraints and malware-clean attachments.",
        expected_version: selectedProject.version,
      });
      setApproveOpen(false);
      await refreshSelectedAndQueue(updated);
      toast({
        title: "Project Approved",
        description: `${updated.project_ref} transitioned to ${updated.lifecycle_status}.`,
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
    if (!selectedProject || !canModeratePermission) return;
    if (notes.trim().length < 10) {
      setNotesError("Provide at least 10 characters of clear change feedback.");
      return;
    }
    setNotesError(null);
    setActionBusy(true);
    try {
      const updated = await marketplaceApi.requestChangesAdminProject(selectedProject.id, {
        reason_code: "CHANGES_REQUIRED",
        notes: notes.trim(),
        change_items: [],
        expected_version: selectedProject.version,
      });
      setChangesOpen(false);
      setNotes("");
      await refreshSelectedAndQueue(updated);
      toast({
        title: "Changes Requested",
        description: `${updated.project_ref} returned with feedback.`,
      });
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
    if (!selectedProject || !canModeratePermission) return;
    if (notes.trim().length < 10) {
      setNotesError("Provide a mandatory rejection reason of at least 10 characters.");
      return;
    }
    setNotesError(null);
    setActionBusy(true);
    try {
      const updated = await marketplaceApi.rejectAdminProject(selectedProject.id, {
        reason_code: "POLICY_VIOLATION",
        notes: notes.trim(),
        expected_version: selectedProject.version,
      });
      setRejectOpen(false);
      setNotes("");
      await refreshSelectedAndQueue(updated);
      toast({
        title: "Project Rejected",
        description: `${updated.project_ref} status updated to ${updated.lifecycle_status}.`,
      });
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

  if (!canModeratePermission) {
    return (
      <ErrorState
        title="Access Denied — Moderation Permission Required"
        message="Your account lacks the `projects:moderate` RBAC permission required to view or act on project approvals."
      />
    );
  }

  const columns: DataTableColumn<ModerationQueueItemResponse>[] = [
    {
      key: "project_ref",
      header: "Reference",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-brand-primary">{row.project_ref}</span>
      ),
    },
    {
      key: "title",
      header: "Project & Client",
      render: (row) => (
        <div>
          <p className="font-medium text-brand-primary">{row.title}</p>
          <p className="text-xs text-muted-foreground">
            {row.client_name} · {row.category_name}
          </p>
        </div>
      ),
    },
    {
      key: "assignment",
      header: "Assignment & Scan",
      render: (row) => (
        <div className="space-y-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-brand-primary">
              {row.assigned_reviewer_name
                ? `Reviewer: ${row.assigned_reviewer_name}`
                : row.assigned_reviewer_id
                  ? `Reviewer ID: ${row.assigned_reviewer_id.slice(0, 8)}`
                  : "Unassigned"}
            </span>
            {!row.assigned_reviewer_id && canModeratePermission ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px]"
                disabled={actionBusy}
                onClick={() => void handleAssignReviewer(row.id, row.version)}
              >
                Claim Review
              </Button>
            ) : null}
          </div>
          <span>
            {row.attachment_count} file(s) ·{" "}
            <span
              className={
                row.all_attachments_clean
                  ? "font-semibold text-brand-teal"
                  : "font-semibold text-destructive"
              }
            >
              {row.all_attachments_clean ? "All Clean" : "Blocked / Scanning"}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: "sla",
      header: "Status & SLA",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={row.lifecycle_status} />
          <span className="font-mono text-xs text-muted-foreground">{row.sla_hours_elapsed}h</span>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Review",
      render: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="teal"
            onClick={() => void handleOpenQuickReview(row.id)}
          >
            Quick Review
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/admin/projects/${row.id}`}>Inspect Project</Link>
          </Button>
        </div>
      ),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const selectedAllClean =
    selectedProject?.attachments.every(
      (att) => att.scan_status === "clean" && att.is_downloadable,
    ) ?? false;
  const selectedCanModerate = selectedProject?.lifecycle_status === "UNDER_REVIEW";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">
            Project Approval Console
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review submitted projects, verify required information and manage approval decisions.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/overview">Overview</Link>
        </Button>
      </div>

      {/* Authoritative Backend Summary Counts */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {QUEUE_STATUS_TABS.map((tab) => (
          <div
            key={`summary-${tab.key}`}
            className="rounded-xl border border-outline-variant glass-panel-3d p-4 shadow-subtle"
          >
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {tab.summaryLabel}
            </p>
            <p className="mt-1 font-heading text-2xl font-bold tabular-nums text-brand-primary">
              {countsByStatus[tab.key] ?? 0}
            </p>
          </div>
        ))}
      </div>

      {/* Service Segmentation & Status Filters */}
      <div className="space-y-3 rounded-xl border border-outline-variant glass-panel-3d p-4 shadow-subtle">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by service">
            {SERVICE_SEGMENT_TABS.map((seg) => (
              <Button
                key={seg.key}
                type="button"
                size="sm"
                variant={serviceSegment === seg.key ? "teal" : "outline"}
                onClick={() => setServiceSegment(seg.key)}
              >
                {seg.label}
              </Button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            Service filter scopes current page; status/search filter on backend.
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {QUEUE_STATUS_TABS.map((tab) => (
              <Button
                key={tab.key}
                type="button"
                size="sm"
                variant={statusFilter === tab.key ? "default" : "outline"}
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
              >
                {tab.label}
              </Button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedSearch(search);
              setPage(1);
            }}
            className="flex w-full gap-2 sm:w-80"
          >
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                if (!val) {
                  setAppliedSearch("");
                  setPage(1);
                }
              }}
              placeholder="Search VRK ref or title..."
            />
            <Button type="submit" size="sm" variant="secondary">
              Filter
            </Button>
          </form>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState
          title="Could not load approval queue"
          message={error}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No projects in this queue"
          description="Submitted projects matching the selected status and service filter will appear here."
        />
      ) : (
        <>
          <DataTable columns={columns} rows={filteredItems} rowKey={(row) => row.id} />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}

      {/* Quick Review Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedProject ? `${selectedProject.project_ref} — ${selectedProject.title}` : "Submission Detail"}
        description="Moderation inspection, clean-only attachment preview, and immutable audit history."
      >
        {detailLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : !selectedProject ? (
          <ErrorState
            title="Submission details unavailable"
            message="Select a project from the queue to inspect details."
          />
        ) : (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedProject.lifecycle_status} />
                <Badge variant="neutral">{selectedProject.service_mode}</Badge>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                v{selectedProject.version}
              </span>
            </div>

            <div className="space-y-1.5 rounded-xl border border-outline-variant bg-brand-surface p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  <strong>Assigned Reviewer:</strong>{" "}
                  {selectedProject.assigned_reviewer_name ??
                    (selectedProject.assigned_reviewer_id
                      ? `ID ${selectedProject.assigned_reviewer_id.slice(0, 8)}`
                      : "Unassigned")}
                </p>
                {canModeratePermission ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={actionBusy}
                    onClick={() =>
                      void handleAssignReviewer(selectedProject.id, selectedProject.version)
                    }
                  >
                    {selectedProject.assigned_reviewer_id ? "Reassign to Me" : "Claim Review"}
                  </Button>
                ) : null}
              </div>
              <p>
                <strong>Location:</strong>{" "}
                {[
                  selectedProject.address_line,
                  selectedProject.city,
                  selectedProject.region_state,
                  selectedProject.postal_code,
                  selectedProject.country_code,
                ]
                  .filter(Boolean)
                  .join(", ") || "—"}
              </p>
              <p>
                <strong>Budget:</strong>{" "}
                {formatMinorToInr(selectedProject.budget_min_minor, selectedProject.currency_code)}{" "}
                –{" "}
                {formatMinorToInr(selectedProject.budget_max_minor, selectedProject.currency_code)}
              </p>
              <p>
                <strong>Description:</strong> {selectedProject.description}
              </p>
              {selectedProject.additional_requirements ? (
                <p>
                  <strong>Service Specifications:</strong> {selectedProject.additional_requirements}
                </p>
              ) : null}
            </div>

            {!selectedAllClean ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-red-50 p-3 text-xs text-destructive"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Approval blocked until every file passes malware scanning.</span>
              </div>
            ) : null}

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Attachments ({selectedProject.attachments.length})
              </p>
              {selectedProject.attachments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No attachments linked.</p>
              ) : (
                <ul className="space-y-2">
                  {selectedProject.attachments.map((att) => (
                    <li
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant px-3 py-2 text-xs"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
                        <span className="truncate font-mono">{att.original_filename}</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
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

            {selectedCanModerate ? (
              <div className="flex flex-wrap gap-2 border-t border-outline-variant pt-4">
                <Button
                  type="button"
                  variant="teal"
                  disabled={!selectedAllClean || actionBusy}
                  onClick={() => setApproveOpen(true)}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Approve Project
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={actionBusy}
                  onClick={() => {
                    setNotes("");
                    setNotesError(null);
                    setChangesOpen(true);
                  }}
                >
                  Request Changes
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={actionBusy}
                  onClick={() => {
                    setNotes("");
                    setNotesError(null);
                    setRejectOpen(true);
                  }}
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Reject Project
                </Button>
              </div>
            ) : null}

            {selectedHistory && selectedHistory.audit_events.length > 0 ? (
              <div className="space-y-2 border-t border-outline-variant pt-3">
                <p className="font-mono text-[11px] font-semibold uppercase text-muted-foreground">
                  Audit History
                </p>
                <ul className="space-y-1.5 text-xs">
                  {selectedHistory.audit_events.map((ev) => (
                    <li key={ev.id} className="rounded-lg border border-outline-variant p-2">
                      <p className="font-mono font-semibold text-brand-primary">{ev.action}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {ev.actor_role} · {new Date(ev.created_at).toLocaleString("en-IN")}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </Drawer>

      {/* Approve Confirm */}
      <ConfirmDialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        title="Approve Project"
        description={
          selectedProject
            ? `Confirm approving ${selectedProject.project_ref} (${selectedProject.title}).`
            : "Confirm approval."
        }
        confirmLabel="Confirm Approve Project"
        isLoading={actionBusy}
        onConfirm={() => void handleApprove()}
      />

      {/* Request Changes Dialog */}
      <Dialog open={changesOpen} onOpenChange={setChangesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Project Changes</DialogTitle>
            <DialogDescription>
              Feedback is required (minimum 10 characters) and recorded in moderation history.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleRequestChanges(e)} noValidate className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="console-chg-notes">Required Feedback *</Label>
              <textarea
                id="console-chg-notes"
                rows={3}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  if (notesError) setNotesError(null);
                }}
                className="w-full rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary"
              />
              {notesError ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {notesError}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChangesOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={actionBusy}>
                Send Feedback
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Project</DialogTitle>
            <DialogDescription>
              Mandatory rejection justification (minimum 10 characters) is logged permanently.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleReject(e)} noValidate className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="console-rej-notes">Rejection Reason *</Label>
              <textarea
                id="console-rej-notes"
                rows={3}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  if (notesError) setNotesError(null);
                }}
                className="w-full rounded-md border border-input glass-panel-3d px-3 py-2 text-sm text-brand-primary"
              />
              {notesError ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {notesError}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" isLoading={actionBusy}>
                Confirm Rejection
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Clean Preview Lightbox */}
      <Dialog open={Boolean(previewAsset)} onOpenChange={(open) => !open && setPreviewAsset(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewAsset?.filename}</DialogTitle>
            <DialogDescription>Authorized short-lived clean download preview.</DialogDescription>
          </DialogHeader>
          {previewAsset ? (
            previewAsset.mimeType === "application/pdf" ? (
              <iframe
                title={`PDF preview for ${previewAsset.filename}`}
                src={previewAsset.url}
                className="h-96 w-full rounded border border-border"
              />
            ) : (
              <div className="space-y-2">
                <Badge variant={previewAsset.isWatermarked ? "success" : "warning"}>
                  {previewAsset.isWatermarked
                    ? "Server-Watermarked Preview (VORKSY)"
                    : "Authorized Clean File Preview"}
                </Badge>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewAsset.url}
                  alt={previewAsset.filename}
                  className="max-h-[70vh] w-full rounded border border-border object-contain"
                />
              </div>
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
