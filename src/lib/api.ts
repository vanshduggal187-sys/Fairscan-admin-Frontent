/** Thin fetch wrapper for the FairScan API ({"error": {"code", "message", "fields"}} on failure). */

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "/api/v1";

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: FieldError[];
  /** Seconds from the Retry-After header (503 SERVICE_BUSY / SERVICE_UNAVAILABLE), if sent. */
  readonly retryAfter: number | null;

  constructor(status: number, code: string, message: string, fields: FieldError[] = [], retryAfter: number | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.retryAfter = retryAfter;
  }

  /** The message for one form field, if the server rejected it. */
  fieldMessage(field: string): string | undefined {
    return this.fields.find((f) => f.field === field)?.message;
  }
}

const NETWORK_MESSAGE = "Can't reach the FairScan server. Check your connection and try again.";
const UNREACHABLE_MESSAGE = "The FairScan server isn't responding. Please try again in a moment.";
const MAX_BUSY_RETRIES = 2;

/** "?a=1&b=2" from the values that are set; empty strings and undefined are left out. */
export function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** A file the API answered with (e.g. the QR label PDF), plus the response headers. */
export interface DownloadedFile {
  blob: Blob;
  filename: string;
  headers: Headers;
}

/** "json" (default): parse the body. "file": return it as a DownloadedFile. */
export type ResponseMode = "json" | "file";

export async function apiFetch<T>(path: string, init: RequestInit = {}, mode: ResponseMode = "json"): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) headers.set("Accept", mode === "file" ? "application/pdf, application/json" : "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const isRead = !init.method || init.method.toUpperCase() === "GET";
  let response: Response;
  for (let attempt = 0; ; attempt++) {
    try {
      response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    } catch {
      throw new ApiError(0, "NETWORK_ERROR", NETWORK_MESSAGE);
    }
    // 503 SERVICE_BUSY / SERVICE_UNAVAILABLE: wait the Retry-After seconds and try a read again.
    const wait = Number(response.headers.get("Retry-After"));
    if (response.status !== 503 || !isRead || attempt >= MAX_BUSY_RETRIES || !(wait > 0 && wait <= 10)) break;
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  }

  if (response.status === 204) return undefined as T;

  if (mode === "file" && response.ok) {
    const disposition = response.headers.get("Content-Disposition") ?? "";
    const filename = /filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? "download";
    return { blob: await response.blob(), filename, headers: response.headers } as T;
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    const retryAfter = Number(response.headers.get("Retry-After"));
    const wait = retryAfter > 0 ? Math.ceil(retryAfter) : null;
    if (!error) {
      // Not the FairScan API's own error format: a proxy, gateway or dev server answered
      // for it (e.g. the backend is not running).
      throw new ApiError(response.status, "UPSTREAM_ERROR", UNREACHABLE_MESSAGE, [], wait);
    }
    throw new ApiError(response.status, error.code ?? "HTTP_ERROR", error.message ?? UNREACHABLE_MESSAGE, error.fields ?? [], wait);
  }
  if (body === null) {
    // A success status without JSON, e.g. a static host answering an /api path with index.html
    // because VITE_API_BASE_URL points at the wrong server. Fail here, not in the caller.
    throw new ApiError(response.status, "UPSTREAM_ERROR", UNREACHABLE_MESSAGE);
  }
  return body as T;
}

/**
 * True when the backend has no such route yet: FastAPI answers 404 NOT_FOUND for an unknown path
 * and 405 METHOD_NOT_ALLOWED when the path exists for another method (GET /admin/companies, but
 * no POST yet). Screens use it to say which endpoint is missing instead of a generic error.
 */
export function isMissingEndpoint(error: unknown): boolean {
  return error instanceof ApiError && ((error.status === 404 && error.code === "NOT_FOUND") || error.status === 405);
}

/** Saves a downloaded file through the browser. */
export function saveFile({ blob, filename }: DownloadedFile) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
