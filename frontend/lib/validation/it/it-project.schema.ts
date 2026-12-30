import { z } from "zod";

import {
  addressSchema,
  collectZodFieldErrors,
  contactSchema,
  countUsableFiles,
  meaningfulDescriptionSchema,
  MIN_PROJECT_DESCRIPTION_CHARS,
  type AddressInputValues,
  type ConstraintStatusItem,
  type ConstraintValidationResult,
  type ContactInputValues,
  type StagedServiceFile,
} from "@/lib/validation/common/schemas";

export const IT_SOLUTION_CATEGORIES = [
  "Website",
  "Landing Page",
  "CRM",
  "ERP Software",
  "Enterprise App",
  "Custom Application",
  "Branding & Logo Design",
  "AI Application Development",
  "AI Chatbot Development",
  "AI Workflow Automation",
  "Generative AI Applications",
  "LLM & API Integrations",
  "RAG Knowledge Systems",
  "Autonomous AI Agents",
  "Data Analytics & BI",
  "Machine Learning Models",
  "Enterprise AI Copilots",
] as const;
export type ItSolutionCategory = (typeof IT_SOLUTION_CATEGORIES)[number];

export const IT_LAUNCH_TIMELINES = [
  "As soon as possible",
  "Within 1 month",
  "Within 2–3 months",
  "Within 3–6 months",
  "Flexible timeline",
  "Custom timeline",
] as const;

export const IT_INTEGRATION_OPTIONS = [
  "Payment gateways (Razorpay / Cashfree / Stripe)",
  "CRM synchronization",
  "ERP / Inventory systems",
  "Email & transactional messaging",
  "WhatsApp / Messaging APIs",
  "Third-party REST / Webhook APIs",
  "SSO / OAuth2 Authentication",
] as const;

export const IT_LOCATION_MODES = ["local", "remote"] as const;
export type ItLocationMode = (typeof IT_LOCATION_MODES)[number];

export interface ItFormValues {
  title: string;
  solutionCategory: ItSolutionCategory | "";
  locationMode: ItLocationMode;
  remoteRegion: string;
  description: string;
  targetUsers: string;
  techStack: string;
  selectedIntegrations: string[];
  customIntegrationsNote: string;
  currencyCode: string;
  budgetMinMajor: string;
  budgetMaxMajor: string;
  launchTimeline: string;
  address: AddressInputValues;
  contact: ContactInputValues;
}

export const itParametersSchema = z
  .object({
    title: z.string().trim().min(5, "Project title must be at least 5 characters.").max(200),
    solutionCategory: z.enum(IT_SOLUTION_CATEGORIES, {
      message: "Select an approved IT or AI solution category.",
    }),
    targetUsers: z
      .string()
      .trim()
      .min(3, "Describe the target users (e.g., Customers, Employees, Admins)."),
    launchTimeline: z.string().trim().min(1, "Select your expected launch timeline."),
    currencyCode: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => /^[A-Z]{3}$/.test(v), "Use a 3-letter ISO currency code."),
    budgetMinMajor: z.string().trim(),
    budgetMaxMajor: z.string().trim(),
  })
  .superRefine((vals, ctx) => {
    const minVal = vals.budgetMinMajor ? Number(vals.budgetMinMajor) : 0;
    const maxVal = Number(vals.budgetMaxMajor);
    if (!vals.budgetMaxMajor || !Number.isFinite(maxVal) || maxVal <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMaxMajor"],
        message: "Enter a valid positive maximum budget amount for Step 4 scheduling.",
      });
    }
    if (!Number.isFinite(minVal) || minVal < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMinMajor"],
        message: "Minimum budget cannot be negative.",
      });
    }
    if (Number.isFinite(minVal) && Number.isFinite(maxVal) && maxVal < minVal) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["budgetMaxMajor"],
        message: "Maximum budget must be greater than or equal to minimum budget.",
      });
    }
  });

export const itRemoteRegionSchema = z.object({
  remoteRegion: z
    .string()
    .trim()
    .min(2, "Specify operating country or target region (e.g., IN / Global)."),
});

export function evaluateItForm(
  values: ItFormValues,
  files: StagedServiceFile[],
): ConstraintValidationResult {
  const paramRes = itParametersSchema.safeParse({
    title: values.title,
    solutionCategory: values.solutionCategory,
    targetUsers: values.targetUsers,
    launchTimeline: values.launchTimeline,
    currencyCode: values.currencyCode,
    budgetMinMajor: values.budgetMinMajor,
    budgetMaxMajor: values.budgetMaxMajor,
  });

  const isRemote = values.locationMode === "remote";
  const locationRes = isRemote
    ? itRemoteRegionSchema.safeParse({ remoteRegion: values.remoteRegion })
    : addressSchema.safeParse(values.address);

  const contactRes = contactSchema.safeParse(values.contact);
  const descRes = meaningfulDescriptionSchema.safeParse(values.description);

  const fieldErrors: Record<string, string> = {
    ...collectZodFieldErrors(paramRes),
    ...(isRemote
      ? collectZodFieldErrors(locationRes)
      : collectZodFieldErrors(locationRes, "address")),
    ...collectZodFieldErrors(contactRes, "contact"),
  };

  if (!descRes.success) {
    fieldErrors.description = `Describe scope, features, and business goals in at least ${MIN_PROJECT_DESCRIPTION_CHARS} characters.`;
  }

  const usableFiles = countUsableFiles(files);
  if (usableFiles === 0) {
    fieldErrors.media = "Upload at least one UI reference, wireframe, or specification file.";
  }

  const constraints: ConstraintStatusItem[] = [
    {
      key: "media",
      label: "1. UI & Documentation",
      detail: "At least 1 valid UI reference or requirement PDF",
      complete: usableFiles > 0,
    },
    {
      key: "location",
      label: "2. Location / Delivery Mode",
      detail: isRemote
        ? "Remote / Global operating region specified"
        : "Complete address, city, state, and 6-digit PIN",
      complete: locationRes.success,
    },
    {
      key: "contact",
      label: "3. Contact Information",
      detail: "Valid WhatsApp, calling phone, and email",
      complete: contactRes.success,
    },
    {
      key: "description",
      label: "4. Technical Description",
      detail: `Minimum ${MIN_PROJECT_DESCRIPTION_CHARS} meaningful characters`,
      complete: descRes.success,
    },
    {
      key: "parameters",
      label: "5. Technical Parameters",
      detail: "Solution category, target users, budget range & timeline",
      complete: paramRes.success,
    },
  ];

  return {
    constraints,
    allPassed: constraints.every((c) => c.complete),
    fieldErrors,
  };
}
