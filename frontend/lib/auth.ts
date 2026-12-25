import type { UserRole } from "@/types";

export const AUTH_SESSION_COOKIE = "vorksy_session";
export const AUTH_ROLE_COOKIE = "vorksy_role";

const PROTECTED_PREFIXES: Array<{ prefix: string; allowedRoles: UserRole[] }> = [
  { prefix: "/client", allowedRoles: ["client"] },
  { prefix: "/freelancer", allowedRoles: ["freelancer"] },
  { prefix: "/admin", allowedRoles: ["admin"] },
];

/**
 * Validate redirect targets strictly so protocol-relative (//evil.com),
 * external URLs, or backslash bypasses (/\\evil.com) are rejected.
 */
export function isSafeInternalRedirect(target: string | null | undefined): target is string {
  if (!target) return false;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return false;
  if (trimmed.includes("://")) return false;
  return !/[\r\n]/.test(trimmed);
}

export function sanitizeRedirectPath(
  target: string | null | undefined,
  fallback = "/",
): string {
  return isSafeInternalRedirect(target) ? target : fallback;
}

export function getRequiredRolesForPath(pathname: string): UserRole[] | null {
  if (pathname === "/admin/login") {
    return null;
  }
  if (pathname === "/admin/mfa-verify") {
    return ["admin"];
  }
  for (const rule of PROTECTED_PREFIXES) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      return rule.allowedRoles;
    }
  }
  return null;
}

export function parseUserRole(raw: string | undefined): UserRole | null {
  if (raw === "client" || raw === "freelancer" || raw === "admin") {
    return raw;
  }
  return null;
}
