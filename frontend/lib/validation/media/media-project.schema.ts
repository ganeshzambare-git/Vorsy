import { z } from "zod";

import {
  addressSchema,
  collectZodFieldErrors,
  contactSchema,
  countUsableFiles,
  httpsUrlSchema,
  meaningfulDescriptionSchema,
  MIN_PROJECT_DESCRIPTION_CHARS,
  parsePositiveIntStrict,
  type AddressInputValues,
  type ConstraintStatusItem,
  type ConstraintValidationResult,
  type ContactInputValues,
  type StagedServiceFile,
} from "@/lib/validation/common/schemas";

export const MEDIA_PROJECT_TYPES = [
  "Short Film",
  "Video Ad",
  "UGC Ad",
  "Advertising Reel",
  "Model Shoot",
  "Wedding Photography",
  "Pre-Wedding Shoot",
  "Raw Editing Only",
  "Video Production",
  "Advertising Production",
  "Video Editing",
  "Model Photography",
  "Product Photography",
  "Pre-Wedding Photography",
  "Event Branding & Photography",
  "Professional Portrait Photography",
] as const;
export type MediaProjectType = (typeof MEDIA_PROJECT_TYPES)[number];

export const MEDIA_ASPECT_RATIOS = [
  { value: "9:16", label: "9:16 — Vertical" },
  { value: "16:9", label: "16:9 — Landscape" },
  { value: "1:1", label: "1:1 — Square" },
  { value: "4:5", label: "4:5 — Portrait" },
  { value: "Custom", label: "Custom" },
] as const;

export const MEDIA_DURATION_OPTIONS = [
  "Under 30 seconds",
  "30–60 seconds",
  "1–3 minutes",
  "3–5 minutes",
  "5–10 minutes",
  "Custom duration",
] as const;

export interface MediaFormValues {
  title: string;
  projectType: MediaProjectType | "";
  remoteEditingOnly: boolean;
  description: string;
  duration: string;
  aspectRatio: string;
  shootDate: string;
  deliverableCount: string;
  footageLinks: string[];
  address: AddressInputValues;
  contact: ContactInputValues;
}

export const mediaParametersSchema = z
  .object({
    title: z.string().trim().min(5, "Project title must be at least 5 characters.").max(200),
    projectType: z.enum(MEDIA_PROJECT_TYPES, {
      message: "Select one of the creative project types.",
    }),
    duration: z.string().trim().min(1, "Select or specify the expected duration."),
    aspectRatio: z.string().trim().min(1, "Select a target aspect ratio."),
    shootDate: z.string().trim(),
    deliverableCount: z
      .string()
      .trim()
      .refine(
        (raw) => parsePositiveIntStrict(raw) !== null,
        "Deliverable count must be a whole number of at least 1.",
      ),
  })
  .superRefine((vals, ctx) => {
    if (vals.projectType !== "Raw Editing Only" && !vals.shootDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["shootDate"],
        message: "Select a shoot or event date.",
      });
    }
  });

export function evaluateMediaForm(
  values: MediaFormValues,
  files: StagedServiceFile[],
): ConstraintValidationResult {
  const isEditingOnly = values.projectType === "Raw Editing Only";
  const paramRes = mediaParametersSchema.safeParse({
    title: values.title,
    projectType: values.projectType,
    duration: values.duration,
    aspectRatio: values.aspectRatio,
    shootDate: values.shootDate,
    deliverableCount: values.deliverableCount,
  });

  const addrRes = values.remoteEditingOnly
    ? { success: true as const }
    : addressSchema.safeParse(values.address);
  const contactRes = contactSchema.safeParse(values.contact);
  const descRes = meaningfulDescriptionSchema.safeParse(values.description);

  const fieldErrors: Record<string, string> = {
    ...collectZodFieldErrors(paramRes),
    ...(addrRes.success ? {} : collectZodFieldErrors(addrRes, "address")),
    ...collectZodFieldErrors(contactRes, "contact"),
  };

  for (const link of values.footageLinks) {
    if (!httpsUrlSchema.safeParse(link).success) {
      fieldErrors.footageLinks = "All footage/reference links must use https://.";
      break;
    }
  }

  if (!descRes.success) {
    fieldErrors.description = `Describe your creative brief in at least ${MIN_PROJECT_DESCRIPTION_CHARS} characters.`;
  }

  const usableFiles = countUsableFiles(files);
  if (usableFiles === 0) {
    fieldErrors.media = "Add at least one valid reference image or mood board.";
  }

  const constraints: ConstraintStatusItem[] = [
    {
      key: "media",
      label: "1. Reference Media",
      detail: "At least 1 valid reference image",
      complete: usableFiles > 0,
    },
    {
      key: "location",
      label: "2. Shoot / Event Location",
      detail: values.remoteEditingOnly
        ? "Remote Editing Only enabled"
        : "Complete address, city, state, and 6-digit PIN",
      complete: addrRes.success,
    },
    {
      key: "contact",
      label: "3. Contact Information",
      detail: "Valid WhatsApp, calling phone, and email",
      complete: contactRes.success,
    },
    {
      key: "description",
      label: "4. Creative Brief",
      detail: `Minimum ${MIN_PROJECT_DESCRIPTION_CHARS} characters`,
      complete: descRes.success,
    },
    {
      key: "parameters",
      label: "5. Creative Parameters",
      detail: isEditingOnly
        ? "Project type, duration, aspect ratio & deliverable count"
        : "Project type, duration, aspect ratio, shoot date & deliverables",
      complete: paramRes.success,
    },
  ];

  return {
    constraints,
    allPassed: constraints.every((c) => c.complete),
    fieldErrors,
  };
}
