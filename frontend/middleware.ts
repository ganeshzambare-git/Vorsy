import { NextResponse, type NextRequest } from "next/server";

import {
  AUTH_ROLE_COOKIE,
  AUTH_SESSION_COOKIE,
  getRequiredRolesForPath,
  parseUserRole,
  sanitizeRedirectPath,
} from "@/lib/auth";

function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function resolveApiOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:8000";
  }
}

export function buildContentSecurityPolicy(nonce: string, isProduction: boolean): string {
  const apiOrigin = resolveApiOrigin();
  const scriptSrc = isProduction
    ? `'self' 'nonce-${nonce}' 'strict-dynamic' https://apis.google.com https://checkout.razorpay.com`
    : `'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval' https://apis.google.com https://checkout.razorpay.com`;

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://lh3.googleusercontent.com https://avatars.githubusercontent.com",
    "font-src 'self' data:",
    `connect-src 'self' ${apiOrigin} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://api.razorpay.com https://lumberjack.razorpay.com`,
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (isProduction) {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ");
}

function applySecurityHeaders(
  response: NextResponse,
  cspHeader: string,
  isHttps: boolean,
  isProduction: boolean,
): NextResponse {
  response.headers.set("Content-Security-Policy", cspHeader);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  );
  if (isHttps || isProduction) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload",
    );
  }
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const nonce = generateCspNonce();
  const isProduction = process.env.NODE_ENV === "production";
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";
  const cspHeader = buildContentSecurityPolicy(nonce, isProduction);

  const requiredRoles = getRequiredRolesForPath(pathname);
  if (requiredRoles) {
    const sessionToken = request.cookies.get(AUTH_SESSION_COOKIE)?.value;
    const userRole = parseUserRole(request.cookies.get(AUTH_ROLE_COOKIE)?.value);

    if (!sessionToken || !userRole || !requiredRoles.includes(userRole)) {
      const loginUrl = new URL("/login", request.url);
      const safeNext = sanitizeRedirectPath(`${pathname}${search}`, "/");
      loginUrl.searchParams.set("next", safeNext);
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set("Cache-Control", "no-store");
      return applySecurityHeaders(redirectResponse, cspHeader, isHttps, isProduction);
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  if (requiredRoles) {
    response.headers.set("Cache-Control", "no-store, private");
  }

  return applySecurityHeaders(response, cspHeader, isHttps, isProduction);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
