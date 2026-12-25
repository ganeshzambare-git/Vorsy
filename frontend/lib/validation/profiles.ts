import { z } from "zod";

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/;
export const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;
export const CURRENCY_CODE_REGEX = /^[A-Z]{3}$/;

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function formatMinorToInr(minor: number | null | undefined, currencyCode = "INR"): string {
  const safeMinor = typeof minor === "number" && Number.isFinite(minor) ? minor : 0;
  const major = safeMinor / 100;
  if (currencyCode.toUpperCase() === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: major % 1 === 0 ? 0 : 2,
    }).format(major);
  }
  return `${currencyCode.toUpperCase()} ${major.toFixed(2)}`;
}

export function majorToMinor(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}

export function minorToMajorInput(minor: number | null | undefined): string {
  if (minor === null || minor === undefined || !Number.isFinite(minor)) return "";
  return String(Math.round(minor / 100));
}

export const clientProfileSchema = z
  .object({
    display_name: z.string().trim().min(2, "Display name must be at least 2 characters").max(150),
    company_name: z.string().trim().max(150).optional().or(z.literal("")),
    contact_person: z.string().trim().max(150).optional().or(z.literal("")),
    client_type: z.enum(["individual", "business", "agency"]),
    business_type: z.string().trim().max(64).optional().or(z.literal("")),
    bio: z.string().trim().max(2000).optional().or(z.literal("")),
    country_code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => COUNTRY_CODE_REGEX.test(v), "Use a 2-letter ISO country code (e.g. IN)"),
    region_state: z.string().trim().max(100).optional().or(z.literal("")),
    city: z.string().trim().max(100).optional().or(z.literal("")),
    postal_code: z.string().trim().max(20).optional().or(z.literal("")),
    business_address: z.string().trim().max(500).optional().or(z.literal("")),
    website_url: z
      .string()
      .trim()
      .max(500)
      .optional()
      .or(z.literal(""))
      .refine((val) => !val || isSafeHttpUrl(val), "Website URL must use http:// or https://"),
    gstin: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, "").toUpperCase())
      .optional()
      .or(z.literal(""))
      .refine((val) => !val || GSTIN_REGEX.test(val), "Enter a valid 15-character Indian GSTIN"),
  })
  .superRefine((values, ctx) => {
    if (
      values.postal_code &&
      values.country_code === "IN" &&
      !INDIAN_PIN_REGEX.test(values.postal_code.trim())
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["postal_code"],
        message: "Enter a valid 6-digit Indian PIN code",
      });
    }
  });

export type ClientProfileFormValues = z.infer<typeof clientProfileSchema>;

export const freelancerProfileSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(150),
    headline: z.string().trim().min(4, "Professional title must be at least 4 characters").max(160),
    bio: z.string().trim().max(4000).optional().or(z.literal("")),
    primary_category_id: z.string().optional().or(z.literal("")),
    experience_years: z
      .string()
      .trim()
      .refine((v) => {
        const n = Number(v);
        return Number.isInteger(n) && n >= 0 && n <= 70;
      }, "Experience years must be a whole number between 0 and 70"),
    availability_status: z.enum(["available", "limited", "unavailable"]),
    country_code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => COUNTRY_CODE_REGEX.test(v), "Use a 2-letter ISO country code"),
    region_state: z.string().trim().max(100).optional().or(z.literal("")),
    city: z.string().trim().max(100).optional().or(z.literal("")),
    postal_code: z.string().trim().max(20).optional().or(z.literal("")),
    service_radius_km: z.string().trim().optional().or(z.literal("")),
    is_remote: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (
      values.postal_code &&
      values.country_code === "IN" &&
      !INDIAN_PIN_REGEX.test(values.postal_code.trim())
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["postal_code"],
        message: "Enter a valid 6-digit Indian PIN code",
      });
    }
  });

export type FreelancerProfileFormValues = z.infer<typeof freelancerProfileSchema>;

export const portfolioItemSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(160),
  description: z.string().trim().min(10, "Description must be at least 10 characters").max(3000),
  category_id: z.string().optional().or(z.literal("")),
  external_url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .or(z.literal(""))
    .refine((val) => !val || isSafeHttpUrl(val), "External URL must start with http:// or https://"),
  is_published: z.boolean(),
});

export type PortfolioItemFormValues = z.infer<typeof portfolioItemSchema>;
