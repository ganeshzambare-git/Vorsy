"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, MapPin, Plus, ShieldAlert, Trash2 } from "lucide-react";

import { DatePicker } from "@/components/forms/date-picker";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QuarantineUploader } from "@/components/uploads/quarantine-uploader";
import type {
  AttachmentSummaryResponse,
  CategoryResponse,
  DraftMilestoneItem,
} from "@/types/marketplace";

export interface WizardDraftFormValues {
  title: string;
  category_id: string;
  service_mode: "remote" | "onsite" | "hybrid";
  description: string;
  scope_of_work: string;
  objectives: string;
  country_code: string;
  address_line: string;
  city: string;
  region_state: string;
  postal_code: string;
  latitude: string;
  longitude: string;
  location_confirmed: boolean;
  estimated_start_date: string;
  expected_completion_date: string;
  application_deadline_at: string;
  required_skills: string[];
  experience_level: "entry" | "intermediate" | "expert";
  qualifications: string;
  additional_requirements: string;
  milestones: DraftMilestoneItem[];
  attachments: AttachmentSummaryResponse[];
  privacy_acknowledged: boolean;
  terms_acknowledged: boolean;
}

interface CommonStepProps {
  values: WizardDraftFormValues;
  onFieldChange: <K extends keyof WizardDraftFormValues>(key: K, val: WizardDraftFormValues[K]) => void;
  fieldErrors: Record<string, string>;
}

export function Step1BasicsSection({
  values,
  onFieldChange,
  fieldErrors,
  categories,
}: CommonStepProps & { categories: CategoryResponse[] }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="wiz_title">Project Title *</Label>
        <Input
          id="wiz_title"
          placeholder="e.g. Commercial 3-Phase Electrical Panel Installation & Testing"
          value={values.title}
          hasError={Boolean(fieldErrors.title)}
          onChange={(e) => onFieldChange("title", e.target.value)}
        />
        {fieldErrors.title ? <p className="text-xs text-destructive">{fieldErrors.title}</p> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="wiz_category">Service Category *</Label>
          <Select value={values.category_id} onValueChange={(v) => onFieldChange("category_id", v)}>
            <SelectTrigger id="wiz_category">
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.id}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldErrors.category_id ? (
            <p className="text-xs text-destructive">{fieldErrors.category_id}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="wiz_service_mode">Execution Mode *</Label>
          <Select
            value={values.service_mode}
            onValueChange={(v) => onFieldChange("service_mode", v as "remote" | "onsite" | "hybrid")}
          >
            <SelectTrigger id="wiz_service_mode">
              <SelectValue placeholder="Select mode" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="onsite">On-Site</SelectItem>
              <SelectItem value="hybrid">Hybrid</SelectItem>
              <SelectItem value="remote">Remote</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

export function Step2DescriptionSection({
  values,
  onFieldChange,
  fieldErrors,
  hideScopeAndObjectives = false,
}: CommonStepProps & { hideScopeAndObjectives?: boolean }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="wiz_description">Project Description *</Label>
        <textarea
          id="wiz_description"
          rows={4}
          value={values.description}
          onChange={(e) => onFieldChange("description", e.target.value)}
          placeholder="Describe the site context, work requirements, and safety constraints (min 20 chars)..."
          className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
        />
        {fieldErrors.description ? (
          <p className="text-xs text-destructive">{fieldErrors.description}</p>
        ) : null}
      </div>

      {!hideScopeAndObjectives ? (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="wiz_scope">Scope of Work *</Label>
            <textarea
              id="wiz_scope"
              rows={4}
              value={values.scope_of_work}
              onChange={(e) => onFieldChange("scope_of_work", e.target.value)}
              placeholder="List deliverables, testing requirements, materials ownership, and inspection criteria..."
              className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
            />
            {fieldErrors.scope_of_work ? (
              <p className="text-xs text-destructive">{fieldErrors.scope_of_work}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wiz_objectives">Project Objectives (Optional)</Label>
            <textarea
              id="wiz_objectives"
              rows={2}
              value={values.objectives}
              onChange={(e) => onFieldChange("objectives", e.target.value)}
              placeholder="Key operational or compliance outcomes..."
              className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

export function Step3LocationSection({ values, onFieldChange, fieldErrors }: CommonStepProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="wiz_address_line">Street / Site Address *</Label>
        <Input
          id="wiz_address_line"
          placeholder="Plot 14, Industrial Estate Phase II"
          value={values.address_line}
          hasError={Boolean(fieldErrors.address_line)}
          onChange={(e) => onFieldChange("address_line", e.target.value)}
        />
        {fieldErrors.address_line ? (
          <p className="text-xs text-destructive">{fieldErrors.address_line}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="wiz_city">City *</Label>
          <Input id="wiz_city" value={values.city} hasError={Boolean(fieldErrors.city)} onChange={(e) => onFieldChange("city", e.target.value)} />
          {fieldErrors.city ? <p className="text-xs text-destructive">{fieldErrors.city}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wiz_state">State *</Label>
          <Input id="wiz_state" value={values.region_state} hasError={Boolean(fieldErrors.region_state)} onChange={(e) => onFieldChange("region_state", e.target.value)} />
          {fieldErrors.region_state ? <p className="text-xs text-destructive">{fieldErrors.region_state}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wiz_pin">PIN Code *</Label>
          <Input id="wiz_pin" className="font-mono" placeholder="411019" value={values.postal_code} hasError={Boolean(fieldErrors.postal_code)} onChange={(e) => onFieldChange("postal_code", e.target.value)} />
          {fieldErrors.postal_code ? <p className="text-xs text-destructive">{fieldErrors.postal_code}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wiz_country">Country *</Label>
          <Input id="wiz_country" maxLength={2} className="font-mono uppercase" value={values.country_code} hasError={Boolean(fieldErrors.country_code)} onChange={(e) => onFieldChange("country_code", e.target.value)} />
          {fieldErrors.country_code ? <p className="text-xs text-destructive">{fieldErrors.country_code}</p> : null}
        </div>
      </div>

      <div className="rounded-md border border-border bg-brand-surface/70 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-brand-primary">
          <MapPin className="h-4 w-4 text-brand-teal" aria-hidden="true" />
          <span>Map Pin Coordinates (Manual Entry — No External Map SDK Configured)</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="wiz_lat">Latitude (Optional)</Label>
            <Input id="wiz_lat" className="font-mono" placeholder="18.6298" value={values.latitude} hasError={Boolean(fieldErrors.latitude)} onChange={(e) => onFieldChange("latitude", e.target.value)} />
            {fieldErrors.latitude ? <p className="text-xs text-destructive">{fieldErrors.latitude}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wiz_lng">Longitude (Optional)</Label>
            <Input id="wiz_lng" className="font-mono" placeholder="73.7997" value={values.longitude} hasError={Boolean(fieldErrors.longitude)} onChange={(e) => onFieldChange("longitude", e.target.value)} />
            {fieldErrors.longitude ? <p className="text-xs text-destructive">{fieldErrors.longitude}</p> : null}
          </div>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-brand-primary">
          <Checkbox
            id="wiz_location_confirmed"
            checked={values.location_confirmed}
            onCheckedChange={(checked) => onFieldChange("location_confirmed", Boolean(checked))}
          />
          <span>I confirm the site location and PIN code are accurate. (Full street address remains hidden per Contact Privacy settings.)</span>
        </label>
        {fieldErrors.location_confirmed ? (
          <p className="text-xs text-destructive">{fieldErrors.location_confirmed}</p>
        ) : null}
      </div>
    </div>
  );
}

export function Step4BudgetSection({ values, onFieldChange, fieldErrors }: CommonStepProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="wiz_start_date">Estimated Start Date</Label>
          <DatePicker
            id="wiz_start_date"
            value={values.estimated_start_date}
            onChange={(v) => onFieldChange("estimated_start_date", v)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wiz_end_date">Expected Completion Date</Label>
          <DatePicker
            id="wiz_end_date"
            value={values.expected_completion_date}
            hasError={Boolean(fieldErrors.expected_completion_date)}
            onChange={(v) => onFieldChange("expected_completion_date", v)}
          />
          {fieldErrors.expected_completion_date ? (
            <p className="text-xs text-destructive">{fieldErrors.expected_completion_date}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wiz_deadline">Application Deadline</Label>
          <DatePicker
            id="wiz_deadline"
            value={values.application_deadline_at}
            onChange={(v) => onFieldChange("application_deadline_at", v)}
          />
        </div>
      </div>
    </div>
  );
}

export function Step5SkillsSection({ values, onFieldChange, fieldErrors }: CommonStepProps) {
  const [skillInput, setSkillInput] = React.useState("");

  const addSkill = () => {
    const trimmed = skillInput.trim();
    if (!trimmed) return;
    if (!values.required_skills.includes(trimmed)) {
      onFieldChange("required_skills", [...values.required_skills, trimmed]);
    }
    setSkillInput("");
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="wiz_skill_input">Required Skills *</Label>
        <div className="flex gap-2">
          <Input
            id="wiz_skill_input"
            placeholder="e.g. HT Panel Wiring, LT Distribution"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSkill();
              }
            }}
          />
          <Button type="button" variant="secondary" onClick={addSkill}>
            Add Skill
          </Button>
        </div>
        {fieldErrors.required_skills ? (
          <p className="text-xs text-destructive">{fieldErrors.required_skills}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          {values.required_skills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-brand-surface px-3 py-1 text-xs font-medium text-brand-primary"
            >
              {skill}
              <button
                type="button"
                aria-label={`Remove skill ${skill}`}
                onClick={() =>
                  onFieldChange(
                    "required_skills",
                    values.required_skills.filter((s) => s !== skill),
                  )
                }
                className="text-muted-foreground hover:text-destructive"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="wiz_exp_level">Experience Level *</Label>
          <Select
            value={values.experience_level}
            onValueChange={(v) => onFieldChange("experience_level", v as "entry" | "intermediate" | "expert")}
          >
            <SelectTrigger id="wiz_exp_level">
              <SelectValue placeholder="Experience level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="entry">Entry Level</SelectItem>
              <SelectItem value="intermediate">Intermediate</SelectItem>
              <SelectItem value="expert">Expert / Licensed</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wiz_qual">Licenses & Qualifications</Label>
          <Input
            id="wiz_qual"
            placeholder="e.g. PWD Electrical Contractor License"
            value={values.qualifications}
            onChange={(e) => onFieldChange("qualifications", e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="wiz_extra_req">Additional Site Requirements</Label>
        <textarea
          id="wiz_extra_req"
          rows={2}
          value={values.additional_requirements}
          onChange={(e) => onFieldChange("additional_requirements", e.target.value)}
          className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-brand-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
        />
      </div>
    </div>
  );
}

export function Step6MilestonesSection({ values, onFieldChange, fieldErrors }: CommonStepProps) {
  const updateRow = (index: number, patch: Partial<DraftMilestoneItem>) => {
    const next = values.milestones.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    onFieldChange("milestones", next);
  };

  const addRow = () => {
    onFieldChange("milestones", [
      ...values.milestones,
      {
        title: "",
        description: "",
        due_date: "",
        sequence_no: values.milestones.length + 1,
      },
    ]);
  };

  const moveRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= values.milestones.length) return;
    const copy = [...values.milestones];
    const [removed] = copy.splice(index, 1);
    if (!removed) return;
    copy.splice(target, 0, removed);
    onFieldChange(
      "milestones",
      copy.map((item, idx) => ({ ...item, sequence_no: idx + 1 })),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-brand-surface p-3 text-xs">
        <div>
          <span className="text-muted-foreground">Planned Deliverable Milestones: </span>
          <span className="font-mono font-semibold text-brand-primary">
            {values.milestones.length}
          </span>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={addRow}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Milestone
        </Button>
      </div>

      {fieldErrors.milestones ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {fieldErrors.milestones}
        </p>
      ) : null}

      {values.milestones.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          No deliverable milestones defined yet. Add structured deliverable checkpoints cleanly.
        </p>
      ) : (
        <div className="space-y-3">
          {values.milestones.map((ms, idx) => (
            <div key={`ms-${idx}`} className="rounded-md border border-border bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-brand-teal">
                  Milestone #{idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Move milestone ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => moveRow(idx, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Move milestone ${idx + 1} down`}
                    disabled={idx === values.milestones.length - 1}
                    onClick={() => moveRow(idx, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove milestone ${idx + 1}`}
                    onClick={() =>
                      onFieldChange(
                        "milestones",
                        values.milestones
                          .filter((_, i) => i !== idx)
                          .map((item, i) => ({ ...item, sequence_no: i + 1 })),
                      )
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor={`ms_title_${idx}`}>Title *</Label>
                  <Input
                    id={`ms_title_${idx}`}
                    value={ms.title}
                    onChange={(e) => updateRow(idx, { title: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`ms_due_${idx}`}>Due Date</Label>
                  <DatePicker
                    id={`ms_due_${idx}`}
                    value={ms.due_date ?? ""}
                    onChange={(v) => updateRow(idx, { due_date: v || null })}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor={`ms_desc_${idx}`}>Deliverable Notes</Label>
                <Input
                  id={`ms_desc_${idx}`}
                  value={ms.description ?? ""}
                  onChange={(e) => updateRow(idx, { description: e.target.value })}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Step7AttachmentsSection({
  projectId,
  attachments,
  onAttachmentsChange,
  disabled,
}: {
  projectId: string | null;
  attachments: AttachmentSummaryResponse[];
  onAttachmentsChange: (next: AttachmentSummaryResponse[]) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-3">
      {!projectId ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          Complete and save Step 1 first so attachments bind directly to your project draft ID.
        </p>
      ) : null}
      <QuarantineUploader
        entityType="project"
        entityId={projectId}
        attachments={attachments}
        onAttachmentsChange={onAttachmentsChange}
        disabled={disabled || !projectId}
      />
    </div>
  );
}

export function Step8ReviewSection({
  values,
  completedSteps,
  onFieldChange,
  fieldErrors,
  isElectrical = false,
}: CommonStepProps & { completedSteps: number[]; isElectrical?: boolean }) {
  const hasUnsafeFiles = values.attachments.some((att) => att.scan_status !== "clean");
  const requiredSteps = isElectrical ? [1, 2, 3, 4] : [1, 2, 3, 4, 5];
  const missingSteps = requiredSteps.filter((s) => !completedSteps.includes(s));

  return (
    <div className="space-y-5">
      {hasUnsafeFiles ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            All uploaded attachments must pass ClamAV malware scanning (status: Clean) before submission.
          </span>
        </div>
      ) : null}

      {missingSteps.length > 0 ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          Mandatory steps still incomplete: {missingSteps.join(", ")}. Save each step before submitting.
        </div>
      ) : null}

      <div className="grid gap-4 rounded-md border border-border bg-brand-surface/50 p-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Project Title</p>
          <p className="font-semibold text-brand-primary">{values.title || "—"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Location</p>
          <p className="font-medium text-brand-primary">
            {[values.city, values.region_state, values.postal_code, values.country_code]
              .filter(Boolean)
              .join(", ") || "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Service Mode</p>
          <p className="font-medium capitalize text-brand-primary">
            {values.service_mode || "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">
            {isElectrical ? "Attachments" : "Milestones & Attachments"}
          </p>
          <p className="font-medium text-brand-primary">
            {isElectrical
              ? `${values.attachments.length} attachments`
              : `${values.milestones.length} milestones · ${values.attachments.length} attachments`}
          </p>
        </div>
      </div>

      {values.attachments.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {values.attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-2 rounded border border-border bg-white px-2.5 py-1 text-xs"
            >
              <span className="truncate max-w-[180px]">{att.original_filename}</span>
              <StatusBadge status={att.scan_status} />
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-3 rounded-md border border-border bg-white p-4">
        <label className="flex items-start gap-2.5 text-sm text-brand-primary">
          <Checkbox
            id="wiz_privacy_ack"
            checked={values.privacy_acknowledged}
            onCheckedChange={(checked) => onFieldChange("privacy_acknowledged", Boolean(checked))}
          />
          <span>
            I acknowledge VORKSY contact privacy governance rules: personal phone/address remain controlled and masked unless explicitly enabled.
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-brand-primary">
          <Checkbox
            id="wiz_terms_ack"
            checked={values.terms_acknowledged}
            onCheckedChange={(checked) => onFieldChange("terms_acknowledged", Boolean(checked))}
          />
          <span>
            I confirm this project scope complies with VORKSY Marketplace Terms & Moderation Guidelines.
          </span>
        </label>
        {fieldErrors.submit ? <p className="text-xs text-destructive">{fieldErrors.submit}</p> : null}
      </div>
    </div>
  );
}
