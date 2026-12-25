import { z } from "zod";

import { COUNTRY_CODE_REGEX, INDIAN_PIN_REGEX } from "@/lib/validation/profiles";
import type { DraftMilestoneItem } from "@/types/marketplace";

export const PROJECT_WIZARD_STEPS = [
  { step: 1, title: "Project Basics", shortLabel: "Basics" },
  { step: 2, title: "Description & Scope", shortLabel: "Scope" },
  { step: 3, title: "Site Location", shortLabel: "Location" },
  { step: 4, title: "Schedule & Timeline", shortLabel: "Timeline" },
  { step: 5, title: "Skills & Requirements", shortLabel: "Skills" },
  { step: 6, title: "Milestones", shortLabel: "Milestones" },
  { step: 7, title: "Attachments", shortLabel: "Files" },
  { step: 8, title: "Review & Submit", shortLabel: "Submit" },
] as const;

export const step1BasicsSchema = z.object({
  title: z.string().trim().min(5, "Project title must be at least 5 characters").max(200),
  category_id: z.string().uuid("Select a valid service category"),
  subcategory_id: z.string().uuid().optional().or(z.literal("")),
  service_mode: z.enum(["remote", "onsite", "hybrid"]),
});

export const step2DescriptionSchema = z.object({
  description: z.string().trim().min(20, "Description must be at least 20 characters").max(10000),
  scope_of_work: z.string().trim().min(10, "Scope of work must be at least 10 characters").max(10000),
  objectives: z.string().trim().max(5000).optional().or(z.literal("")),
});

export const step3LocationSchema = z
  .object({
    country_code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => COUNTRY_CODE_REGEX.test(v), "Use a 2-letter ISO country code"),
    address_line: z.string().trim().min(5, "Site address must be at least 5 characters").max(500),
    city: z.string().trim().min(2, "City is required").max(100),
    region_state: z.string().trim().min(2, "State/region is required").max(100),
    postal_code: z.string().trim().min(4, "Postal/PIN code is required").max(20),
    latitude: z.string().trim().optional().or(z.literal("")),
    longitude: z.string().trim().optional().or(z.literal("")),
    location_confirmed: z.boolean().refine((v) => v === true, "Confirm the project location pin before continuing"),
  })
  .superRefine((values, ctx) => {
    if (values.country_code === "IN" && !INDIAN_PIN_REGEX.test(values.postal_code.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["postal_code"],
        message: "Enter a valid 6-digit Indian PIN code",
      });
    }
    const hasLat = Boolean(values.latitude);
    const hasLng = Boolean(values.longitude);
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasLat ? "longitude" : "latitude"],
        message: "Provide both latitude and longitude together",
      });
    }
    if (hasLat && values.latitude) {
      const lat = Number(values.latitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["latitude"], message: "Latitude must be between -90 and 90" });
      }
    }
    if (hasLng && values.longitude) {
      const lng = Number(values.longitude);
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["longitude"], message: "Longitude must be between -180 and 180" });
      }
    }
  });

export const step4BudgetTimelineSchema = z
  .object({
    estimated_start_date: z.string().optional().or(z.literal("")),
    expected_completion_date: z.string().optional().or(z.literal("")),
    application_deadline_at: z.string().optional().or(z.literal("")),
  })
  .superRefine((values, ctx) => {
    if (
      values.estimated_start_date &&
      values.expected_completion_date &&
      values.expected_completion_date < values.estimated_start_date
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expected_completion_date"],
        message: "Completion date must be on or after the estimated start date",
      });
    }
  });

export const step5SkillsSchema = z.object({
  required_skills: z
    .array(z.string().trim().min(1))
    .min(1, "Add at least one required skill")
    .max(30, "Maximum 30 skills supported"),
  experience_level: z.enum(["entry", "intermediate", "expert"]),
  qualifications: z.string().trim().max(2000).optional().or(z.literal("")),
  additional_requirements: z.string().trim().max(2000).optional().or(z.literal("")),
});

export function validateMilestonesWithinBudget(
  milestones: DraftMilestoneItem[],
): { valid: boolean; totalMinor: number; error: string | null } {
  for (const item of milestones) {
    if (!item.title || item.title.trim().length < 2) {
      return { valid: false, totalMinor: 0, error: "Each milestone requires a title of at least 2 characters." };
    }
  }
  return { valid: true, totalMinor: 0, error: null };
}
