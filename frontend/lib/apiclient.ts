import { SITE_CONFIG } from "@/config/navigation";
import { sanitizeRedirectPath } from "@/lib/auth";
import { signOutFirebase } from "@/lib/firebase";
import {
  useAuthStore,
  type AuthUserSummary,
  type TokenResponsePayload,
} from "@/stores/use-auth-store";

export const CSRF_COOKIE_NAME = "vorksy_csrf_token";
export const CSRF_HEADER_NAME = "X-CSRF-Token";
const DEFAULT_TIMEOUT_MS = 15_000;

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const NO_REFRESH_PATHS = new Set([
  "/auth/refresh",
  "/auth/login",
  "/auth/firebase",
  "/auth/register",
  "/auth/send-otp",
  "/auth/verify-otp",
  "/auth/forgot-password",
  "/auth/reset-password",
]);

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    request_id?: string | null;
    details?: unknown;
  };
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    requestId: string | null = null,
    retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  timeoutMs?: number;
  skipAuth?: boolean;
  skipRefresh?: boolean;
  _retried?: boolean;
}

let inFlightRefresh: Promise<TokenResponsePayload | null> | null = null;

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }
  const cookies = document.cookie ? document.cookie.split(";") : [];
  const prefix = `${name}=`;
  for (const part of cookies) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function getCsrfToken(): string | null {
  return readCookie(CSRF_COOKIE_NAME) ?? useAuthStore.getState().csrfToken;
}

function normalizePath(path: string): string {
  if (path.startsWith("http")) {
    try {
      const parsed = new URL(path);
      return parsed.pathname.replace(/^\/api\/v1/, "");
    } catch {
      return path;
    }
  }
  return path.startsWith("/") ? path : `/${path}`;
}

function buildUrl(path: string): string {
  if (path.startsWith("http")) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    return `/api/v1${normalized}`;
  }
  return `${SITE_CONFIG.apiBaseUrl}${normalized}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const abortFromExternal = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", abortFromExternal, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiClientError(
        "The request timed out. Please check your connection and try again.",
        408,
        "REQUEST_TIMEOUT",
      );
    }
    throw new ApiClientError(
      "Unable to reach the VORKSY server. Please try again.",
      0,
      "NETWORK_ERROR",
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", abortFromExternal);
    }
  }
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  let parsed: ApiErrorBody | null = null;
  try {
    parsed = (await response.json()) as ApiErrorBody;
  } catch {
    parsed = null;
  }
  const retryHeader = response.headers.get("Retry-After");
  const retryAfterSeconds = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : null;
  return new ApiClientError(
    parsed?.error?.message ?? `Request failed with status ${response.status}`,
    response.status,
    parsed?.error?.code ?? `HTTP_${response.status}`,
    parsed?.error?.request_id ?? null,
    retryAfterSeconds,
  );
}

/**
 * Execute a single-flight refresh request using the HttpOnly refresh cookie + CSRF header.
 * Concurrent callers share the exact same in-flight promise.
 */
export async function refreshAccessToken(): Promise<TokenResponsePayload | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const headers = new Headers();
      const csrfToken = getCsrfToken();
      if (csrfToken) {
        headers.set(CSRF_HEADER_NAME, csrfToken);
      }

      const response = await fetchWithTimeout(
        buildUrl("/auth/refresh"),
        {
          method: "POST",
          headers,
          credentials: "include",
        },
        DEFAULT_TIMEOUT_MS,
      );

      if (!response.ok) {
        useAuthStore.getState().clearSession();
        return null;
      }

      const payload = (await response.json()) as TokenResponsePayload;
      useAuthStore.getState().setSession(payload);
      return payload;
    } catch {
      useAuthStore.getState().clearSession();
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

/**
 * Re-establish in-memory authentication after a page reload using the HttpOnly refresh cookie.
 */
export async function rehydrateSession(): Promise<AuthUserSummary | null> {
  const state = useAuthStore.getState();
  if (state.accessToken && state.user) {
    return state.user;
  }
  const hasHint = Boolean(readCookie("vorksy_session") || getCsrfToken());
  if (!hasHint) {
    useAuthStore.getState().setSessionInitialized(true);
    return null;
  }
  const refreshed = await refreshAccessToken();
  return refreshed?.user ?? null;
}

export async function logoutSession(options: { allDevices?: boolean } = {}): Promise<void> {
  const endpoint = options.allDevices ? "/auth/logout-all" : "/auth/logout";
  try {
    await apiRequest(endpoint, {
      method: "POST",
      skipRefresh: true,
    });
  } finally {
    useAuthStore.getState().clearSession();
    void signOutFirebase();
  }
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const {
    body,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipAuth = false,
    skipRefresh = false,
    _retried = false,
    headers: rawHeaders,
    method: rawMethod,
    ...rest
  } = options;

  const method = (rawMethod ?? "GET").toUpperCase();
  const headers = new Headers(rawHeaders);

  if (body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const accessToken = useAuthStore.getState().accessToken;
    if (accessToken && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  if (STATE_CHANGING_METHODS.has(method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken && !headers.has(CSRF_HEADER_NAME)) {
      headers.set(CSRF_HEADER_NAME, csrfToken);
    }
  }

  const response = await fetchWithTimeout(
    buildUrl(path),
    {
      ...rest,
      method,
      headers,
      credentials: "include",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
    timeoutMs,
  );

  const normalizedPath = normalizePath(path);
  const canAttemptRefresh =
    response.status === 401 &&
    !skipAuth &&
    !skipRefresh &&
    !_retried &&
    !NO_REFRESH_PATHS.has(normalizedPath);

  if (canAttemptRefresh) {
    const refreshed = await refreshAccessToken();
    if (refreshed?.access_token) {
      return apiRequest<T>(path, {
        ...options,
        _retried: true,
      });
    }
    throw new ApiClientError("Your session has expired. Please sign in again.", 401, "SESSION_EXPIRED");
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function getSafePostAuthRedirect(nextParam: string | null | undefined, accountType: string): string {
  const roleDefault =
    accountType === "admin"
      ? "/admin"
      : accountType === "freelancer"
        ? "/freelancer"
        : "/client";
  return sanitizeRedirectPath(nextParam, roleDefault);
}
