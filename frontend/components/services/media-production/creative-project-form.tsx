"use client";

import * as React from "react";
import { Link2, Plus, Send, Trash2 } from "lucide-react";

import { AddressFields } from "@/components/forms/address-fields";
import { CharacterCounter } from "@/components/forms/character-counter";
import { ConstraintChecklist } from "@/components/forms/constraint-checklist";
import { ContactFields } from "@/components/forms/contact-fields";
import { DatePicker } from "@/components/forms/date-picker";
import { FormField, FormSection } from "@/components/forms/form-field";
import { ServiceMultiFileUpload } from "@/components/forms/multi-file-upload";
import { ServiceAuthGate } from "@/components/forms/service-auth-gate";
import {
  SubmissionStatusBanner,
  type SubmissionBannerState,
} from "@/components/forms/submission-status";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { submitServiceVerticalProject } from "@/lib/api/service-intake";
import {
  evaluateMediaForm,
  isValidHttpsUrlStrict,
  MEDIA_ASPECT_RATIOS,
  MEDIA_DURATION_OPTIONS,
  MEDIA_PROJECT_TYPES,
  MIN_PROJECT_DESCRIPTION_CHARS,
  type MediaFormValues,
  type MediaProjectType,
  type StagedServiceFile,
} from "@/lib/validation/services";

export interface CreativeProjectFormProps {
  projectType: MediaProjectType | "";
  onProjectTypeChange: (type: MediaProjectType) => void;
  remoteEditingOnly: boolean;
  onRemoteEditingOnlyChange: (checked: boolean) => void;
}

export function CreativeProjectForm({
  projectType,
  onProjectTypeChange,
  remoteEditingOnly,
  onRemoteEditingOnlyChange,
}: CreativeProjectFormProps) {
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [duration, setDuration] = React.useState("");
  const [aspectRatio, setAspectRatio] = React.useState("");
  const [shootDate, setShootDate] = React.useState("");
  const [deliverableCount, setDeliverableCount] = React.useState("1");
  const [footageInput, setFootageInput] = React.useState("");
  const [footageLinkError, setFootageLinkError] = React.useState<string | null>(null);
  const [footageLinks, setFootageLinks] = React.useState<string[]>([]);
  const [address, setAddress] = React.useState({
    addressLine: "",
    city: "",
    state: "",
    pinCode: "",
  });
  const [contact, setContact] = React.useState({
    whatsapp: "",
    phone: "",
    email: "",
  });
  const [files, setFiles] = React.useState<StagedServiceFile[]>([]);
  const [showErrors, setShowErrors] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [bannerState, setBannerState] = React.useState<SubmissionBannerState>({ kind: "idle" });

  const isEditingOnly = projectType === "Raw Editing Only";

  const values: MediaFormValues = {
    title,
    projectType,
    remoteEditingOnly,
    description,
    duration,
    aspectRatio,
    shootDate,
    deliverableCount,
    footageLinks,
    address,
    contact,
  };

  const { constraints, allPassed, fieldErrors } = evaluateMediaForm(values, files);

  const visibleError = (key: string): string | undefined => {
    return showErrors ? fieldErrors[key] : undefined;
  };

  const handleAddFootageLink = () => {
    const trimmed = footageInput.trim();
    if (!trimmed) {
      setFootageLinkError("Enter an https:// URL before adding.");
      return;
    }
    if (!isValidHttpsUrlStrict(trimmed)) {
      setFootageLinkError("Footage and portfolio reference links must start with https://.");
      return;
    }
    if (footageLinks.includes(trimmed)) {
      setFootageLinkError("This HTTPS link is already listed.");
      return;
    }
    setFootageLinkError(null);
    setFootageLinks([...footageLinks, trimmed]);
    setFootageInput("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    if (isSubmitting) return;

    const latest = evaluateMediaForm(values, files);
    if (!latest.allPassed) {
      setBannerState({
        kind: "error",
        message: "Complete all five mandatory constraints before submitting your creative brief.",
      });
      return;
    }

    setIsSubmitting(true);
    setBannerState({ kind: "idle" });

    try {
      const result = await submitServiceVerticalProject({
        categorySlug: "media-production",
        redirectNextPath: "/services/media-production",
        title: title.trim(),
        serviceMode: remoteEditingOnly ? "remote" : "onsite",
        description: description.trim(),
        scopeOfWork: `${projectType} · Duration: ${duration} · Aspect ratio: ${aspectRatio} · Deliverables: ${deliverableCount}. ${description.trim()}`,
        additionalRequirements: [
          `Project Type: ${projectType}`,
          `Remote Editing Only: ${remoteEditingOnly ? "true" : "false"}`,
          `Duration: ${duration}`,
          `Aspect Ratio: ${aspectRatio}`,
          `Deliverable Count: ${deliverableCount}`,
          !isEditingOnly && shootDate ? `Shoot Date: ${shootDate}` : null,
          footageLinks.length > 0 ? `Reference Links: ${footageLinks.join(", ")}` : null,
        ]
          .filter(Boolean)
          .join("; "),
        requiredSkills: [projectType, "Media Production"],
        address: remoteEditingOnly
          ? {
              addressLine: address.addressLine || "Remote post-production delivery",
              city: address.city || "Remote",
              state: address.state || "India",
              pinCode: address.pinCode || "560001",
            }
          : address,
        files,
        onFilesUpdate: setFiles,
      });
      setBannerState(result);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="media-project-form"
      aria-labelledby="media-form-heading"
      className="space-y-6 rounded-2xl border border-outline-variant bg-white p-6 shadow-elevated sm:p-8"
    >
      <div className="border-b border-outline-variant pb-4">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
          Creative Production Brief
        </p>
        <h2
          id="media-form-heading"
          className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
        >
          Tell Us About Your Creative Project
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share your creative requirements, references and deliverables so the right professionals
          can understand your vision.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <ServiceAuthGate nextPath="/services/media-production" />
        {/* Section A — Project Type Selector */}
        <FormSection
          title="Section A — Creative Project Type"
          description="Select your video production, editing, or photography service type and enter a working brief title."
        >
          <FormField
            label="Project Title"
            htmlFor="media-title"
            required
            hint="Minimum 5 characters"
            error={visibleError("title")}
          >
            <Input
              id="media-title"
              value={title}
              hasError={Boolean(visibleError("title"))}
              placeholder="e.g., Festive Skincare Launch UGC & Vertical Reel Package"
              onChange={(e) => setTitle(e.target.value)}
            />
          </FormField>

          <FormField
            label="Project Type"
            htmlFor="media-project-type"
            required
            error={visibleError("projectType")}
          >
            <RadioGroup
              id="media-project-type"
              value={projectType}
              onValueChange={(val) => onProjectTypeChange(val as MediaProjectType)}
              className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
            >
              {MEDIA_PROJECT_TYPES.map((typeOption) => {
                const optionId = `media-type-${typeOption.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
                return (
                  <label
                    key={typeOption}
                    htmlFor={optionId}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-brand-surface/50 px-3 py-2.5 text-sm font-medium text-brand-primary hover:border-brand-teal"
                  >
                    <RadioGroupItem value={typeOption} id={optionId} />
                    <span>{typeOption}</span>
                  </label>
                );
              })}
            </RadioGroup>
          </FormField>
        </FormSection>

        {/* Section B — Reference Images & Footage Links */}
        <FormSection
          title="Section B — Reference Images & Footage Links"
          description="Upload mood boards or reference frames and attach verified HTTPS footage or sample URLs."
        >
          <ServiceMultiFileUpload
            id="media-reference-files"
            allowPdf={false}
            files={files}
            onFilesChange={setFiles}
            onRetryFile={(localId) =>
              setFiles((prev) =>
                prev.map((f) =>
                  f.localId === localId ? { ...f, status: "ready", errorMessage: null } : f,
                ),
              )
            }
            error={visibleError("media")}
            helperText="Reference images only: JPG, JPEG, PNG, or WebP (max 10 MB per file)."
          />

          <div className="space-y-2 border-t border-outline-variant pt-4">
            <FormField
              label="Footage / Portfolio Reference URLs (Optional)"
              htmlFor="media-footage-url"
              hint="Only valid https:// URLs are permitted. Links are stored as text references and never auto-downloaded."
              error={footageLinkError ?? visibleError("footageLinks")}
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="media-footage-url"
                  type="url"
                  value={footageInput}
                  hasError={Boolean(footageLinkError || visibleError("footageLinks"))}
                  placeholder="https://drive.example.com/footage-folder"
                  onChange={(e) => {
                    setFootageInput(e.target.value);
                    if (footageLinkError) setFootageLinkError(null);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddFootageLink}
                  className="shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Link</span>
                </Button>
              </div>
            </FormField>

            {footageLinks.length > 0 ? (
              <ul className="space-y-1.5">
                {footageLinks.map((link) => (
                  <li
                    key={link}
                    className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-brand-surface px-3 py-2 text-xs"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 font-mono text-brand-primary">
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-brand-teal" aria-hidden="true" />
                      <span className="truncate">{link}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove link ${link}`}
                      onClick={() => setFootageLinks(footageLinks.filter((item) => item !== link))}
                      className="rounded p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </FormSection>

        {/* Section C — Shoot / Event Address + Remote Editing Only */}
        <FormSection
          title="Section C — Shoot or Event Location"
          description="Required for physical shoots. Enable Remote Editing Only when all work happens online from shared footage."
        >
          <div className="rounded-xl border border-outline-variant bg-brand-surface p-4">
            <label
              htmlFor="remote-editing-only"
              className="flex cursor-pointer items-start gap-3 text-sm"
            >
              <Checkbox
                id="remote-editing-only"
                checked={remoteEditingOnly}
                onCheckedChange={(checked) => onRemoteEditingOnlyChange(Boolean(checked))}
                className="mt-0.5"
              />
              <div>
                <span className="font-semibold text-brand-primary">Remote Editing Only</span>
                <p className="text-xs text-muted-foreground">
                  No physical shoot address is required when editing raw footage or photos remotely.
                  {isEditingOnly
                    ? " Recommended for Raw Editing Only projects."
                    : ""}
                </p>
              </div>
            </label>
          </div>

          {!remoteEditingOnly ? (
            <AddressFields
              idPrefix="media"
              addressLabel="Shoot / Event Address"
              values={address}
              onChange={setAddress}
              errors={{
                addressLine: visibleError("address.addressLine"),
                city: visibleError("address.city"),
                state: visibleError("address.state"),
                pinCode: visibleError("address.pinCode"),
              }}
            />
          ) : (
            <p className="rounded-lg bg-brand-unlocked px-3 py-2 text-xs font-medium text-brand-teal">
              Remote Editing Only enabled — mandatory shoot/event street address waived for this
              brief.
            </p>
          )}
        </FormSection>

        {/* Section D — Contact Information */}
        <FormSection
          title="Section D — Contact Information"
          description="Mandatory intake verification details (WhatsApp, calling phone, and email)."
        >
          <ContactFields
            idPrefix="media"
            values={contact}
            onChange={setContact}
            errors={{
              whatsapp: visibleError("contact.whatsapp"),
              phone: visibleError("contact.phone"),
              email: visibleError("contact.email"),
            }}
          />
        </FormSection>

        {/* Section E + F–I — Creative Brief & Production Specifications */}
        <FormSection
          title="Section E — Creative Brief & Production Specifications"
          description="Outline creative direction, duration, target aspect ratio, deliverable count, and shoot date."
        >
          <FormField
            label="Creative Brief"
            htmlFor="media-brief"
            required
            error={visibleError("description")}
          >
            <Textarea
              id="media-brief"
              rows={5}
              value={description}
              hasError={Boolean(visibleError("description"))}
              placeholder="Describe creative vision, objective, target audience, visual style, music/sound notes, and expected output..."
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="pt-1">
              <CharacterCounter
                currentLength={description.trim().length}
                minLength={MIN_PROJECT_DESCRIPTION_CHARS}
                maxLength={10000}
              />
            </div>
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              label="Target Duration"
              htmlFor="media-duration"
              required
              error={visibleError("duration")}
            >
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger id="media-duration" aria-label="Target Duration">
                  <SelectValue placeholder="Select duration" />
                </SelectTrigger>
                <SelectContent>
                  {MEDIA_DURATION_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="Aspect Ratio"
              htmlFor="media-aspect-ratio"
              required
              error={visibleError("aspectRatio")}
            >
              <Select value={aspectRatio} onValueChange={setAspectRatio}>
                <SelectTrigger id="media-aspect-ratio" aria-label="Aspect Ratio">
                  <SelectValue placeholder="Select aspect ratio" />
                </SelectTrigger>
                <SelectContent>
                  {MEDIA_ASPECT_RATIOS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="Deliverable Count"
              htmlFor="media-deliverables"
              required
              hint="Number of edited videos, reels, or photos (>= 1)"
              error={visibleError("deliverableCount")}
            >
              <Input
                id="media-deliverables"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={deliverableCount}
                hasError={Boolean(visibleError("deliverableCount"))}
                className="font-mono tabular-nums"
                onChange={(e) => setDeliverableCount(e.target.value)}
              />
            </FormField>

            {!isEditingOnly ? (
              <FormField
                label="Shoot Date"
                htmlFor="media-shoot-date"
                required
                error={visibleError("shootDate")}
              >
                <DatePicker
                  id="media-shoot-date"
                  value={shootDate}
                  hasError={Boolean(visibleError("shootDate"))}
                  onChange={setShootDate}
                />
              </FormField>
            ) : (
              <div className="flex items-center rounded-xl border border-outline-variant bg-brand-surface px-3 py-2 text-xs text-muted-foreground">
                Physical shoot date hidden for <strong className="ml-1">Raw Editing Only</strong>.
              </div>
            )}
          </div>
        </FormSection>

        {/* Section J — Five-Constraint Completion Gate */}
        <ConstraintChecklist constraints={constraints} />

        <SubmissionStatusBanner state={bannerState} />

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-outline-variant pt-4">
          <div className="text-xs text-muted-foreground">
            <Label className="font-semibold text-brand-primary">Submission Requirement:</Label>{" "}
            All five creative intake constraints must pass before submission.
          </div>
          <Button
            type="submit"
            variant="teal"
            size="lg"
            disabled={!allPassed || isSubmitting}
            className="rounded-full px-8 font-semibold"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>
              {isSubmitting ? "Submitting Creative Brief..." : "Submit Creative Project for Approval"}
            </span>
          </Button>
        </div>
      </form>
    </section>
  );
}
