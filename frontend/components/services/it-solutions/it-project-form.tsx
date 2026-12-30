"use client";

import * as React from "react";
import { Globe2, MapPin, Send } from "lucide-react";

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
import { Badge } from "@/components/ui/badge";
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
import { majorToMinor } from "@/lib/validation/profiles";
import {
  evaluateItForm,
  IT_INTEGRATION_OPTIONS,
  IT_LAUNCH_TIMELINES,
  IT_SOLUTION_CATEGORIES,
  MIN_PROJECT_DESCRIPTION_CHARS,
  type ItFormValues,
  type ItLocationMode,
  type ItSolutionCategory,
  type StagedServiceFile,
} from "@/lib/validation/services";

const TARGET_USER_SUGGESTIONS = [
  "Customers",
  "Employees",
  "Administrators",
  "Business owners",
  "Internal teams",
  "Vendors",
] as const;

const CATEGORY_HINTS: Record<ItSolutionCategory, string> = {
  Website: "Include key page count, CMS needs, and responsive requirements.",
  "Landing Page": "Describe target offer, form integrations, and campaign tracking goals.",
  CRM: "List pipeline stages, role access levels, and customer communication channels.",
  "ERP Software": "Outline inventory modules, order lifecycles, billing, and GST/reporting.",
  "Enterprise App": "Detail multi-role RBAC rules, audit logs, and enterprise SSO/compliance.",
  "Custom Application": "Specify API workflows, automation triggers, and expected concurrent usage.",
  "Branding & Logo Design": "Describe visual direction, color constraints, and deliverable formats.",
  "AI Application Development": "Describe AI user workflows, model latency/accuracy targets, and integrations.",
  "AI Chatbot Development": "Specify support channels, knowledge sources, and human-handoff rules.",
  "AI Workflow Automation": "Outline manual triggers, connected SaaS/DB tools, and approval steps.",
  "Generative AI Applications": "Detail content formats, prompt guardrails, and output review flows.",
  "LLM & API Integrations": "Specify LLM providers, token/rate limits, and backend API endpoints.",
  "RAG Knowledge Systems": "Describe document types, vector indexing, and citation/access rules.",
  "Autonomous AI Agents": "Define tool permissions, multi-step planning scope, and safety limits.",
  "Data Analytics & BI": "List data sources, KPI dashboards, and scheduled reporting cadence.",
  "Machine Learning Models": "Outline training datasets, prediction targets, and evaluation metrics.",
  "Enterprise AI Copilots": "Detail internal team roles, RBAC data scoping, and audit requirements.",
};

export interface ItProjectFormProps {
  solutionCategory: ItSolutionCategory | "";
  onSolutionCategoryChange: (cat: ItSolutionCategory) => void;
}

export function ItProjectForm({
  solutionCategory,
  onSolutionCategoryChange,
}: ItProjectFormProps) {
  const [title, setTitle] = React.useState("");
  const [locationMode, setLocationMode] = React.useState<ItLocationMode>("local");
  const [remoteRegion, setRemoteRegion] = React.useState("Global (Remote)");
  const [description, setDescription] = React.useState("");
  const [targetUsers, setTargetUsers] = React.useState("");
  const [techStack, setTechStack] = React.useState("");
  const [selectedIntegrations, setSelectedIntegrations] = React.useState<string[]>([]);
  const [customIntegrationsNote, setCustomIntegrationsNote] = React.useState("");
  const [currencyCode, setCurrencyCode] = React.useState("INR");
  const [budgetMinMajor, setBudgetMinMajor] = React.useState("25000");
  const [budgetMaxMajor, setBudgetMaxMajor] = React.useState("100000");
  const [launchTimeline, setLaunchTimeline] = React.useState("");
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

  const values: ItFormValues = {
    title,
    solutionCategory,
    locationMode,
    remoteRegion,
    description,
    targetUsers,
    techStack,
    selectedIntegrations,
    customIntegrationsNote,
    currencyCode,
    budgetMinMajor,
    budgetMaxMajor,
    launchTimeline,
    address,
    contact,
  };

  const { constraints, allPassed, fieldErrors } = evaluateItForm(values, files);

  const visibleError = (key: string): string | undefined => {
    return showErrors ? fieldErrors[key] : undefined;
  };

  const handleToggleIntegration = (opt: string, checked: boolean) => {
    setSelectedIntegrations((prev) =>
      checked ? [...prev, opt] : prev.filter((item) => item !== opt),
    );
  };

  const handleAddTargetSuggestion = (suggestion: string) => {
    const existing = targetUsers
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (existing.some((s) => s.toLowerCase() === suggestion.toLowerCase())) return;
    setTargetUsers([...existing, suggestion].join(", "));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    if (isSubmitting) return;

    const latest = evaluateItForm(values, files);
    if (!latest.allPassed) {
      setBannerState({
        kind: "error",
        message: "Complete all five mandatory constraints before submitting your IT brief.",
      });
      return;
    }

    setIsSubmitting(true);
    setBannerState({ kind: "idle" });

    try {
      const normalizedCurrency = currencyCode.trim().toUpperCase() || "INR";
      const minMinor = majorToMinor(budgetMinMajor || "0");
      const maxMinor = majorToMinor(budgetMaxMajor);
      const isRemote = locationMode === "remote";

      const result = await submitServiceVerticalProject({
        categorySlug: "it-solutions",
        redirectNextPath: "/services/it-solutions",
        title: title.trim(),
        serviceMode: isRemote ? "remote" : "hybrid",
        description: description.trim(),
        scopeOfWork: `${solutionCategory} solution for ${targetUsers.trim()} · Timeline: ${launchTimeline}. ${description.trim()}`,
        additionalRequirements: [
          `Solution Category: ${solutionCategory}`,
          `Delivery Mode: ${isRemote ? `Remote / Global (${remoteRegion.trim()})` : "Local / Physical"}`,
          `Target Users: ${targetUsers.trim()}`,
          techStack.trim() ? `Preferred Stack (Optional): ${techStack.trim()}` : null,
          selectedIntegrations.length > 0
            ? `Integrations: ${selectedIntegrations.join(", ")}`
            : null,
          customIntegrationsNote.trim()
            ? `Custom Integration Notes: ${customIntegrationsNote.trim()}`
            : null,
          `Launch Timeline: ${launchTimeline}`,
        ]
          .filter(Boolean)
          .join("; "),
        requiredSkills: [solutionCategory, "Software Engineering"],
        budget: {
          budgetMinMinor: minMinor,
          budgetMaxMinor: maxMinor,
          currencyCode: normalizedCurrency,
        },
        address: isRemote
          ? {
              addressLine: `Remote / Global (${remoteRegion.trim()})`,
              city: "Remote",
              state: "Global",
              pinCode: "560001",
              countryCode: "IN",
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
      id="it-project-form"
      aria-labelledby="it-form-heading"
      className="space-y-6 rounded-2xl border border-outline-variant bg-white p-6 shadow-elevated sm:p-8"
    >
      <div className="border-b border-outline-variant pb-4">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-teal">
          Verified Technology Brief
        </p>
        <h2
          id="it-form-heading"
          className="mt-1 font-heading text-2xl font-bold text-brand-primary sm:text-3xl"
        >
          Tell Us About Your IT Project
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share your business goals, technical requirements and preferred timeline so the right
          professionals can understand your project.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <ServiceAuthGate nextPath="/services/it-solutions" />
        {/* Section A — Solution Category */}
        <FormSection
          title="Section A — Solution Category & Title"
          description="Select an IT, Enterprise, or AI & Data Intelligence solution category and give your brief a clear title."
        >
          <FormField
            label="Project Title"
            htmlFor="it-title"
            required
            hint="Minimum 5 characters"
            error={visibleError("title")}
          >
            <Input
              id="it-title"
              value={title}
              hasError={Boolean(visibleError("title"))}
              placeholder="e.g., B2B Wholesale Inventory & Billing ERP Portal"
              onChange={(e) => setTitle(e.target.value)}
            />
          </FormField>

          <FormField
            label="Solution Category"
            htmlFor="it-solution-category"
            required
            error={visibleError("solutionCategory")}
          >
            <RadioGroup
              id="it-solution-category"
              value={solutionCategory}
              onValueChange={(val) => onSolutionCategoryChange(val as ItSolutionCategory)}
              className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
            >
              {IT_SOLUTION_CATEGORIES.map((category) => {
                const optId = `it-cat-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
                return (
                  <label
                    key={category}
                    htmlFor={optId}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-brand-surface/50 px-3 py-2.5 text-sm font-medium text-brand-primary hover:border-brand-teal"
                  >
                    <RadioGroupItem value={category} id={optId} />
                    <span>{category}</span>
                  </label>
                );
              })}
            </RadioGroup>
          </FormField>

          {solutionCategory ? (
            <p className="rounded-xl border border-brand-teal/30 bg-brand-unlocked px-3.5 py-2.5 text-xs text-brand-primary">
              <strong className="font-semibold">{solutionCategory} Scope Tip:</strong>{" "}
              {CATEGORY_HINTS[solutionCategory]}
            </p>
          ) : null}
        </FormSection>

        {/* Section B — UI References & Documentation */}
        <FormSection
          title="Section B — UI References & Requirement Documents"
          description="Upload UI screenshots, wireframes, design boards, or PDF requirement documents."
        >
          <ServiceMultiFileUpload
            id="it-reference-files"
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
            helperText="Images (JPG, JPEG, PNG, WebP): max 10 MB each. Specification PDFs: max 15 MB each."
          />
        </FormSection>

        {/* Section C — Company Location / Remote Global */}
        <FormSection
          title="Section C — Company Location or Remote / Global"
          description="Choose local office coordination or Remote / Global digital delivery."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setLocationMode("local")}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                locationMode === "local"
                  ? "border-brand-teal bg-brand-unlocked font-semibold text-brand-primary"
                  : "border-outline-variant bg-brand-surface/50 text-muted-foreground"
              }`}
            >
              <MapPin className="h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <div>
                <p>Local / Physical Location</p>
                <p className="text-xs font-normal text-muted-foreground">
                  Complete address, city, state &amp; 6-digit PIN
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setLocationMode("remote")}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                locationMode === "remote"
                  ? "border-brand-teal bg-brand-unlocked font-semibold text-brand-primary"
                  : "border-outline-variant bg-brand-surface/50 text-muted-foreground"
              }`}
            >
              <Globe2 className="h-4 w-4 shrink-0 text-brand-teal" aria-hidden="true" />
              <div>
                <p>Remote / Global</p>
                <p className="text-xs font-normal text-muted-foreground">
                  No street office address required
                </p>
              </div>
            </button>
          </div>

          {locationMode === "local" ? (
            <AddressFields
              idPrefix="it"
              addressLabel="Company / Project Address"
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
            <div className="space-y-3 rounded-xl border border-brand-teal/30 bg-brand-unlocked p-4">
              <Badge variant="unlocked">Remote / Global Mode Selected</Badge>
              <FormField
                label="Operating Country / Timezone Region"
                htmlFor="it-remote-region"
                required
                error={visibleError("remoteRegion")}
              >
                <Input
                  id="it-remote-region"
                  value={remoteRegion}
                  hasError={Boolean(visibleError("remoteRegion"))}
                  placeholder="e.g., India + Global (IST / UTC)"
                  onChange={(e) => setRemoteRegion(e.target.value)}
                />
              </FormField>
            </div>
          )}
        </FormSection>

        {/* Section D — Contact Information */}
        <FormSection
          title="Section D — Contact Information"
          description="Mandatory WhatsApp, calling phone, and email details protected publicly by BR-004."
        >
          <ContactFields
            idPrefix="it"
            values={contact}
            onChange={setContact}
            errors={{
              whatsapp: visibleError("contact.whatsapp"),
              phone: visibleError("contact.phone"),
              email: visibleError("contact.email"),
            }}
          />
        </FormSection>

        {/* Section E–J — Technical Scope, Target Users, Stack, Integrations, Budget & Timeline */}
        <FormSection
          title="Sections E–J — Technical Scope, Audience, Stack, Budget & Timeline"
          description="Provide core user groups, budget bounds (for Step 4 backend alignment), and optional stack preferences."
        >
          <FormField
            label="Technical Project Description"
            htmlFor="it-description"
            required
            error={visibleError("description")}
          >
            <Textarea
              id="it-description"
              rows={5}
              value={description}
              hasError={Boolean(visibleError("description"))}
              placeholder="Explain what you want to build, the business problem, expected modules, existing systems, and core user flows..."
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="pt-1">
              <CharacterCounter
                currentLength={description.trim().replace(/\s+/g, " ").length}
                minLength={MIN_PROJECT_DESCRIPTION_CHARS}
                maxLength={10000}
              />
            </div>
          </FormField>

          <div className="space-y-2">
            <FormField
              label="Target Users"
              htmlFor="it-target-users"
              required
              hint="Who will use this product? Enter freely or tap quick suggestions below."
              error={visibleError("targetUsers")}
            >
              <Input
                id="it-target-users"
                value={targetUsers}
                hasError={Boolean(visibleError("targetUsers"))}
                placeholder="e.g., Customers, Warehouse staff, Operations admins"
                onChange={(e) => setTargetUsers(e.target.value)}
              />
            </FormField>
            <div className="flex flex-wrap gap-1.5">
              {TARGET_USER_SUGGESTIONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAddTargetSuggestion(chip)}
                  className="rounded-full border border-outline-variant bg-brand-surface px-2.5 py-1 text-xs font-medium text-brand-primary hover:border-brand-teal"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          <FormField
            label="Preferred Technology Stack (Optional)"
            htmlFor="it-tech-stack"
            hint="Optional — leave blank if you want architects to propose the stack."
          >
            <Input
              id="it-tech-stack"
              value={techStack}
              placeholder="e.g., Next.js, TypeScript, FastAPI, PostgreSQL (Optional)"
              onChange={(e) => setTechStack(e.target.value)}
            />
          </FormField>

          <div className="space-y-3 rounded-xl border border-outline-variant bg-brand-surface/50 p-4">
            <p className="text-sm font-semibold text-brand-primary">
              System Integrations (Optional)
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {IT_INTEGRATION_OPTIONS.map((opt) => {
                const isChecked = selectedIntegrations.includes(opt);
                const id = `it-int-${opt.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
                return (
                  <label key={opt} htmlFor={id} className="flex cursor-pointer items-center gap-2 text-xs">
                    <Checkbox
                      id={id}
                      checked={isChecked}
                      onCheckedChange={(checked) => handleToggleIntegration(opt, Boolean(checked))}
                    />
                    <span className="text-brand-primary">{opt}</span>
                  </label>
                );
              })}
            </div>
            <FormField
              label="Custom Integration Details (Optional)"
              htmlFor="it-custom-integrations"
            >
              <Input
                id="it-custom-integrations"
                value={customIntegrationsNote}
                placeholder="Describe any existing ERP, webhook, or legacy APIs..."
                onChange={(e) => setCustomIntegrationsNote(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Currency" htmlFor="it-currency" required error={visibleError("currencyCode")}>
              <Select value={currencyCode} onValueChange={setCurrencyCode}>
                <SelectTrigger id="it-currency" aria-label="Currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INR">INR (Indian Rupee)</SelectItem>
                  <SelectItem value="USD">USD (US Dollar)</SelectItem>
                  <SelectItem value="EUR">EUR (Euro)</SelectItem>
                  <SelectItem value="GBP">GBP (British Pound)</SelectItem>
                  <SelectItem value="SGD">SGD (Singapore Dollar)</SelectItem>
                  <SelectItem value="AED">AED (UAE Dirham)</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label="Estimated Min Budget"
              htmlFor="it-budget-min"
              error={visibleError("budgetMinMajor")}
            >
              <Input
                id="it-budget-min"
                type="number"
                min={0}
                value={budgetMinMajor}
                hasError={Boolean(visibleError("budgetMinMajor"))}
                className="font-mono tabular-nums"
                onChange={(e) => setBudgetMinMajor(e.target.value)}
              />
            </FormField>

            <FormField
              label="Estimated Max Budget"
              htmlFor="it-budget-max"
              required
              error={visibleError("budgetMaxMajor")}
            >
              <Input
                id="it-budget-max"
                type="number"
                min={1}
                value={budgetMaxMajor}
                hasError={Boolean(visibleError("budgetMaxMajor"))}
                className="font-mono tabular-nums"
                onChange={(e) => setBudgetMaxMajor(e.target.value)}
              />
            </FormField>

            <FormField
              label="Launch Timeline"
              htmlFor="it-launch-timeline"
              required
              error={visibleError("launchTimeline")}
            >
              <Select value={launchTimeline} onValueChange={setLaunchTimeline}>
                <SelectTrigger id="it-launch-timeline" aria-label="Launch Timeline">
                  <SelectValue placeholder="Select timeline" />
                </SelectTrigger>
                <SelectContent>
                  {IT_LAUNCH_TIMELINES.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>
        </FormSection>

        {/* Section K — Five-Constraint Gate */}
        <ConstraintChecklist constraints={constraints} />

        <SubmissionStatusBanner state={bannerState} />

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-outline-variant pt-4">
          <div className="text-xs text-muted-foreground">
            <Label className="font-semibold text-brand-primary">Submission Requirement:</Label>{" "}
            All five constraints must pass before backend moderation submission.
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
              {isSubmitting ? "Submitting IT Project..." : "Submit IT Project for Approval"}
            </span>
          </Button>
        </div>
      </form>
    </section>
  );
}
