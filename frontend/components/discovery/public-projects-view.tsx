"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Briefcase, MapPin, ShieldCheck, SlidersHorizontal, Users } from "lucide-react";

import { SkillTag } from "@/components/cards/marketplace-cards";
import { DiscoverySearch } from "@/components/discovery/discovery-search";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Pagination } from "@/components/shared/pagination";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { marketplaceApi } from "@/lib/api/marketplace";
import { useAuthStore } from "@/stores/use-auth-store";
import type { CategoryResponse, ProjectPublicOut } from "@/types/marketplace";

export function PublicProjectsView() {
  const user = useAuthStore((s) => s.user);
  const searchParams = useSearchParams();
  const [searchFilters, setSearchFilters] = React.useState<{
    q: string;
    city: string;
    pin: string;
  }>(() => ({
    q: searchParams.get("q") ?? "",
    city: searchParams.get("city") ?? "",
    pin: searchParams.get("pin") ?? "",
  }));

  const [categories, setCategories] = React.useState<CategoryResponse[]>([]);
  const [categoryId, setCategoryId] = React.useState<string>(searchParams.get("category_id") ?? "");
  const [experienceLevel, setExperienceLevel] = React.useState<string>("");
  const [staffingStatus, setStaffingStatus] = React.useState<string>("");
  const [sortBy, setSortBy] = React.useState<string>("published_at_desc");
  const [page, setPage] = React.useState(1);

  const [items, setItems] = React.useState<ProjectPublicOut[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);

  const workerSpec = user?.account_type === "freelancer" ? user.worker_specialization ?? null : null;

  React.useEffect(() => {
    let active = true;
    marketplaceApi
      .listCategories()
      .then((cats) => {
        if (active) setCategories(cats);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    async function loadProjects() {
      try {
        const response = await marketplaceApi.searchPublicProjects({
          keyword: searchFilters.q || undefined,
          category_id: workerSpec ? undefined : categoryId || undefined,
          city: searchFilters.city || undefined,
          pin_code: searchFilters.pin || undefined,
          experience_level: experienceLevel || undefined,
          staffing_status: staffingStatus || undefined,
          sort_by: sortBy,
          page,
          page_size: 12,
        });
        if (!active) return;
        setItems(response.items);
        setTotal(response.total);
        setTotalPages(Math.max(1, response.total_pages));
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load open marketplace projects.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProjects();
    return () => {
      active = false;
    };
  }, [
    searchFilters,
    categoryId,
    workerSpec,
    experienceLevel,
    staffingStatus,
    sortBy,
    page,
    reloadTick,
  ]);

  const handleResetAll = () => {
    setSearchFilters({ q: "", city: "", pin: "" });
    setCategoryId("");
    setExperienceLevel("");
    setStaffingStatus("");
    setSortBy("published_at_desc");
    setPage(1);
  };

  const renderFilterControls = (idPrefix: string) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-sm font-bold text-brand-primary">Filters</h2>
        <button
          type="button"
          onClick={handleResetAll}
          className="text-xs font-semibold text-brand-teal hover:underline"
        >
          Clear all
        </button>
      </div>

      {workerSpec ? (
        <div className="rounded-lg border border-brand-teal/40 bg-brand-unlocked px-3 py-2 text-xs text-brand-teal">
          Scoped to your registered worker specialization:{" "}
          <strong className="font-semibold">{workerSpec}</strong>
        </div>
      ) : (
        <div>
          <Label htmlFor={`${idPrefix}filter-category`} className="text-xs">
            Service Category
          </Label>
          <select
            id={`${idPrefix}filter-category`}
            aria-label="Service Category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="mt-1 h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <Label htmlFor={`${idPrefix}filter-experience`} className="text-xs">
          Experience Level
        </Label>
        <select
          id={`${idPrefix}filter-experience`}
          aria-label="Experience Level"
          value={experienceLevel}
          onChange={(e) => {
            setExperienceLevel(e.target.value);
            setPage(1);
          }}
          className="mt-1 h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
        >
          <option value="">Any Level</option>
          <option value="entry">Entry</option>
          <option value="intermediate">Intermediate</option>
          <option value="expert">Expert</option>
        </select>
      </div>

      <div>
        <Label htmlFor={`${idPrefix}filter-staffing`} className="text-xs">
          Worker Slots
        </Label>
        <select
          id={`${idPrefix}filter-staffing`}
          aria-label="Worker Slots"
          value={staffingStatus}
          onChange={(e) => {
            setStaffingStatus(e.target.value);
            setPage(1);
          }}
          className="mt-1 h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
        >
          <option value="">All Open</option>
          <option value="OPEN">Open (0 filled)</option>
          <option value="PARTIALLY_FILLED">Partially Filled</option>
        </select>
      </div>

      <div>
        <Label htmlFor={`${idPrefix}filter-sort`} className="text-xs">
          Sort Order
        </Label>
        <select
          id={`${idPrefix}filter-sort`}
          aria-label="Sort Order"
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value);
            setPage(1);
          }}
          className="mt-1 h-10 w-full rounded-md border border-input glass-panel-3d px-3 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
        >
          <option value="published_at_desc">Newest First</option>
          <option value="deadline_asc">Application Deadline</option>
        </select>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Browse Projects" }]} />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-brand-primary sm:text-3xl">
            Open Projects
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Moderated projects with verified worker capacity. Client phone and address stay protected
            under contact privacy controls until application rules permit access.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
            <ShieldCheck className="h-4 w-4 text-brand-teal" aria-hidden="true" />
            <span>{total} moderated open project{total === 1 ? "" : "s"}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMobileFiltersOpen(true)}
            className="rounded-full lg:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
          </Button>
        </div>
      </div>

      <DiscoverySearch
        initialQuery={searchFilters.q}
        initialCity={searchFilters.city}
        initialPin={searchFilters.pin}
        isLoading={loading}
        onSearchSubmit={(next) => {
          setSearchFilters(next);
          setPage(1);
        }}
      />

      <div className="flex flex-col items-start gap-6 lg:flex-row">
        {/* Desktop 280px Sticky Filter Rail */}
        <aside
          aria-label="Project Filters"
          className="hidden w-[280px] shrink-0 rounded-2xl border border-outline-variant glass-panel-3d p-5 shadow-sm lg:sticky lg:top-24 lg:block"
        >
          {renderFilterControls("")}
        </aside>

        {/* Mobile Bottom-Sheet Filter Drawer */}
        <Drawer
          open={mobileFiltersOpen}
          onClose={() => setMobileFiltersOpen(false)}
          title="Filter Projects"
          description="Narrow open marketplace briefs by category, budget, or experience."
          side="bottom"
        >
          {renderFilterControls("mobile-")}
          <div className="mt-5 flex gap-2 border-t border-outline-variant pt-4">
            <Button
              type="button"
              variant="outline"
              className="flex-1 rounded-full"
              onClick={handleResetAll}
            >
              Clear All
            </Button>
            <Button
              type="button"
              variant="teal"
              className="flex-1 rounded-full"
              onClick={() => setMobileFiltersOpen(false)}
            >
              Show {total} Result{total === 1 ? "" : "s"}
            </Button>
          </div>
        </Drawer>

        <div className="w-full flex-1 space-y-6">
          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-64 w-full rounded-2xl" />
              ))}
            </div>
          ) : error ? (
            <ErrorState
              title="Unable to load projects"
              message={error}
              onRetry={() => setReloadTick((t) => t + 1)}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="No matching open projects"
              description="No moderated open projects match these filters yet, or all worker slots have been filled."
              action={
                <Button type="button" variant="outline" onClick={handleResetAll}>
                  Clear All Filters
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {items.map((project) => (
                  <article
                    key={project.id}
                    className="flex flex-col justify-between rounded-2xl border border-outline-variant glass-panel-3d p-5 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-teal">
                          {project.project_ref}
                        </span>
                        <StatusBadge status={project.staffing_status} />
                      </div>

                      <div>
                        <Link
                          href={`/projects/${project.id}`}
                          className="font-heading text-lg font-semibold text-brand-primary hover:text-brand-teal"
                        >
                          {project.title}
                        </Link>
                        <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">
                          {project.description_excerpt}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <SkillTag label={project.category_name} />
                        <SkillTag label={project.service_mode} className="capitalize" />
                        {project.experience_level ? (
                          <SkillTag label={project.experience_level} className="capitalize" />
                        ) : null}
                      </div>

                      {project.required_skills.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {project.required_skills.slice(0, 4).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-full border border-outline-variant px-2.5 py-0.5 text-[11px] text-brand-secondary"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="mt-4 space-y-3 border-t border-outline-variant pt-3">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                          {project.city
                            ? `${project.city}${project.postal_code ? ` (${project.postal_code})` : ""}`
                            : project.country_code}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Users className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                          {project.filled_workers}/{project.required_workers} staffed
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium capitalize text-muted-foreground">
                          {project.service_mode} service
                        </span>
                        <Button asChild size="sm" variant="teal" className="rounded-full px-4">
                          <Link href={`/projects/${project.id}`}>
                            View &amp; Apply
                            <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </div>

                      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Briefcase className="h-3 w-3" aria-hidden="true" />
                        Posted by {project.client_display_name}
                      </p>
                    </div>
                  </article>
                ))}
              </div>

              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={(nextPage) => setPage(nextPage)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
