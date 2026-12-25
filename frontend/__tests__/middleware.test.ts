import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { AUTH_ROLE_COOKIE, AUTH_SESSION_COOKIE, isSafeInternalRedirect, sanitizeRedirectPath } from "@/lib/auth";
import { buildContentSecurityPolicy, middleware } from "@/middleware";

function extractNonce(csp: string | null): string | null {
  if (!csp) return null;
  const match = csp.match(/'nonce-([^']+)'/);
  return match?.[1] ?? null;
}

describe("Security middleware & open-redirect protection", () => {
  it("generates unique CSP nonces across requests and sets security headers", () => {
    const req1 = new NextRequest("https://vorksy.example/projects");
    const req2 = new NextRequest("https://vorksy.example/projects");

    const res1 = middleware(req1);
    const res2 = middleware(req2);

    const csp1 = res1.headers.get("Content-Security-Policy");
    const csp2 = res2.headers.get("Content-Security-Policy");
    const nonce1 = extractNonce(csp1);
    const nonce2 = extractNonce(csp2);

    expect(nonce1).toBeTruthy();
    expect(nonce2).toBeTruthy();
    expect(nonce1).not.toEqual(nonce2);

    expect(res1.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res1.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res1.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res1.headers.get("Permissions-Policy")).toContain("camera=()");
    expect(res1.headers.get("Strict-Transport-Security")).toContain("max-age=63072000");
  });

  it("omits unsafe-inline and unsafe-eval from production script-src", () => {
    const csp = buildContentSecurityPolicy("test-nonce-123", true);
    const scriptDirective = csp
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("script-src"));

    expect(scriptDirective).toBeDefined();
    expect(scriptDirective).toContain("'nonce-test-nonce-123'");
    expect(scriptDirective).toContain("'strict-dynamic'");
    expect(scriptDirective).not.toContain("'unsafe-inline'");
    expect(scriptDirective).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self'");
  });

  it("redirects unauthenticated requests for protected routes to /login", () => {
    for (const protectedPath of ["/client", "/freelancer/projects", "/admin/audit"]) {
      const req = new NextRequest(`https://vorksy.example${protectedPath}`);
      const res = middleware(req);
      expect(res.status).toBe(307);
      const location = res.headers.get("location");
      expect(location).toContain("/login");
      expect(location).toContain(`next=${encodeURIComponent(protectedPath)}`);
    }
  });

  it("allows unauthenticated /admin/login and blocks cross-role access on /client, /freelancer, /admin", () => {
    const adminLoginReq = new NextRequest("https://vorksy.example/admin/login");
    expect(middleware(adminLoginReq).status).toBe(200);

    const adminOnClientReq = new NextRequest("https://vorksy.example/client", {
      headers: {
        cookie: `${AUTH_SESSION_COOKIE}=sess123; ${AUTH_ROLE_COOKIE}=admin`,
      },
    });
    expect(middleware(adminOnClientReq).status).toBe(307);

    const clientReq = new NextRequest("https://vorksy.example/admin", {
      headers: {
        cookie: `${AUTH_SESSION_COOKIE}=sess123; ${AUTH_ROLE_COOKIE}=client`,
      },
    });
    const deniedRes = middleware(clientReq);
    expect(deniedRes.status).toBe(307);
    expect(deniedRes.headers.get("location")).toContain("/login");

    const adminReq = new NextRequest("https://vorksy.example/admin", {
      headers: {
        cookie: `${AUTH_SESSION_COOKIE}=sess123; ${AUTH_ROLE_COOKIE}=admin`,
      },
    });
    const allowedRes = middleware(adminReq);
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers.get("Cache-Control")).toBe("no-store, private");
  });

  it("rejects open redirect targets", () => {
    expect(isSafeInternalRedirect("/client/projects?tab=open")).toBe(true);
    expect(isSafeInternalRedirect("https://evil.example")).toBe(false);
    expect(isSafeInternalRedirect("//evil.example")).toBe(false);
    expect(isSafeInternalRedirect("/\\evil.example")).toBe(false);
    expect(isSafeInternalRedirect("/ok\r\nLocation: https://evil.example")).toBe(false);
    expect(sanitizeRedirectPath("//evil.example", "/")).toBe("/");
  });
});
