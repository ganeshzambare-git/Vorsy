import { z } from "zod";

import { INDIAN_PIN_REGEX } from "@/lib/validation/profiles";

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const ALLOWED_DOCUMENT_AND_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_DRAWING_PDF_BYTES = 15 * 1024 * 1024;
export const MIN_PROJECT_DESCRIPTION_CHARS = 50;

export const indianPhoneSchema = z
  .string()
  .trim()
  .refine(
    (raw) => /^(?:[6-9]\d{9}|\+91[6-9]\d{9})$/.test(raw),
    "Enter a valid 10-digit Indian mobile number (starting with 6-9 or +91).",
  );

export const strictEmailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.");

export const contactSchema = z.object({
  whatsapp: z
    .string()
    .trim()
    .refine(
      (raw) => /^(?:[6-9]\d{9}|\+91[6-9]\d{9})$/.test(raw),
      "Enter a valid 10-digit Indian WhatsApp number (starting with 6-9 or +91).",
    ),
  phone: z
    .string()
    .trim()
    .refine(
      (raw) => /^(?:[6-9]\d{9}|\+91[6-9]\d{9})$/.test(raw),
      "Enter a valid 10-digit Indian calling number (starting with 6-9 or +91).",
    ),
  email: strictEmailSchema,
});

export const addressSchema = z.object({
  addressLine: z
    .string()
    .trim()
    .min(5, "Enter a complete street/site address (at least 5 characters)."),
  city: z.string().trim().min(2, "City is required."),
  state: z.string().trim().min(2, "State is required."),
  pinCode: z
    .string()
    .trim()
    .refine(
      (raw) => INDIAN_PIN_REGEX.test(raw),
      "Enter a valid 6-digit Indian PIN code (cannot start with 0).",
    ),
});

export const meaningfulDescriptionSchema = z
  .string()
  .trim()
  .refine(
    (raw) => raw.replace(/\s+/g, " ").length >= MIN_PROJECT_DESCRIPTION_CHARS,
    `Provide at least ${MIN_PROJECT_DESCRIPTION_CHARS} meaningful characters.`,
  );

export const httpsUrlSchema = z.string().trim().refine((raw) => {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}, "Enter a valid https:// URL.");

export interface StagedServiceFile {
  localId: string;
  file: File;
  previewUrl: string | null;
  status: "ready" | "uploading" | "quarantined" | "clean" | "infected" | "failed" | "error";
  uploadId: string | null;
  scanStatus: string | null;
  errorMessage: string | null;
}

export interface AddressInputValues {
  addressLine: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface ContactInputValues {
  whatsapp: string;
  phone: string;
  email: string;
}

export interface ConstraintStatusItem {
  key: "media" | "location" | "contact" | "description" | "parameters";
  label: string;
  detail: string;
  complete: boolean;
}

export interface ConstraintValidationResult {
  constraints: ConstraintStatusItem[];
  allPassed: boolean;
  fieldErrors: Record<string, string>;
}

export function isValidIndianPhoneStrict(raw: string): boolean {
  return indianPhoneSchema.safeParse(raw).success;
}

export function isValidEmailStrict(raw: string): boolean {
  return strictEmailSchema.safeParse(raw).success;
}

export function isValidPinStrict(raw: string): boolean {
  return INDIAN_PIN_REGEX.test(raw.trim());
}

export function isValidHttpsUrlStrict(raw: string): boolean {
  return httpsUrlSchema.safeParse(raw).success;
}

export function parsePositiveIntStrict(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  return parsed;
}

export function validateServiceFile(
  file: File,
  { allowPdf }: { allowPdf: boolean },
): string | null {
  const allowed = allowPdf ? ALLOWED_DOCUMENT_AND_IMAGE_MIME_TYPES : ALLOWED_IMAGE_MIME_TYPES;
  if (!allowed.has(file.type)) {
    return allowPdf
      ? `${file.name}: Only JPG, JPEG, PNG, WebP images or PDF documents are allowed.`
      : `${file.name}: Only JPG, JPEG, PNG, or WebP reference images are allowed.`;
  }
  const maxBytes = file.type === "application/pdf" ? MAX_DRAWING_PDF_BYTES : MAX_IMAGE_FILE_BYTES;
  if (file.size <= 0 || file.size > maxBytes) {
    const limitLabel = file.type === "application/pdf" ? "15 MB" : "10 MB";
    return `${file.name}: File size must be greater than 0 and under ${limitLabel}.`;
  }
  return null;
}

export function collectZodFieldErrors(
  result: z.ZodSafeParseResult<unknown>,
  prefix?: string,
): Record<string, string> {
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join(".");
    const fullKey = prefix ? (path ? `${prefix}.${path}` : prefix) : path;
    if (fullKey && !errors[fullKey]) {
      errors[fullKey] = issue.message;
    }
  }
  return errors;
}

export function validateAddressFields(
  values: AddressInputValues,
): Partial<Record<keyof AddressInputValues, string>> {
  const parsed = addressSchema.safeParse(values);
  return collectZodFieldErrors(parsed) as Partial<Record<keyof AddressInputValues, string>>;
}

export function validateContactFields(
  values: ContactInputValues,
): Partial<Record<keyof ContactInputValues, string>> {
  const parsed = contactSchema.safeParse(values);
  return collectZodFieldErrors(parsed) as Partial<Record<keyof ContactInputValues, string>>;
}

export function countUsableFiles(files: StagedServiceFile[]): number {
  return files.filter(
    (f) => f.status !== "error" && f.status !== "infected" && f.status !== "failed",
  ).length;
}
