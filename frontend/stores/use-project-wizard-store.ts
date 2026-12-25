"use client";

import { create } from "zustand";

import type { ProjectResponse } from "@/types/marketplace";

export type WizardSaveBadgeStatus =
  | "Draft"
  | "Saving"
  | "Saved"
  | "Save failed"
  | "Submitted"
  | "Under review"
  | "Changes requested"
  | "Published"
  | "Rejected";

interface ProjectWizardState {
  project: ProjectResponse | null;
  activeStep: number;
  saveStatus: WizardSaveBadgeStatus;
  lastSavedAt: string | null;
  lastError: string | null;
  isDirty: boolean;
  isSubmitting: boolean;
  activeProjectIdGuard: string | null;
  setActiveStep: (step: number) => void;
  setDirty: (dirty: boolean) => void;
  setSaveStatus: (status: WizardSaveBadgeStatus, error?: string | null) => void;
  setSubmitting: (submitting: boolean) => void;
  hydrateProject: (project: ProjectResponse, targetStep?: number) => void;
  updateProjectSnapshot: (project: ProjectResponse) => void;
  resetWizard: () => void;
}

export function deriveBadgeStatusFromProject(project: ProjectResponse | null): WizardSaveBadgeStatus {
  if (!project) return "Draft";
  switch (project.lifecycle_status) {
    case "UNDER_REVIEW":
      return "Under review";
    case "CHANGES_REQUESTED":
      return "Changes requested";
    case "PUBLISHED":
      return "Published";
    case "REJECTED":
      return "Rejected";
    default:
      return "Saved";
  }
}

export const useProjectWizardStore = create<ProjectWizardState>((set) => ({
  project: null,
  activeStep: 1,
  saveStatus: "Draft",
  lastSavedAt: null,
  lastError: null,
  isDirty: false,
  isSubmitting: false,
  activeProjectIdGuard: null,
  setActiveStep: (step) =>
    set({
      activeStep: Math.min(8, Math.max(1, step)),
    }),
  setDirty: (isDirty) => set({ isDirty }),
  setSaveStatus: (saveStatus, error = null) =>
    set((state) => ({
      saveStatus,
      lastError: error,
      lastSavedAt: saveStatus === "Saved" ? new Date().toISOString() : state.lastSavedAt,
    })),
  setSubmitting: (isSubmitting) => set({ isSubmitting }),
  hydrateProject: (project, targetStep) =>
    set((state) => {
      const nextStep =
        targetStep ??
        (project.completed_steps.length > 0
          ? Math.min(8, Math.max(...project.completed_steps) + 1)
          : state.activeStep);
      return {
        project,
        activeProjectIdGuard: project.id,
        activeStep: Math.min(8, Math.max(1, nextStep)),
        saveStatus: deriveBadgeStatusFromProject(project),
        lastSavedAt: project.updated_at,
        lastError: null,
        isDirty: false,
      };
    }),
  updateProjectSnapshot: (project) =>
    set((state) => {
      // Prevent stale response from an earlier draft overwriting a newly opened draft.
      if (state.activeProjectIdGuard && state.activeProjectIdGuard !== project.id) {
        return state;
      }
      return {
        project,
        activeProjectIdGuard: project.id,
        saveStatus: deriveBadgeStatusFromProject(project),
        lastSavedAt: project.updated_at ?? new Date().toISOString(),
        lastError: null,
        isDirty: false,
      };
    }),
  resetWizard: () =>
    set({
      project: null,
      activeStep: 1,
      saveStatus: "Draft",
      lastSavedAt: null,
      lastError: null,
      isDirty: false,
      isSubmitting: false,
      activeProjectIdGuard: null,
    }),
}));
