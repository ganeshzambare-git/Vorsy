"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  Lock,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useForm } from "react-hook-form";

import { ContactUnlockCard } from "@/components/cards/marketplace-cards";
import { Breadcrumb } from "@/components/navigation/breadcrumb";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ApiClientError } from "@/lib/apiclient";
import { marketplaceApi } from "@/lib/api/marketplace";
import {
  applicationSubmitSchema,
  type ApplicationSubmitFormValues,
} from "@/lib/validation/execution";
import { useAuthStore } from "@/stores/use-auth-store";
import type {
  ApplicationResponse,
  ContactRevealResponse,
  ProjectPublicDetailOut,
} from "@/types/marketplace";

export function PublicProjectDetailView({ projectId }: { projectId: string }) {
  const user = useAuthStore((s) => s.user);
  const { toast } = useToast();

  const [project, setProject] = React.useState<ProjectPublicDetailOut | null>(null);
  const [myApplication, setMyApplication] = React.useState<ApplicationResponse | null>(null);
  const [revealedContact, setRevealedContact] = React.useState<ContactRevealResponse | null>(null);
  const [revealing, setRevealing] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);
  const userAccountType = user?.account_type ?? null;

  const form = useForm<ApplicationSubmitFormValues>({
    resolver: zodResolver(applicationSubmitSchema),
    defaultValues: {
      cover_letter: "",
      estimated_days: "14",
      availability_note: "",
    },
  });

  React.useEffect(() => {
    let active = true;
    async function loadDetail() {
      try {
        const detail = await marketplaceApi.getPublicProjectDetail(projectId);
        if (!active) return;
        setProject(detail);
        setError(null);
        if (userAccountType === "freelancer") {
          try {
            const apps = await marketplaceApi.listMyApplications();
            if (!active) return;
            const matched = apps.find((item) => item.project_id === detail.id) ?? null;
            setMyApplication(matched);
          } catch {
            if (active) setMyApplication(null);
          }
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load project brief.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadDetail();
    return () => {
      active = false;
    };
  }, [projectId, userAccountType, reloadTick]);

  const handleApply = async (values: ApplicationSubmitFormValues) => {
    if (!project) return;
    try {
      const created = await marketplaceApi.applyToProject(project.id, {
        cover_letter: values.cover_letter.trim(),
        estimated_days: Number(values.estimated_days),
        availability_note: values.availability_note?.trim() || null,
      });
      setMyApplication(created);
      toast({
        title: "Application submitted",
        description: `Your proposal for ${project.project_ref} has been recorded.`,
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Could not submit application",
        description:
          err instanceof ApiClientError
            ? err.message
            : "Ensure your freelancer profile is completed and try again.",
      });
    }
  };

  const handleRevealContact = async () => {
    if (!myApplication) return;
    setRevealing(true);
    try {
      const res = await marketplaceApi.revealApplicationContact(myApplication.id);
      setRevealedContact(res);
      toast({
        title: "Contact access logged",
        description: "Client contact visibility reflects explicit privacy preferences.",
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Contact reveal unavailable",
        description: err instanceof Error ? err.message : "Failed to check client contact.",
      });
    } finally {
      setRevealing(false);
    }
  };

  const handleDownloadAttachment = async (uploadId: string) => {
    try {
      const dl = await marketplaceApi.getUploadDownload(uploadId);
      window.open(dl.download_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Download unavailable",
        description: err instanceof Error ? err.message : "Sign in to download project attachments.",
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <ErrorState
        title="Project unavailable"
        message={error ?? "This project may have been removed or is not open for applications."}
        onRetry={() => setReloadTick((t) => t + 1)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Home", href: "/" },
          { label: "Browse Projects", href: "/projects" },
          { label: project.project_ref },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Full Approved Public Brief */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-brand-surface px-2.5 py-1 font-mono text-xs font-semibold text-brand-teal">
                  {project.project_ref}
                </span>
                <span className="rounded bg-brand-surface px-2.5 py-1 text-xs font-medium text-brand-primary">
                  {project.category_name}
                </span>
                <span className="rounded bg-brand-surface px-2.5 py-1 text-xs capitalize text-muted-foreground">
                  {project.service_mode}
                </span>
              </div>
              <StatusBadge status={project.staffing_status} />
            </div>

            <h1 className="mt-3 font-heading text-2xl font-bold text-brand-primary">
              {project.title}
            </h1>

            <div className="mt-4 grid gap-3 rounded-md border border-border bg-brand-surface/70 p-4 sm:grid-cols-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Service Mode
                </p>
                <p className="mt-0.5 text-sm font-semibold capitalize text-brand-primary">
                  {project.service_mode}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Location
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-brand-primary">
                  <MapPin className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                  {project.city
                    ? `${project.city}${project.region_state ? `, ${project.region_state}` : ""}${project.postal_code ? ` (${project.postal_code})` : ""}`
                    : project.country_code}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Worker Capacity
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-brand-primary">
                  <Users className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                  {project.filled_workers} / {project.required_workers} filled ({project.available_workers} open)
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4 text-sm text-brand-secondary">
              <div>
                <h2 className="font-heading text-sm font-semibold text-brand-primary">
                  Description
                </h2>
                <p className="mt-1 whitespace-pre-line leading-relaxed">{project.description}</p>
              </div>

              {project.scope_of_work ? (
                <div>
                  <h2 className="font-heading text-sm font-semibold text-brand-primary">
                    Scope of Work
                  </h2>
                  <p className="mt-1 whitespace-pre-line leading-relaxed">{project.scope_of_work}</p>
                </div>
              ) : null}

              {project.objectives ? (
                <div>
                  <h2 className="font-heading text-sm font-semibold text-brand-primary">
                    Objectives
                  </h2>
                  <p className="mt-1 whitespace-pre-line leading-relaxed">{project.objectives}</p>
                </div>
              ) : null}

              {project.qualifications || project.additional_requirements ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {project.qualifications ? (
                    <div>
                      <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Qualifications
                      </h3>
                      <p className="mt-1 text-sm">{project.qualifications}</p>
                    </div>
                  ) : null}
                  {project.additional_requirements ? (
                    <div>
                      <h3 className="font-heading text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Additional Requirements
                      </h3>
                      <p className="mt-1 text-sm">{project.additional_requirements}</p>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {project.required_skills.length > 0 ? (
                <div>
                  <h2 className="font-heading text-sm font-semibold text-brand-primary">
                    Required Skills
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {project.required_skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-border bg-brand-surface px-2.5 py-0.5 text-xs font-medium text-brand-primary"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {(project.estimated_start_date || project.expected_completion_date) ? (
                <div className="flex flex-wrap gap-4 border-t border-border pt-3 text-xs text-muted-foreground">
                  {project.estimated_start_date ? (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                      Target start: {project.estimated_start_date}
                    </span>
                  ) : null}
                  {project.expected_completion_date ? (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-brand-teal" aria-hidden="true" />
                      Target completion: {project.expected_completion_date}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {project.attachments.length > 0 ? (
            <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
              <h2 className="font-heading text-base font-semibold text-brand-primary">
                Verified Project Attachments
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Only malware-clean files promoted out of private quarantine are downloadable.
              </p>
              <ul className="mt-3 divide-y divide-border rounded-md border border-border">
                {project.attachments.map((att) => (
                  <li key={att.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-brand-primary">
                        {att.original_filename}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {att.mime_type} · {Math.max(1, Math.round(att.size_bytes / 1024))} KB
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={att.scan_status} />
                      {att.is_downloadable ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleDownloadAttachment(att.id)}
                        >
                          <Download className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          Download
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        {/* Right: Application Submission & BR-004 Immediate Contact Reveal */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-semibold text-brand-primary">
                Client Summary
              </h2>
              <ShieldCheck className="h-5 w-5 text-brand-teal" aria-hidden="true" />
            </div>
            <p className="mt-2 flex items-center gap-2 text-sm font-medium text-brand-primary">
              <Building2 className="h-4 w-4 text-brand-teal" aria-hidden="true" />
              {project.client_display_name}
            </p>
            <p className="mt-1 flex items-start gap-2 text-xs text-muted-foreground">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
              Phone number and exact site address are masked publicly and revealed after submitting
              a valid freelancer application according to client privacy toggles.
            </p>
          </div>

          {user === null ? (
            <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
              <h2 className="font-heading text-lg font-semibold text-brand-primary">
                Apply to This Project
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Sign in with a verified Freelancer account to submit your proposal and inspect
                permitted client contact details.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild>
                  <Link href={`/login?next=${encodeURIComponent(`/projects/${project.id}`)}`}>
                    Sign In as Freelancer
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/register">Create Freelancer Account</Link>
                </Button>
              </div>
            </div>
          ) : user.account_type !== "freelancer" ? (
            <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
              <h2 className="font-heading text-lg font-semibold text-brand-primary">
                Freelancer Proposals Only
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Signed in as <span className="font-semibold">{user.account_type}</span>. Switch to
                a freelancer account to submit an application or open your dashboard to manage your
                own projects.
              </p>
              {user.account_type === "client" ? (
                <Button asChild variant="outline" className="mt-4">
                  <Link href={`/client/projects/${project.id}/applicants`}>
                    Review Project Applicants
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : myApplication ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-semibold text-brand-primary">
                    Your Submitted Proposal
                  </h2>
                  <StatusBadge status={myApplication.status} />
                </div>
                <p className="mt-2 font-mono text-sm font-semibold text-brand-primary">
                  Estimated Timeline: {myApplication.estimated_days} days
                </p>
                <p className="mt-2 text-sm text-brand-secondary">{myApplication.cover_letter}</p>
                {myApplication.availability_note ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Availability: {myApplication.availability_note}
                  </p>
                ) : null}
                {myApplication.assignment_id ? (
                  <Button asChild className="mt-4 w-full" variant="teal">
                    <Link href={`/freelancer/assignments/${myApplication.assignment_id}`}>
                      <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                      Open Active Assignment & Milestones
                    </Link>
                  </Button>
                ) : null}
              </div>

              <div className="rounded-lg border border-border glass-panel-3d p-6 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-base font-semibold text-brand-primary">
                      Client Contact Access (BR-004)
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Controlled by client privacy toggles and logged to immutable audit trail.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={revealing}
                    onClick={() => void handleRevealContact()}
                  >
                    <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    {revealing ? "Checking..." : revealedContact ? "Refresh Contact" : "Reveal Contact"}
                  </Button>
                </div>

                {revealedContact ? (
                  <div className="mt-4">
                    <ContactUnlockCard
                      unlocked
                      contactName={revealedContact.client_display_name}
                      companyName={revealedContact.company_name}
                      phone={revealedContact.phone_e164 ?? "Hidden by client privacy settings"}
                      address={
                        revealedContact.business_address ?? "Hidden by client privacy settings"
                      }
                      notice={`Fields revealed: ${revealedContact.revealed_fields.join(", ")} · Logged ${new Date(revealedContact.logged_at).toLocaleString("en-IN")}`}
                    />
                  </div>
                ) : (
                  <div className="mt-4">
                    <ContactUnlockCard
                      unlocked={false}
                      notice="Click Reveal Contact to request backend-authorized phone/address visibility."
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={form.handleSubmit(handleApply)}
              noValidate
              className="space-y-4 rounded-lg border border-border glass-panel-3d p-6 shadow-sm"
            >
              <div>
                <h2 className="font-heading text-lg font-semibold text-brand-primary">
                  Submit Application
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  One active application per project (15 applications/day limit). Immediate client
                  contact visibility unlocks after submission where client privacy permits.
                </p>
              </div>

              <div>
                <Label htmlFor="cover_letter">Proposal / Cover Letter</Label>
                <textarea
                  id="cover_letter"
                  rows={5}
                  {...form.register("cover_letter")}
                  placeholder="Describe your relevant work history, certifications, site readiness, and execution approach..."
                  className="mt-1 w-full rounded-md border border-input glass-panel-3d p-3 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
                />
                {form.formState.errors.cover_letter ? (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {form.formState.errors.cover_letter.message}
                  </p>
                ) : null}
              </div>

              <div>
                <Label htmlFor="estimated_days">Estimated Days</Label>
                <Input
                  id="estimated_days"
                  type="number"
                  min={1}
                  max={3650}
                  className="mt-1"
                  {...form.register("estimated_days")}
                />
                  {form.formState.errors.estimated_days ? (
                    <p role="alert" className="mt-1 text-xs text-red-700">
                      {form.formState.errors.estimated_days.message}
                    </p>
                  ) : null}
              </div>

              <div>
                <Label htmlFor="availability_note">Availability Note (optional)</Label>
                <Input
                  id="availability_note"
                  type="text"
                  placeholder="e.g., Available to mobilize within 48 hours"
                  className="mt-1"
                  {...form.register("availability_note")}
                />
              </div>

              <Button type="submit" disabled={form.formState.isSubmitting} className="w-full">
                <Briefcase className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {form.formState.isSubmitting ? "Submitting..." : "Submit Application"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
