"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Save, Send } from "lucide-react";

import {
  Step1BasicsSection,
  Step2DescriptionSection,
  Step3LocationSection,
  Step4BudgetSection,
  Step5SkillsSection,
  Step6MilestonesSection,
  Step7AttachmentsSection,
  Step8ReviewSection,
  type WizardDraftFormValues,
} from "@/components/projects/wizard-step-forms";
import { ErrorState } from "@/components/shared/error-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { marketplaceApi } from "@/lib/api/marketplace";
import { cn } from "@/lib/utils";
import {
  PROJECT_WIZARD_STEPS,
  step1BasicsSchema,
  step2DescriptionSchema,
  step3LocationSchema,
  step4BudgetTimelineSchema,
  step5SkillsSchema,
  validateMilestonesWithinBudget,
} from "@/lib/validation/projects";
import { useProjectWizardStore } from "@/stores/use-project-wizard-store";
import type { AttachmentSummaryResponse, CategoryResponse, ProjectResponse } from "@/types/marketplace";

const INITIAL_VALUES: WizardDraftFormValues = {
  title: "",
  category_id: "",
  service_mode: "onsite",
  description: "",
  scope_of_work: "",
  objectives: "",
  country_code: "IN",
  address_line: "",
  city: "",
  region_state: "",
  postal_code: "",
  latitude: "",
  longitude: "",
  location_confirmed: false,
  estimated_start_date: "",
  expected_completion_date: "",
  application_deadline_at: "",
  required_skills: [],
  experience_level: "intermediate",
  qualifications: "",
  additional_requirements: "",
  milestones: [],
  attachments: [],
  privacy_acknowledged: false,
  terms_acknowledged: false,
};

function mapProjectToFormValues(project: ProjectResponse): WizardDraftFormValues {
  return {
    title: project.title,
    category_id: project.category_id,
    service_mode: (project.service_mode as "remote" | "onsite" | "hybrid") || "onsite",
    description: project.description || "",
    scope_of_work: project.scope_of_work || "",
    objectives: project.objectives || "",
    country_code: project.country_code || "IN",
    address_line: project.address_line || "",
    city: project.city || "",
    region_state: project.region_state || "",
    postal_code: project.postal_code || "",
    latitude: project.latitude !== null && project.latitude !== undefined ? String(project.latitude) : "",
    longitude: project.longitude !== null && project.longitude !== undefined ? String(project.longitude) : "",
    location_confirmed: Boolean(project.location_confirmed),
    estimated_start_date: project.estimated_start_date ?? "",
    expected_completion_date: project.expected_completion_date ?? "",
    application_deadline_at: project.application_deadline_at
      ? project.application_deadline_at.slice(0, 10)
      : "",
    required_skills: project.required_skills ?? [],
    experience_level: (project.experience_level as "entry" | "intermediate" | "expert") || "intermediate",
    qualifications: project.qualifications || "",
    additional_requirements: project.additional_requirements || "",
    milestones: project.draft_milestones ?? [],
    attachments: project.attachments ?? [],
    privacy_acknowledged: Boolean(project.privacy_acknowledged),
    terms_acknowledged: Boolean(project.terms_acknowledged),
  };
}

export function ProjectWizard({ initialProjectId }: { initialProjectId?: string | null }) {
  const searchParams = useSearchParams();
  const resolvedProjectId = initialProjectId ?? searchParams.get("projectId");
  const { toast } = useToast();

  const {
    project,
    activeStep,
    saveStatus,
    lastError,
    isDirty,
    isSubmitting,
    setActiveStep,
    setDirty,
    setSaveStatus,
    setSubmitting,
    hydrateProject,
    updateProjectSnapshot,
    resetWizard,
  } = useProjectWizardStore();

  const [categories, setCategories] = React.useState<CategoryResponse[]>([]);
  const [values, setValues] = React.useState<WizardDraftFormValues>(INITIAL_VALUES);

  const selectedCategory = categories.find((c) => c.id === values.category_id);
  const isElectricalCategory = selectedCategory?.slug === "electrical";
  const visibleSteps = isElectricalCategory
    ? PROJECT_WIZARD_STEPS.filter((s) => s.step !== 5 && s.step !== 6)
    : PROJECT_WIZARD_STEPS;
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [bootLoading, setBootLoading] = React.useState(true);
  const [bootError, setBootError] = React.useState<string | null>(null);

  // Ref guard prevents overlapping auto-save mutations from racing on expected_version.
  const saveQueueRef = React.useRef<Promise<ProjectResponse | null>>(Promise.resolve(null));
  const latestValuesRef = React.useRef(values);
  React.useEffect(() => {
    latestValuesRef.current = values;
  }, [values]);

  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const cats = await marketplaceApi.listCategories();
        if (!active) return;
        setCategories(cats);
        if (resolvedProjectId) {
          const existing = await marketplaceApi.getProject(resolvedProjectId);
          if (!active) return;
          hydrateProject(existing);
          setValues(mapProjectToFormValues(existing));
        } else {
          resetWizard();
          setValues((prev) => ({
            ...INITIAL_VALUES,
            category_id: cats[0]?.id ?? prev.category_id,
          }));
        }
        if (active) setBootError(null);
      } catch (err) {
        if (active) {
          setBootError(err instanceof Error ? err.message : "Failed to initialize project wizard.");
        }
      } finally {
        if (active) setBootLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [resolvedProjectId, hydrateProject, resetWizard, reloadTick]);

  React.useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const handleFieldChange = <K extends keyof WizardDraftFormValues>(
    key: K,
    val: WizardDraftFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    setFieldErrors((prev) => {
      if (!prev[String(key)]) return prev;
      const copy = { ...prev };
      delete copy[String(key)];
      return copy;
    });
    setDirty(true);
  };

  const validateStepValues = React.useCallback(
    (step: number, v: WizardDraftFormValues): Record<string, string> => {
    const errors: Record<string, string> = {};
    const collectZod = (res: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) => {
      if (!res.success && res.error) {
        for (const issue of res.error.issues) {
          const key = String(issue.path[0] ?? "form");
          if (!errors[key]) errors[key] = issue.message;
        }
      }
    };

    if (step === 1) {
      collectZod(
        step1BasicsSchema.safeParse({
          title: v.title,
          category_id: v.category_id,
          service_mode: v.service_mode,
        }),
      );
    } else if (step === 2) {
      collectZod(
        isElectricalCategory
          ? step2DescriptionSchema.pick({ description: true }).safeParse({
              description: v.description,
            })
          : step2DescriptionSchema.safeParse({
              description: v.description,
              scope_of_work: v.scope_of_work,
              objectives: v.objectives,
            }),
      );
    } else if (step === 3) {
      collectZod(
        step3LocationSchema.safeParse({
          country_code: v.country_code,
          address_line: v.address_line,
          city: v.city,
          region_state: v.region_state,
          postal_code: v.postal_code,
          latitude: v.latitude,
          longitude: v.longitude,
          location_confirmed: v.location_confirmed,
        }),
      );
    } else if (step === 4) {
      collectZod(
        step4BudgetTimelineSchema.safeParse({
          estimated_start_date: v.estimated_start_date,
          expected_completion_date: v.expected_completion_date,
          application_deadline_at: v.application_deadline_at,
        }),
      );
    } else if (step === 5) {
      collectZod(
        step5SkillsSchema.safeParse({
          required_skills: v.required_skills,
          experience_level: v.experience_level,
          qualifications: v.qualifications,
          additional_requirements: v.additional_requirements,
        }),
      );
    } else if (step === 6) {
      const check = validateMilestonesWithinBudget(v.milestones);
      if (!check.valid && check.error) {
        errors.milestones = check.error;
      }
    }
    return errors;
  }, [isElectricalCategory]);

  const persistStep = React.useCallback(
    async (step: number, v: WizardDraftFormValues, options: { silent?: boolean } = {}): Promise<ProjectResponse | null> => {
      const validationErrors = validateStepValues(step, v);
      if (Object.keys(validationErrors).length > 0) {
        if (!options.silent) setFieldErrors(validationErrors);
        return null;
      }

      const task = saveQueueRef.current.then(async (): Promise<ProjectResponse | null> => {
        const current = useProjectWizardStore.getState().project;
        setSaveStatus("Saving");

        try {
          if (!current) {
            if (step !== 1) return null;
            const created = await marketplaceApi.createProjectDraft({
              title: v.title.trim(),
              category_id: v.category_id,
              service_mode: v.service_mode,
            });
            const step1Saved = await marketplaceApi.patchProjectStep(created.id, 1, {
              title: v.title.trim(),
              category_id: v.category_id,
              service_mode: v.service_mode,
              expected_version: created.version,
            });
            updateProjectSnapshot(step1Saved);
            return step1Saved;
          }

          let payload: Record<string, unknown> = { expected_version: current.version };
          if (step === 1) {
            payload = {
              ...payload,
              title: v.title.trim(),
              category_id: v.category_id,
              service_mode: v.service_mode,
            };
          } else if (step === 2) {
            payload = {
              ...payload,
              description: v.description.trim(),
              scope_of_work: isElectricalCategory
                ? v.description.trim()
                : v.scope_of_work.trim(),
              objectives: isElectricalCategory ? null : v.objectives.trim() || null,
            };
          } else if (step === 3) {
            payload = {
              ...payload,
              country_code: v.country_code.trim().toUpperCase(),
              address_line: v.address_line.trim(),
              city: v.city.trim(),
              region_state: v.region_state.trim(),
              postal_code: v.postal_code.trim(),
              latitude: v.latitude ? Number(v.latitude) : null,
              longitude: v.longitude ? Number(v.longitude) : null,
              location_confirmed: v.location_confirmed,
            };
          } else if (step === 4) {
            payload = {
              ...payload,
              estimated_start_date: v.estimated_start_date || null,
              expected_completion_date: v.expected_completion_date || null,
              application_deadline_at: v.application_deadline_at
                ? `${v.application_deadline_at}T23:59:59Z`
                : null,
            };
          } else if (step === 5) {
            payload = {
              ...payload,
              required_skills: v.required_skills,
              experience_level: v.experience_level,
              qualifications: v.qualifications.trim() || null,
              additional_requirements: v.additional_requirements.trim() || null,
            };
          } else if (step === 6) {
            payload = {
              ...payload,
              milestones: v.milestones.map((m, idx) => ({
                title: m.title.trim(),
                description: m.description?.trim() || null,
                due_date: m.due_date || null,
                sequence_no: idx + 1,
              })),
            };
          } else if (step === 7) {
            payload = {
              ...payload,
              attachment_ids: v.attachments.map((a) => a.id),
            };
          } else if (step === 8) {
            payload = {
              ...payload,
              privacy_acknowledged: v.privacy_acknowledged,
              terms_acknowledged: v.terms_acknowledged,
            };
          }

          const updated = await marketplaceApi.patchProjectStep(current.id, step, payload);
          updateProjectSnapshot(updated);
          if (updated.reverted_to_review) {
            toast({
              title: "Project returned to moderation queue",
              description: "Material edits trigger automatic re-review (BR-001).",
            });
          }
          return updated;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Auto-save failed.";
          setSaveStatus("Save failed", msg);
          if (!options.silent) {
            toast({ title: "Save failed", description: msg, variant: "destructive" });
          }
          return null;
        }
      });

      saveQueueRef.current = task;
      return task;
    },
    [isElectricalCategory, setSaveStatus, toast, updateProjectSnapshot, validateStepValues],
  );

  // Debounced auto-save whenever current step values change and draft is dirty.
  React.useEffect(() => {
    if (!isDirty || bootLoading) return;
    if (!project && activeStep !== 1) return;
    if (activeStep === 8) return;

    const timer = setTimeout(() => {
      void persistStep(activeStep, latestValuesRef.current, { silent: true });
    }, 1200);
    return () => clearTimeout(timer);
  }, [values, isDirty, bootLoading, project, activeStep, persistStep]);

  const handleAttachmentsChange = (next: AttachmentSummaryResponse[]) => {
    setValues((prev) => ({ ...prev, attachments: next }));
    if (project) {
      void persistStep(7, { ...latestValuesRef.current, attachments: next }, { silent: true });
    }
  };

  const handleContinue = async () => {
    const saved = await persistStep(activeStep, values, { silent: false });
    if (saved) {
      setFieldErrors({});
      if (isElectricalCategory && activeStep === 4) {
        try {
          await marketplaceApi.patchProjectStep(saved.id, 5, {
            expected_version: saved.version,
            required_skills:
              values.required_skills.length > 0 ? values.required_skills : ["Electrical Services"],
            experience_level: values.experience_level || "intermediate",
            qualifications: null,
            additional_requirements: null,
          });
        } catch {
          // If step 5 auto-seed fails, surface on Step 8 submit.
        }
        setActiveStep(7);
        return;
      }
      setActiveStep(Math.min(8, activeStep + 1));
    }
  };

  const handleSubmitForReview = async () => {
    if (!project) return;
    if (!values.privacy_acknowledged || !values.terms_acknowledged) {
      setFieldErrors({ submit: "Accept both contact privacy and marketplace terms to submit." });
      return;
    }
    setSubmitting(true);
    setFieldErrors({});
    try {
      const submitted = await marketplaceApi.submitProject(project.id, {
        privacy_acknowledged: values.privacy_acknowledged,
        terms_acknowledged: values.terms_acknowledged,
        expected_version: project.version,
      });
      updateProjectSnapshot(submitted);
      setSaveStatus("Under review");
      toast({
        title: "Project submitted for moderation",
        description: `${submitted.project_ref} is now UNDER_REVIEW.`,
        variant: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to submit project.";
      setFieldErrors({ submit: msg });
      toast({ title: "Submission blocked", description: msg, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  if (bootLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (bootError) {
    return (
      <ErrorState
        title="Could not open project wizard"
        message={bootError}
        onRetry={() => {
          setBootLoading(true);
          setBootError(null);
          setReloadTick((t) => t + 1);
        }}
      />
    );
  }

  const readOnlyLocked = project?.lifecycle_status === "REJECTED" || project?.lifecycle_status === "CLOSED";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-4 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl font-bold text-brand-primary">
              {project ? project.project_ref : "New Project Draft"}
            </h1>
            <StatusBadge status={project?.lifecycle_status ?? "draft"} />
            <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-xs text-brand-secondary">
              {saveStatus}
            </span>
          </div>
          {lastError ? <p className="mt-1 text-xs text-destructive">{lastError}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/client/dashboard">Back to Dashboard</Link>
          </Button>
          {activeStep < 8 && !readOnlyLocked ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void persistStep(activeStep, values, { silent: false })}
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Draft
            </Button>
          ) : null}
        </div>
      </div>

      {project?.lifecycle_status === "PUBLISHED" ? (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This project is live (PUBLISHED). Editing material fields (title, scope, location, budget, skills, or milestones) automatically returns it to UNDER_REVIEW (BR-001).
          </span>
        </div>
      ) : null}

      {project?.lifecycle_status === "CHANGES_REQUESTED" && project.latest_moderation_note ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="font-semibold">Reviewer Requested Changes:</p>
          <p className="mt-1">{project.latest_moderation_note}</p>
        </div>
      ) : null}

      {/* Stepper */}
      <nav
        aria-label="Project wizard steps"
        className={cn(
          "grid grid-cols-2 gap-2 sm:grid-cols-3",
          isElectricalCategory ? "lg:grid-cols-6" : "lg:grid-cols-8",
        )}
      >
        {visibleSteps.map((s, idx) => {
          const completed = project?.completed_steps.includes(s.step) ?? false;
          const active = activeStep === s.step;
          const canJump = Boolean(project) || s.step === 1;
          return (
            <button
              key={s.step}
              type="button"
              disabled={!canJump}
              onClick={() => setActiveStep(s.step)}
              className={cn(
                "flex items-center justify-between gap-1.5 rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors disabled:opacity-50",
                active
                  ? "border-brand-primary bg-brand-primary text-white"
                  : completed
                    ? "border-brand-teal/40 bg-brand-teal/10 text-brand-primary"
                    : "border-border bg-white text-brand-secondary hover:bg-brand-surface",
              )}
            >
              <span className="truncate">
                {idx + 1}. {s.step === 2 && isElectricalCategory ? "Description" : s.shortLabel}
              </span>
              {completed && !active ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-teal" /> : null}
            </button>
          );
        })}
      </nav>

      {/* Active Step Form */}
      <div className="rounded-lg border border-border bg-white p-6 shadow-sm space-y-6">
        <div className="border-b border-border pb-3">
          <h2 className="font-heading text-lg font-semibold text-brand-primary">
            Step{" "}
            {Math.max(
              1,
              visibleSteps.findIndex((s) => s.step === activeStep) + 1,
            )}{" "}
            of {visibleSteps.length} —{" "}
            {activeStep === 2 && isElectricalCategory
              ? "Project Description"
              : PROJECT_WIZARD_STEPS[activeStep - 1]?.title}
          </h2>
        </div>

        {activeStep === 1 ? (
          <Step1BasicsSection
            values={values}
            onFieldChange={handleFieldChange}
            fieldErrors={fieldErrors}
            categories={categories}
          />
        ) : null}
        {activeStep === 2 ? (
          <Step2DescriptionSection
            values={values}
            onFieldChange={handleFieldChange}
            fieldErrors={fieldErrors}
            hideScopeAndObjectives={isElectricalCategory}
          />
        ) : null}
        {activeStep === 3 ? (
          <Step3LocationSection values={values} onFieldChange={handleFieldChange} fieldErrors={fieldErrors} />
        ) : null}
        {activeStep === 4 ? (
          <Step4BudgetSection values={values} onFieldChange={handleFieldChange} fieldErrors={fieldErrors} />
        ) : null}
        {activeStep === 5 ? (
          <Step5SkillsSection values={values} onFieldChange={handleFieldChange} fieldErrors={fieldErrors} />
        ) : null}
        {activeStep === 6 ? (
          <Step6MilestonesSection values={values} onFieldChange={handleFieldChange} fieldErrors={fieldErrors} />
        ) : null}
        {activeStep === 7 ? (
          <Step7AttachmentsSection
            projectId={project?.id ?? null}
            attachments={values.attachments}
            onAttachmentsChange={handleAttachmentsChange}
            disabled={readOnlyLocked}
          />
        ) : null}
        {activeStep === 8 ? (
          <Step8ReviewSection
            values={values}
            completedSteps={project?.completed_steps ?? []}
            onFieldChange={handleFieldChange}
            fieldErrors={fieldErrors}
            isElectrical={isElectricalCategory}
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={activeStep === 1}
            onClick={() => {
              if (isElectricalCategory && activeStep === 7) {
                setActiveStep(4);
                return;
              }
              setActiveStep(Math.max(1, activeStep - 1));
            }}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </Button>

          {activeStep < 8 ? (
            <Button type="button" disabled={readOnlyLocked} onClick={() => void handleContinue()}>
              Save & Continue
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="teal"
              disabled={readOnlyLocked || !project || project.lifecycle_status === "UNDER_REVIEW"}
              isLoading={isSubmitting}
              onClick={() => void handleSubmitForReview()}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Submit Project for Review
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
