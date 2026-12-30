"use client";

import * as React from "react";
import Link from "next/link";
import { Briefcase, CheckCircle2, Clock, Eye, FolderCheck, UserCheck } from "lucide-react";

import { ContactUnlockCard } from "@/components/cards/marketplace-cards";
import { MetricCard } from "@/components/cards/metric-card";
import { SearchInput } from "@/components/forms/search-input";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import type {
  ApplicationResponse,
  ContactRevealResponse,
  ContractExecutionDetailOut,
  FreelancerProfileResponse,
} from "@/types/marketplace";

export function FreelancerDashboardView() {
  const { toast } = useToast();
  const [profile, setProfile] = React.useState<FreelancerProfileResponse | null>(null);
  const [skillsCount, setSkillsCount] = React.useState(0);
  const [portfolioCount, setPortfolioCount] = React.useState(0);
  const [applications, setApplications] = React.useState<ApplicationResponse[]>([]);
  const [assignments, setAssignments] = React.useState<ContractExecutionDetailOut[]>([]);
  const [revealedByAppId, setRevealedByAppId] = React.useState<Record<string, ContactRevealResponse>>(
    {},
  );
  const [loadingContactId, setLoadingContactId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const prof = await marketplaceApi.getFreelancerProfile();
        const [skills, portfolio, apps, asns] = await Promise.all([
          marketplaceApi.getFreelancerSkills().catch(() => []),
          marketplaceApi.listFreelancerPortfolio().catch(() => []),
          marketplaceApi.listMyApplications().catch(() => []),
          marketplaceApi.listFreelancerAssignments().catch(() => []),
        ]);
        if (!active) return;
        setProfile(prof);
        setSkillsCount(skills.length);
        setPortfolioCount(portfolio.filter((p) => !p.has_unscanned_or_unsafe_files).length);
        setApplications(apps);
        setAssignments(asns);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404 && active) {
          setProfile(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleRevealContact = async (applicationId: string) => {
    setLoadingContactId(applicationId);
    try {
      const contact = await marketplaceApi.revealApplicationContact(applicationId);
      setRevealedByAppId((prev) => ({ ...prev, [applicationId]: contact }));
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Contact reveal failed",
        description: err instanceof Error ? err.message : "Could not check client contact.",
      });
    } finally {
      setLoadingContactId(null);
    }
  };

  const completionSteps = [
    Boolean(profile?.headline),
    Boolean(profile?.city && profile?.postal_code),
    skillsCount > 0,
    portfolioCount > 0,
  ];
  const completionPct = Math.round(
    (completionSteps.filter(Boolean).length / completionSteps.length) * 100,
  );

  const normalizedQuery = search.trim().toLowerCase();
  const filteredApps = normalizedQuery
    ? applications.filter(
        (a) =>
          a.project_title.toLowerCase().includes(normalizedQuery) ||
          a.project_ref.toLowerCase().includes(normalizedQuery),
      )
    : applications;
  const filteredAssignments = normalizedQuery
    ? assignments.filter(
        (a) =>
          a.project_title.toLowerCase().includes(normalizedQuery) ||
          a.project_ref.toLowerCase().includes(normalizedQuery) ||
          a.contract_number.toLowerCase().includes(normalizedQuery),
      )
    : assignments;

  if (loading) {
    return <Skeleton className="h-64 w-full" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-bold text-brand-primary">
              Freelancer Dashboard
            </h1>
            {profile ? <StatusBadge status={profile.availability_status} /> : null}
            {profile?.worker_specialization ? (
              <span className="rounded-full border border-brand-teal/40 bg-brand-unlocked px-3 py-0.5 text-xs font-semibold text-brand-teal">
                {profile.worker_specialization === "electrical"
                  ? "Electrical Freelancer"
                  : profile.worker_specialization === "media_production"
                    ? "Media Production Freelancer"
                    : "IT Professional Freelancer"}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage submitted project applications, contact privacy reveals, active contracts, and
            milestone deliveries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/projects">Browse Projects</Link>
          </Button>
          <Button asChild>
            <Link href="/freelancer/profile">
              {completionPct < 100 ? "Complete Profile" : "Edit Profile"}
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Total Applications"
          value={String(applications.length)}
          hint="Submitted proposals"
          icon={<Briefcase className="h-4 w-4" />}
        />
        <MetricCard
          label="Active Assignments"
          value={String(assignments.length)}
          hint="Awarded contracts"
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Completed"
          value={String(profile?.completed_contracts_count ?? 0)}
          hint="Delivered contracts"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Profile Completion"
          value={`${completionPct}%`}
          hint={`${skillsCount} skills linked`}
          icon={<UserCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Verified Portfolio"
          value={String(portfolioCount)}
          hint="Scan-clean portfolio items"
          icon={<FolderCheck className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-border glass-panel-3d p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Filter applications or assignments by title, VRK ref, or contract..."
          className="sm:w-96"
        />
        {completionPct < 100 ? (
          <Button asChild size="sm" variant="teal">
            <Link href="/freelancer/profile">Finish Profile ({completionPct}% Ready)</Link>
          </Button>
        ) : null}
      </div>

      <Tabs defaultValue="applications">
        <TabsList>
          <TabsTrigger value="applications">
            Project Applications ({filteredApps.length})
          </TabsTrigger>
          <TabsTrigger value="assignments">
            Active Assignments ({filteredAssignments.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="applications" className="space-y-3">
          {filteredApps.length === 0 ? (
            <EmptyState
              title="No submitted applications yet"
              description="Browse approved open projects to submit your first proposal and unlock client contact visibility where shared."
              action={
                <Button asChild variant="outline">
                  <Link href="/projects">Browse Open Projects</Link>
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredApps.map((app) => {
                const contact = revealedByAppId[app.id];
                return (
                  <div
                    key={app.id}
                    className="rounded-lg border border-border glass-panel-3d p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-brand-teal">
                            {app.project_ref}
                          </span>
                          <StatusBadge status={app.status} />
                        </div>
                        <Link
                          href={`/projects/${app.project_id}`}
                          className="mt-1 block font-heading text-lg font-semibold text-brand-primary hover:text-brand-teal"
                        >
                          {app.project_title}
                        </Link>
                        <p className="mt-1 font-mono text-xs text-muted-foreground">
                          Timeline: {app.estimated_days} days · Submitted{" "}
                          {new Date(app.submitted_at).toLocaleDateString("en-IN")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loadingContactId === app.id}
                          onClick={() => void handleRevealContact(app.id)}
                        >
                          <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          {loadingContactId === app.id ? "Checking..." : "Reveal Contact"}
                        </Button>
                        {app.assignment_id ? (
                          <Button asChild size="sm" variant="teal">
                            <Link href={`/freelancer/assignments/${app.assignment_id}`}>
                              Open Execution
                            </Link>
                          </Button>
                        ) : (
                          <Button asChild size="sm" variant="ghost">
                            <Link href={`/projects/${app.project_id}`}>View Project</Link>
                          </Button>
                        )}
                      </div>
                    </div>

                    {contact ? (
                      <div className="mt-3">
                        <ContactUnlockCard
                          unlocked
                          contactName={contact.client_display_name}
                          companyName={contact.company_name}
                          phone={contact.phone_e164 ?? "Phone hidden by client"}
                          address={contact.business_address ?? "Exact address hidden by client"}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="assignments" className="space-y-3">
          {filteredAssignments.length === 0 ? (
            <EmptyState
              title="No active assignments"
              description="Once a client accepts your application and freezes an immutable contract, your assignment and milestones will appear here."
            />
          ) : (
            <div className="space-y-3">
              {filteredAssignments.map((asn) => {
                const approvedCount = asn.milestones.filter(
                  (ms) => ms.status === "approved" || ms.status === "released",
                ).length;
                return (
                  <div
                    key={asn.assignment_id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border glass-panel-3d p-5 shadow-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-teal">
                          {asn.project_ref}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {asn.contract_number}
                        </span>
                        <StatusBadge status={asn.assignment_status} />
                      </div>
                      <p className="mt-1 font-heading text-lg font-semibold text-brand-primary">
                        {asn.project_title}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Client: {asn.client_name} · Milestones approved: {approvedCount}/
                        {asn.milestones.length}
                      </p>
                    </div>
                    <Button asChild size="sm">
                      <Link href={`/freelancer/assignments/${asn.assignment_id}`}>
                        Manage Milestones
                      </Link>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
