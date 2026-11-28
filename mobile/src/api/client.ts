import { Platform } from "react-native";
import { getCachedToken, hydrateToken, persistToken } from "../lib/storage";

let runtimeOverrideBaseUrl: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setRuntimeApiBaseUrl(url: string | null): void {
  runtimeOverrideBaseUrl = url ? url.trim() : null;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function getApiBaseUrl(): string {
  const configured = (runtimeOverrideBaseUrl || process.env.EXPO_PUBLIC_API_URL || "").trim();
  if (configured) {
    let clean = configured.replace(/\/+$/, "");
    // Android emulator loopback (10.0.2.2) is unreachable from desktop browsers during Expo Web testing
    if (Platform.OS === "web" && !runtimeOverrideBaseUrl && clean.includes("://10.0.2.2")) {
      clean = clean.replace("://10.0.2.2", "://localhost");
    }
    return clean.endsWith("/api") ? clean : `${clean}/api`;
  }
  const defaultHost = Platform.OS === "android" ? "http://10.0.2.2:4010" : "http://localhost:4010";
  return `${defaultHost}/api`;
}

export function buildUrl(path: string): string {
  const base = getApiBaseUrl();
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

export function buildAuthenticatedUrl(path: string): string {
  const url = buildUrl(path);
  const token = getCachedToken();
  if (!token) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}token=${encodeURIComponent(token)}`;
}

export async function getToken(): Promise<string | null> {
  const cached = getCachedToken();
  if (cached) return cached;
  return hydrateToken();
}

export async function setToken(token: string | null): Promise<void> {
  await persistToken(token);
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: any;
  email?: string;
  suggestSignUp?: boolean;

  constructor(
    message: string,
    status: number,
    details?: any,
    extras?: { code?: string; email?: string; suggestSignUp?: boolean }
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    this.code = extras?.code;
    this.email = extras?.email;
    this.suggestSignUp = extras?.suggestSignUp;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; skipAuthClear?: boolean } = {}
): Promise<T> {
  const token = await getToken();
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

  const headers: Record<string, string> = {};
  if (!isFormData) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 30_000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(buildUrl(path), {
      ...options,
      signal: options.signal || controller.signal,
      headers: { ...(options.headers as Record<string, string>), ...headers },
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new ApiError("Request timed out. Please check your connection and try again.", 408);
    }
    throw new ApiError(
      err?.message || "Unable to reach the server. Check your API URL and network connection.",
      0
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (res.status === 204) {
    return undefined as unknown as T;
  }

  let body: any = null;
  try {
    body = await res.json();
  } catch {
    // Non-JSON or empty response body
  }

  if (!res.ok) {
    if (res.status === 401 && token && !options.skipAuthClear && !path.startsWith("/auth/login")) {
      unauthorizedHandler?.();
    }

    let errorMsg = body?.error || `Request failed (${res.status})`;
    if (body?.details?.fieldErrors) {
      const fieldIssues = Object.entries(body.details.fieldErrors)
        .filter(([, errs]) => Array.isArray(errs) && (errs as string[]).length > 0)
        .map(([field, errs]) => `${field}: ${(errs as string[]).join(", ")}`)
        .join("; ");
      if (fieldIssues && !errorMsg.includes(fieldIssues)) {
        errorMsg = `${errorMsg} (${fieldIssues})`;
      }
    }

    throw new ApiError(errorMsg, res.status, body?.details, {
      code: body?.code,
      email: body?.email,
      suggestSignUp: body?.suggestSignUp,
    });
  }

  return body as T;
}

export const api = {
  get: <T>(path: string, opts?: { timeoutMs?: number }) =>
    request<T>(path, { method: "GET", timeoutMs: opts?.timeoutMs }),
  post: <T>(path: string, data?: unknown, opts?: { timeoutMs?: number; skipAuthClear?: boolean }) =>
    request<T>(path, {
      method: "POST",
      body:
        data instanceof FormData
          ? data
          : data !== undefined
            ? JSON.stringify(data)
            : undefined,
      timeoutMs: opts?.timeoutMs,
      skipAuthClear: opts?.skipAuthClear,
    }),
  put: <T>(path: string, data?: unknown) =>
    request<T>(path, {
      method: "PUT",
      body:
        data instanceof FormData
          ? data
          : data !== undefined
            ? JSON.stringify(data)
            : undefined,
    }),
  patch: <T>(path: string, data?: unknown) =>
    request<T>(path, {
      method: "PATCH",
      body:
        data instanceof FormData
          ? data
          : data !== undefined
            ? JSON.stringify(data)
            : undefined,
    }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
