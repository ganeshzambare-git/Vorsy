import { z } from "zod";

import {
  addressSchema,
  collectZodFieldErrors,
  contactSchema,
  countUsableFiles,
  meaningfulDescriptionSchema,
  MIN_PROJECT_DESCRIPTION_CHARS,
  parsePositiveIntStrict,
  type AddressInputValues,
  type ConstraintStatusItem,
  type ConstraintValidationResult,
  type ContactInputValues,
  type StagedServiceFile,
} from "@/lib/validation/common/schemas";

export const ELECTRICAL_SCALES = ["Residential", "Commercial", "Industrial"] as const;
export type ElectricalScale = (typeof ELECTRICAL_SCALES)[number];

export const ELECTRICAL_PROJECT_TYPES_BY_SCALE: Record<ElectricalScale, readonly string[]> = {
  Residential: [
    "3BHK Full Conduit Rewiring & MCB Upgrade",
    "Residential Electrical Services (Safe Wiring Layouts & Distribution)",
  ],
  Commercial: [
    "12,000 sq. ft. Retail Showroom Distribution Board",
    "Commercial Electrical Services (3-Phase Load & Office Fit-outs)",
  ],
  Industrial: [
    "CNC 3-Phase Workspace Control Panel & Earthing Project",
    "Industrial Electrical Services (Switchgear & Heavy Panels)",
  ],
};

export interface ElectricalFormValues {
  title: string;
  siteScale: ElectricalScale | "";
  projectType?: string;
  electricalPoints: string;
  description: string;
  address: AddressInputValues;
  contact: ContactInputValues;
}

export const electricalParametersSchema = z.object({
  title: z.string().trim().min(5, "Project title must be at least 5 characters.").max(200),
  siteScale: z.enum(ELECTRICAL_SCALES, {
    message: "Select a site/property scale (Residential, Commercial, or Industrial).",
  }),
  electricalPoints: z
    .string()
    .trim()
    .refine(
      (raw) => parsePositiveIntStrict(raw) !== null,
      "Enter a whole number of electrical points (minimum 1).",
    ),
});

export function evaluateElectricalForm(
  values: ElectricalFormValues,
  files: StagedServiceFile[],
): ConstraintValidationResult {
  const paramRes = electricalParametersSchema.safeParse({
    title: values.title,
    siteScale: values.siteScale,
    electricalPoints: values.electricalPoints,
  });
  const addrRes = addressSchema.safeParse(values.address);
  const contactRes = contactSchema.safeParse(values.contact);
  const descRes = meaningfulDescriptionSchema.safeParse(values.description);

  const fieldErrors: Record<string, string> = {
    ...collectZodFieldErrors(paramRes),
    ...collectZodFieldErrors(addrRes, "address"),
    ...collectZodFieldErrors(contactRes, "contact"),
  };

  if (!descRes.success) {
    fieldErrors.description = `Describe site scope and conditions in at least ${MIN_PROJECT_DESCRIPTION_CHARS} characters.`;
  }

  const usableFiles = countUsableFiles(files);
  if (usableFiles === 0) {
    fieldErrors.media = "Add at least one valid site photo or technical drawing.";
  }

  const constraints: ConstraintStatusItem[] = [
    {
      key: "media",
      label: "1. Media Upload",
      detail: "At least 1 valid site image or electrical drawing",
      complete: usableFiles > 0,
    },
    {
      key: "location",
      label: "2. Site Location",
      detail: "Complete address, city, state, and 6-digit PIN",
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
      label: "4. Site Description",
      detail: `Minimum ${MIN_PROJECT_DESCRIPTION_CHARS} characters`,
      complete: descRes.success,
    },
    {
      key: "parameters",
      label: "5. Electrical Parameters",
      detail: "Valid title, site scale, and electrical points >= 1",
      complete: paramRes.success,
    },
  ];

  return {
    constraints,
    allPassed: constraints.every((c) => c.complete),
    fieldErrors,
  };
}
