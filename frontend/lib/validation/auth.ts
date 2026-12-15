import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(12, "Password must be at least 12 characters."),
});

export const otpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export const phoneSchema = z.object({
  countryCode: z.string().regex(/^\+\d{1,4}$/, "Select a valid country dial code."),
  number: z
    .string()
    .trim()
    .regex(/^\d{7,15}$/, "Enter 7 to 15 digits without spaces or symbols."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type OtpFormValues = z.infer<typeof otpSchema>;
