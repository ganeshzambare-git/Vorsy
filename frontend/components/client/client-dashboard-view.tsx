"use client";

import * as React from "react";
import Link from "next/link";
import { Briefcase, CheckCircle2, Clock, FileEdit, Plus, XCircle } from "lucide-react";

import { MetricCard } from "@/components/cards/metric-card";
import { SearchInput } from "@/components/forms/search-input";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import type { ProjectResponse } from "@/types/marketplace";

const STATUS_FILTERS = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "UNDER_REVIEW", label: "Under Review" },
  { key: "CHANGES_REQUESTED", label: "Changes Requested" },
  { key: "PUBLISHED", label: "Published" },
  { key: "IN_PROGRESS", label: "In Progress" },
  { key: "REJECTED", label: "Rejected" },
  { key: "CLOSED", label: "Closed" },
] as const;

export function ClientDashboardView() {
  const [projects, setProjects] = React.useState<ProjectResponse[]>([]);
  const [counts, setCounts] = React.useState<Record<string, number>>({});
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [search, setSearch] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<{ message: string; sessionExpired: boolean } | null>(null);

  const pageSize = 10;

  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await marketplaceApi.listMyProjects({
          status: statusFilter,
          search: appliedSearch,
          page,
          page_size: pageSize,
        });
        if (!active) return;
        setProjects(res.items);
        setCounts(res.counts_by_status);
        setTotal(res.total);
        setError(null);
      } catch (err) {
        if (!active) return;
        const isExpired = err instanceof ApiClientError && err.status === 401;
        setError({
          message: isExpired
            ? "Your session has expired. Sign in again to access your projects."
            : err instanceof Error
              ? err.message
              : "Failed to load client projects.",
          sessionExpired: isExpired,
        });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [statusFilter, appliedSearch, page, reloadTick]);

  const totalCount = Object.values(counts).reduce((acc, v) => acc + v, 0);
  const draftCount = counts.DRAFT ?? 0;
  const reviewCount = counts.UNDER_REVIEW ?? 0;
  const changesCount = counts.CHANGES_REQUESTED ?? 0;
  const publishedCount = counts.PUBLISHED ?? 0;
  const rejectedCount = counts.REJECTED ?? 0;
  const closedCount = counts.CLOSED ?? 0;

  const columns: DataTableColumn<ProjectResponse>[] = [
    {
      key: "project_ref",
      header: "Reference",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-brand-primary">{row.project_ref}</span>
      ),
    },
    {
      key: "title",
      header: "Project",
      render: (row) => (
        <div>
          <p className="font-medium text-brand-primary">{row.title}</p>
          <p className="text-xs text-muted-foreground">
            {row.city ? `${row.city}, ${row.country_code}` : row.country_code} ·{" "}
            {row.service_mode}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Lifecycle Status",
      render: (row) => <StatusBadge status={row.lifecycle_status} />,
    },
    {
      key: "updated_at",
      header: "Last Updated",
      render: (row) => (
        <div className="font-mono text-xs text-muted-foreground">
          <p>{new Date(row.updated_at).toLocaleDateString("en-IN")}</p>
          <p className="text-[11px]">Created {new Date(row.created_at).toLocaleDateString("en-IN")}</p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => {
        const isEditable =
          row.lifecycle_status === "DRAFT" || row.lifecycle_status === "CHANGES_REQUESTED";
        const canHireOrExecute =
          row.lifecycle_status === "PUBLISHED" ||
          row.lifecycle_status === "IN_PROGRESS" ||
          row.lifecycle_status === "CLOSED";
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant={isEditable ? "outline" : "ghost"}>
              <Link href={`/client/projects/new?projectId=${row.id}`}>
                {row.lifecycle_status === "CHANGES_REQUESTED"
                  ? "Edit & Resubmit"
                  : row.lifecycle_status === "DRAFT"
                    ? "Edit Draft"
                    : "View Project"}
              </Link>
            </Button>
            {canHireOrExecute ? (
              <>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/client/projects/${row.id}/applicants`}>Applicants</Link>
                </Button>
                <Button asChild size="sm" variant="teal">
                  <Link href={`/client/projects/${row.id}/execution`}>Execution</Link>
                </Button>
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasActiveFilters = statusFilter !== "ALL" || appliedSearch.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary">Client Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track project drafts, moderation status, change requests, and published briefs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/client/profile">Profile & Privacy</Link>
          </Button>
          <Button asChild>
            <Link href="/client/projects/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Project
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <MetricCard label="Total" value={String(totalCount)} icon={<Briefcase className="h-4 w-4" />} />
        <MetricCard label="Drafts" value={String(draftCount)} icon={<FileEdit className="h-4 w-4" />} />
        <MetricCard label="Under Review" value={String(reviewCount)} icon={<Clock className="h-4 w-4" />} />
        <MetricCard label="Published" value={String(publishedCount)} icon={<CheckCircle2 className="h-4 w-4" />} />
        <MetricCard label="Changes Req." value={String(changesCount)} />
        <MetricCard label="Rejected" value={String(rejectedCount)} icon={<XCircle className="h-4 w-4" />} />
        <MetricCard label="Closed" value={String(closedCount)} />
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-outline-variant glass-panel-3d p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter projects by status">
          {STATUS_FILTERS.map((item) => (
            <Button
              key={item.key}
              type="button"
              size="sm"
              variant={statusFilter === item.key ? "default" : "outline"}
              onClick={() => {
                setStatusFilter(item.key);
                setPage(1);
              }}
            >
              {item.label}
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
            placeholder="Search by title or VRK ref..."
          />
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : error ? (
        error.sessionExpired ? (
          <ErrorState title="Session expired" message={error.message} />
        ) : (
          <ErrorState
            title="Unable to load projects"
            message={error.message}
            onRetry={() => {
              setLoading(true);
              setError(null);
              setReloadTick((t) => t + 1);
            }}
          />
        )
      ) : projects.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            title="No matching projects"
            description="Adjust your status filter or search query to inspect other projects."
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setStatusFilter("ALL");
                  setSearch("");
                  setAppliedSearch("");
                  setPage(1);
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No projects published yet"
            description="Start your first 8-step marketplace project brief and submit it for moderation."
            action={
              <Button asChild>
                <Link href="/client/projects/new">Create Your First Project</Link>
              </Button>
            }
          />
        )
      ) : (
        <>
          <DataTable columns={columns} rows={projects} rowKey={(row) => row.id} />
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
