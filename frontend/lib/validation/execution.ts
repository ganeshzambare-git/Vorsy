import { z } from "zod";

export const applicationSubmitSchema = z.object({
  cover_letter: z
    .string()
    .trim()
    .min(20, "Cover letter must contain at least 20 characters")
    .max(4000, "Cover letter cannot exceed 4,000 characters"),
  estimated_days: z
    .string()
    .trim()
    .refine((val) => {
      const n = Number(val);
      return Number.isInteger(n) && n >= 1 && n <= 3650;
    }, "Estimated timeline must be between 1 and 3,650 days"),
  availability_note: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type ApplicationSubmitFormValues = z.infer<typeof applicationSubmitSchema>;

export const milestoneSubmitSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(10, "Deliverable summary must contain at least 10 characters")
    .max(4000, "Deliverable summary cannot exceed 4,000 characters"),
});

export type MilestoneSubmitFormValues = z.infer<typeof milestoneSubmitSchema>;

export const milestoneReworkSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Rework instructions must contain at least 5 characters")
    .max(2000, "Rework instructions cannot exceed 2,000 characters"),
});

export type MilestoneReworkFormValues = z.infer<typeof milestoneReworkSchema>;
