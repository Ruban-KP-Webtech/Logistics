import { AUTH_URL, BASE_URL, REQUEST_TIMEOUT_MS } from "@/config/env";
import { getToken } from "@/lib/storage";

export class ApiError extends Error {
  status: number;
  payload: unknown;
  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
  get isNetworkError() {
    return this.status === 0;
  }
}

/** Every backend endpoint answers { status: 1 | 0, message?, data?, count? }. */
export type ApiResponse<T = any> = {
  status?: number;
  message?: string;
  data?: T;
  count?: number;
  [key: string]: any;
};

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

async function send<T>(
  method: "GET" | "POST" | "DELETE",
  fullUrl: string,
  body: BodyInit | undefined,
  extraHeaders: Record<string, string>,
  timeoutMs: number,
): Promise<T> {
  const token = await getToken();

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...extraHeaders,
  };
  // Raw token, NO "Bearer " prefix — same as ApiService.setHeaders().
  if (token) headers.Authorization = token;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(fullUrl, { method, headers, body, signal: controller.signal });
  } catch (err: any) {
    clearTimeout(timer);
    if (err?.name === "AbortError") throw new ApiError("Request timed out.", 0);
    throw new ApiError(
      `Could not reach ${fullUrl}. Check the network, the API address and that the server is running.`,
      0,
    );
  }
  clearTimeout(timer);

  const text = await res.text();
  let payload: any = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!res.ok) {
    // A 401 from the login call is "wrong password", not an expired session.
    if (res.status === 401 && !fullUrl.endsWith("login-admin")) onUnauthorized?.();
    const message = payload?.message ?? payload?.error ?? `Request failed (${res.status})`;
    throw new ApiError(String(message), res.status, payload);
  }

  return payload as T;
}

function json<T>(method: "GET" | "POST" | "DELETE", fullUrl: string, body?: unknown) {
  return send<T>(
    method,
    fullUrl,
    body === undefined ? undefined : JSON.stringify(body),
    body === undefined ? {} : { "Content-Type": "application/json" },
    REQUEST_TIMEOUT_MS,
  );
}

/**
 * Many controllers reply HTTP 200 with { status: 0, message } on a business
 * error (e.g. "Token expired or invalid"). The web checks r?.status !== 1 by
 * hand; here it becomes a thrown ApiError so screens have one error path.
 */
function ensureOk<T extends ApiResponse>(res: T): T {
  if (res && typeof res === "object" && Number(res.status) === 0) {
    throw new ApiError(String(res.message || "Request failed"), 200, res);
  }
  return res;
}

export const api = {
  /** this.api.get(url) */
  get: <T = any>(url: string) => json<T>("GET", BASE_URL + url),

  /** this.api.post(url, body) */
  post: <T = any>(url: string, body: any = {}) => json<T>("POST", BASE_URL + url, body),

  /** this.api.postAuth(url, body) — hits authurl (/n1/api/) */
  postAuth: <T = any>(url: string, body: any = {}) => json<T>("POST", AUTH_URL + url, body),

  /** this.api.delete(url, id) */
  del: <T = any>(url: string, id: string | number) => json<T>("DELETE", BASE_URL + url + id),

  /** multipart/form-data — no Content-Type header, fetch adds the boundary. */
  postForm: <T = any>(url: string, form: FormData) =>
    send<T>("POST", BASE_URL + url, form, {}, 120_000),

  /** POST that also throws on { status: 0 }. */
  call: async <T = any>(url: string, body: any = {}) =>
    ensureOk(await json<ApiResponse<T>>("POST", BASE_URL + url, body)),

  /** postAuth that also throws on { status: 0 }. */
  callAuth: async <T = any>(url: string, body: any = {}) =>
    ensureOk(await json<ApiResponse<T>>("POST", AUTH_URL + url, body)),

  /** postForm that also throws on { status: 0 }. */
  callForm: async <T = any>(url: string, form: FormData) =>
    ensureOk(await send<ApiResponse<T>>("POST", BASE_URL + url, form, {}, 120_000)),
};

/** Readable message for a toast from anything thrown. */
export function errorMessage(err: unknown, fallback = "Request failed"): string {
  if (err instanceof ApiError) return err.message || fallback;
  if (err instanceof Error) return err.message || fallback;
  return fallback;
}

/** JSON columns come back from MariaDB as text — read them as a list. */
export function toList<T = any>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (typeof v === "string" && v.trim()) {
    try {
      const x = JSON.parse(v);
      return Array.isArray(x) ? (x as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** Full URL of a file under /n1/ (e.g. "public/exp/booking/x.pdf"). */
export function fileUrl(path?: string | null): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return BASE_URL + String(path).replace(/^\/+/, "");
}
