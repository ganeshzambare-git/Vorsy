"use client";

import * as React from "react";
import { Send } from "lucide-react";

import { AddressFields } from "@/components/forms/address-fields";
import { CharacterCounter } from "@/components/forms/character-counter";
import { ConstraintChecklist } from "@/components/forms/constraint-checklist";
import { ContactFields } from "@/components/forms/contact-fields";
import { FormField, FormSection } from "@/components/forms/form-field";
import { ServiceMultiFileUpload } from "@/components/forms/multi-file-upload";
import { ServiceAuthGate } from "@/components/forms/service-auth-gate";
import {
  SubmissionStatusBanner,
  type SubmissionBannerState,
} from "@/components/forms/submission-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { submitServiceVerticalProject } from "@/lib/api/service-intake";
import {
  ELECTRICAL_PROJECT_TYPES_BY_SCALE,
} from "@/lib/validation/electrical/electrical-project.schema";
import {
  ELECTRICAL_SCALES,
  evaluateElectricalForm,
  MIN_PROJECT_DESCRIPTION_CHARS,
  type ElectricalFormValues,
  type ElectricalScale,
  type StagedServiceFile,
} from "@/lib/validation/services";

export interface ElectricalProjectFormProps {
  selectedScale: ElectricalScale | "";
  onSelectedScaleChange: (scale: ElectricalScale) => void;
}

export function ElectricalProjectForm({
  selectedScale,
  onSelectedScaleChange,
}: ElectricalProjectFormProps) {
  const [title, setTitle] = React.useState("");
  const [electricalProjectType, setElectricalProjectType] = React.useState("");
  const [electricalPoints, setElectricalPoints] = React.useState("");
  const [description, setDescription] = React.useState("");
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

  const values: ElectricalFormValues = {
    title,
    siteScale: selectedScale,
    projectType: electricalProjectType,
    electricalPoints,
    description,
    address,
    contact,
  };

  const { constraints, allPassed, fieldErrors } = evaluateElectricalForm(values, files);

  const visibleError = (key: string): string | undefined => {
    if (!showErrors && !fieldErrors[key]) return undefined;
    // Show inline field validation once user interacts or attempts submission.
    if (showErrors) return fieldErrors[key];
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    if (isSubmitting) return;

    const latest = evaluateElectricalForm(values, files);
    if (!latest.allPassed) {
      setBannerState({
        kind: "error",
        message: "Complete all five mandatory constraints before submitting for review.",
      });
      return;
    }

    setIsSubmitting(true);
    setBannerState({ kind: "idle" });

    try {
      const result = await submitServiceVerticalProject({
        categorySlug: "electrical",
        redirectNextPath: "/services/electrical",
        title: title.trim(),
        serviceMode: "onsite",
        description: description.trim(),
        scopeOfWork: `${selectedScale}${electricalProjectType ? ` — ${electricalProjectType}` : ""} electrical project (${electricalPoints.trim()} electrical points). ${description.trim()}`,
        additionalRequirements: `Site scale: ${selectedScale}${electricalProjectType ? `; Electrical project type: ${electricalProjectType}` : ""}; Electrical points: ${electricalPoints.trim()}`,
        requiredSkills: [
          "Electrical Wiring",
          `${selectedScale} Electrical`,
          ...(electricalProjectType ? [electricalProjectType] : []),
        ],
        address,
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
      id="electrical-project-form"
      aria-labelledby="electrical-form-heading"
      className="space-y-6 rounded-2xl border border-outline-variant bg-white p-6 shadow-elevated sm:p-8"
    >
      <div className="border-b border-outline-variant pb-4">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
          Verified Electrical Intake
        </p>
        <h2
          id="electrical-form-heading"
          className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
        >
          Submit Your Electrical Project
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share your electrical requirements, site details and reference documents so your project
          can be reviewed.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <ServiceAuthGate nextPath="/services/electrical" />
        {/* Section A — Project Information */}
        <FormSection
          title="Section A — Project Information & Site Scale"
          description="Specify your property classification, total point count, and a detailed technical description."
        >
          <FormField
            label="Project Title"
            htmlFor="electrical-title"
            required
            hint="Concise scope summary (minimum 5 characters)"
            error={visibleError("title")}
          >
            <Input
              id="electrical-title"
              value={title}
              hasError={Boolean(visibleError("title"))}
              placeholder="e.g., Commercial Office Panel Upgrade and Concealed Wiring"
              onChange={(e) => setTitle(e.target.value)}
            />
          </FormField>

          <div className="grid gap-6 md:grid-cols-2">
            <FormField
              label="Site / Property Scale"
              htmlFor="electrical-site-scale"
              required
              error={visibleError("siteScale")}
            >
              <RadioGroup
                id="electrical-site-scale"
                value={selectedScale}
                onValueChange={(val) => onSelectedScaleChange(val as ElectricalScale)}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                {ELECTRICAL_SCALES.map((scale) => (
                  <label
                    key={scale}
                    htmlFor={`scale-${scale.toLowerCase()}`}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-brand-surface/50 px-3 py-2.5 text-sm font-medium text-brand-primary hover:border-brand-teal"
                  >
                    <RadioGroupItem value={scale} id={`scale-${scale.toLowerCase()}`} />
                    <span>{scale}</span>
                  </label>
                ))}
              </RadioGroup>
            </FormField>

            <FormField
              label="Total Electrical Points"
              htmlFor="electrical-points"
              required
              hint="Whole number >= 1 (sockets, fixtures, MCB/DB points)"
              error={visibleError("electricalPoints")}
            >
              <Input
                id="electrical-points"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={electricalPoints}
                hasError={Boolean(visibleError("electricalPoints"))}
                placeholder="e.g., 45"
                className="font-mono tabular-nums"
                onChange={(e) => setElectricalPoints(e.target.value)}
              />
            </FormField>
          </div>

          <FormField
            label="Electrical Project Type (Residential, Commercial & Industrial)"
            htmlFor="electrical-project-type"
            hint="Select the specific residential, commercial, or industrial scope for your project"
          >
            <div id="electrical-project-type" className="grid gap-3 md:grid-cols-3">
              {ELECTRICAL_SCALES.map((scale) => (
                <div
                  key={scale}
                  className="space-y-2 rounded-xl border border-outline-variant bg-brand-surface/40 p-3"
                >
                  <p className="font-mono text-[11px] font-bold uppercase text-brand-teal">
                    {scale}
                  </p>
                  <div className="space-y-1.5">
                    {ELECTRICAL_PROJECT_TYPES_BY_SCALE[scale].map((typeLabel) => {
                      const active = electricalProjectType === typeLabel;
                      return (
                        <button
                          key={typeLabel}
                          type="button"
                          onClick={() => {
                            setElectricalProjectType(typeLabel);
                            onSelectedScaleChange(scale);
                          }}
                          className={`w-full rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                            active
                              ? "border-brand-teal bg-brand-unlocked text-brand-primary font-semibold"
                              : "border-outline-variant bg-white text-brand-primary hover:border-brand-teal"
                          }`}
                        >
                          {typeLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </FormField>

          <FormField
            label="Detailed Site Description"
            htmlFor="electrical-description"
            required
            error={visibleError("description")}
          >
            <Textarea
              id="electrical-description"
              rows={5}
              value={description}
              hasError={Boolean(visibleError("description"))}
              placeholder="Describe the wiring scope, panel capacity, earthing needs, site access, and schedule constraints..."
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
        </FormSection>

        {/* Section B — Site Images and Technical Drawings */}
        <FormSection
          title="Section B — Site Images & Technical Drawings"
          description="Upload site photographs, electrical drawings, floor plans, or single-line diagrams."
        >
          <ServiceMultiFileUpload
            id="electrical-files"
            allowPdf={true}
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
            helperText="Images: JPG, JPEG, PNG, WebP (max 10 MB each). Technical drawings / SLDs: PDF (max 15 MB each)."
          />
        </FormSection>

        {/* Section C — Site Address */}
        <FormSection
          title="Section C — Site Address"
          description="Complete address fields for verified location matching and on-site service coordination."
        >
          <AddressFields
            idPrefix="electrical"
            values={address}
            onChange={setAddress}
            errors={{
              addressLine: visibleError("address.addressLine"),
              city: visibleError("address.city"),
              state: visibleError("address.state"),
              pinCode: visibleError("address.pinCode"),
            }}
          />
        </FormSection>

        {/* Section D — Contact Information */}
        <FormSection
          title="Section D — Contact Information"
          description="Mandatory intake verification details (WhatsApp, calling phone, and email). Protected publicly under BR-004."
        >
          <ContactFields
            idPrefix="electrical"
            values={contact}
            onChange={setContact}
            errors={{
              whatsapp: visibleError("contact.whatsapp"),
              phone: visibleError("contact.phone"),
              email: visibleError("contact.email"),
            }}
          />
          <p className="text-xs text-muted-foreground">
            Note: Public project cards never expose customer phone numbers or addresses; contact
            visibility follows ClientProfile BR-004 privacy governance.
          </p>
        </FormSection>

        {/* Section F — Five-Constraint Gate */}
        <ConstraintChecklist constraints={constraints} />

        <SubmissionStatusBanner state={bannerState} />

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-outline-variant pt-4">
          <div className="text-xs text-muted-foreground">
            <Label className="font-semibold text-brand-primary">Submission Requirement:</Label>{" "}
            All five constraints must show Complete before moderation submission.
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
              {isSubmitting ? "Submitting Project..." : "Submit Electrical Project for Approval"}
            </span>
          </Button>
        </div>
      </form>
    </section>
  );
}
