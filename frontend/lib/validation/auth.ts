import { z } from "zod";

export const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/;
export const INDIAN_OR_E164_PHONE_REGEX = /^(\+91[6-9]\d{9}|[6-9]\d{9}|\+[1-9]\d{6,14})$/;

export const strongPasswordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  .max(128, "Password must not exceed 128 characters.")
  .regex(/[A-Z]/, "Include at least one uppercase letter.")
  .regex(/[a-z]/, "Include at least one lowercase letter.")
  .regex(/\d/, "Include at least one digit.")
  .regex(/[^A-Za-z0-9]/, "Include at least one special character.");

export const WORKER_SPECIALIZATIONS = [
  "electrical",
  "media_production",
  "it_solutions",
] as const;

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name.").max(150),
    email: z.string().trim().email("Enter a valid email address."),
    countryCode: z.string().regex(/^\+\d{1,4}$/, "Select a valid dial code."),
    phoneNumber: z
      .string()
      .trim()
      .regex(/^\d{7,15}$/, "Enter a valid mobile number (10 digits for India)."),
    accountType: z.enum(["client", "freelancer"]),
    workerSpecialization: z.enum(WORKER_SPECIALIZATIONS).nullable().optional(),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
    acceptedTerms: z.boolean().refine((val) => val === true, {
      message: "You must accept the Terms of Service and Privacy Policy.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine(
    (data) => data.accountType !== "freelancer" || Boolean(data.workerSpecialization),
    {
      message: "Select your professional specialization before registering.",
      path: ["workerSpecialization"],
    },
  )
  .refine(
    (data) => {
      if (data.countryCode === "+91") {
        return /^[6-9]\d{9}$/.test(data.phoneNumber);
      }
      return true;
    },
    {
      message: "Indian mobile numbers must be 10 digits starting with 6-9.",
      path: ["phoneNumber"],
    },
  );

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your email address or mobile number.")
    .refine(
      (val) =>
        z.string().email().safeParse(val).success ||
        INDIAN_OR_E164_PHONE_REGEX.test(val.replace(/[\s\-()]/g, "")),
      "Enter a valid email address or mobile number (+91).",
    ),
  password: z.string().min(1, "Enter your password."),
});

export const otpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export const forgotPasswordSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your registered email or mobile number.")
    .refine(
      (val) =>
        z.string().email().safeParse(val).success ||
        INDIAN_OR_E164_PHONE_REGEX.test(val.replace(/[\s\-()]/g, "")),
      "Enter a valid email address or mobile number.",
    ),
});

export const resetPasswordSchema = z
  .object({
    identifier: z.string().trim().min(3, "Enter your email or mobile number."),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit recovery OTP."),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const adminMfaTotpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit authenticator code."),
});

export const adminMfaRecoverySchema = z.object({
  recoveryCode: z
    .string()
    .trim()
    .min(8, "Enter a valid recovery code.")
    .max(24),
});

export const discoverySearchSchema = z.object({
  q: z.string().trim().max(120, "Keyword is too long.").optional().default(""),
  city: z.string().trim().max(80, "City name is too long.").optional().default(""),
  pin: z
    .string()
    .trim()
    .refine((val) => val === "" || INDIAN_PIN_REGEX.test(val), "Enter a valid 6-digit Indian PIN code.")
    .optional()
    .default(""),
});

export type RegisterFormValues = z.infer<typeof registerSchema>;
export type LoginFormValues = z.infer<typeof loginSchema>;
export type OtpFormValues = z.infer<typeof otpSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
export type DiscoverySearchValues = z.infer<typeof discoverySearchSchema>;
