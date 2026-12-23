/**
 * Fraud alerts (Suspicious Reports screen).
 *
 * GET   /admin/alerts               live
 * PATCH /admin/alerts/{alert_id}    proposed: docs/admin-api-contract.md section 6. Until it is deployed the
 *                                   status dropdown says the server can't change status yet (isMissingEndpoint).
 */
import { ApiError, isMissingEndpoint } from "./api";
import type { AdminProfile } from "./auth";

type Fetcher = <T>(path: string, init?: RequestInit) => Promise<T>;

export interface AlertItem {
  alert_id: string;
  alert_type: string;
  severity: string;
  status: string;
  title: string;
  details: Record<string, unknown>;
  brand_id: string | null;
  code_id: string | null;
  scan_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface AlertListResponse {
  items: AlertItem[];
  next_cursor: string | null;
}

/** The states an admin can put an alert in. DISMISSED is no longer offered (older rows may still have it). */
export const ALERT_STATUSES = ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

/** Who may change an alert's status. VIEWER is read-only. */
export const ALERT_TRIAGE_ROLES = ["SUPER_ADMIN", "OPERATIONS", "SUPPORT"];

export function canTriageAlerts(admin: AdminProfile | null): boolean {
  return !!admin && ALERT_TRIAGE_ROLES.includes(admin.role);
}

export function listAlerts(fetcher: Fetcher, params: URLSearchParams) {
  return fetcher<AlertListResponse>(`/admin/alerts?${params}`);
}

export function updateAlertStatus(fetcher: Fetcher, alertId: string, status: AlertStatus) {
  return fetcher<AlertItem>(`/admin/alerts/${encodeURIComponent(alertId)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

/** One line for a failed status change, shown under the dropdown. */
export function statusChangeError(error: unknown): string {
  if (isMissingEndpoint(error)) return "The server can't change alert status yet.";
  if (!(error instanceof ApiError)) return "Couldn't change the status. Please try again.";
  if (error.status === 404) return "This alert no longer exists. Refresh the list.";
  if ((error.status === 429 || error.status === 503) && error.retryAfter) {
    return `${error.message} Try again in ${error.retryAfter}s.`;
  }
  return error.message || "Couldn't change the status. Please try again.";
}
