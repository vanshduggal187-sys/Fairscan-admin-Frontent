/**
 * Audit Log: GET /admin/audit-logs, every admin action newest first.
 *
 * SUPER_ADMIN only: it holds other admins' emails, IP addresses and failed sign-ins. Every other role
 * gets 403 ROLE_NOT_ALLOWED, so the menu item, the route and the dashboard link are hidden for them.
 */
import { queryString } from "./api";
import type { AdminProfile } from "./auth";

type Fetcher = <T>(path: string, init?: RequestInit) => Promise<T>;

export interface AuditActor {
  type: string;
  id: string | null;
  name: string | null;
  email: string | null;
}

export interface AuditLogItem {
  audit_id: number;
  created_at: string;
  action: string;
  actor: AuditActor;
  brand: { brand_id: string; brand_code: string; name: string } | null;
  entity: { type: string; id: string | null };
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  request_id: string | null;
}

/** Every filter the list takes. An empty value means "All". */
export interface AuditFilters {
  action: string;
  actor_type: string;
  actor_id: string;
  brand_id: string;
  entity_type: string;
  entity_id: string;
  from_date: string;
  to_date: string;
}

export const AUDIT_FILTER_KEYS: (keyof AuditFilters)[] = [
  "action",
  "actor_type",
  "actor_id",
  "brand_id",
  "entity_type",
  "entity_id",
  "from_date",
  "to_date",
];

export const ACTOR_TYPES = ["PLATFORM_ADMIN", "CUSTOMER_USER", "CONSUMER", "SYSTEM"] as const;

export const ACTOR_TYPE_LABEL: Record<string, string> = {
  PLATFORM_ADMIN: "Admin",
  CUSTOMER_USER: "Customer user",
  CONSUMER: "Consumer",
  SYSTEM: "System",
};

/** Labels from the API doc. An action not listed here is shown by its own name, so a new one never breaks the page. */
export const ACTION_LABEL: Record<string, string> = {
  "code_job.create": "QR Codes Generated",
  "code_job.revoke": "Codes Cancelled",
  "batch.create": "Batch Added",
  "alert.status_change": "Alert Status Changed",
  "admin.signup": "Admin Signed Up",
  "admin.login": "Signed In",
  "admin.logout": "Signed Out",
  "admin.login_failed": "Failed Sign-in",
  "admin.locked": "Account Locked",
  "admin.refresh_token_reused": "Session Reuse Blocked",
  "admin.role_change": "Role Changed",
};

/** Security events, shown in red. */
export const WARNING_ACTIONS = new Set(["code_job.revoke", "admin.login_failed", "admin.locked", "admin.refresh_token_reused"]);

/** The kind of record an entry is about (audit_logs.entity_type is the table name). */
export const ENTITY_LABEL: Record<string, string> = {
  code_generation_jobs: "QR code job",
  product_batches: "Batch",
  products: "Product",
  brands: "Company",
  auth_codes: "Label",
  fraud_alerts: "Alert",
  platform_admins: "Admin",
  customer_users: "Customer user",
  user_sessions: "Sign-in session",
};

/** Names for the fields in old_values / new_values. Others are shown by their own name. */
export const FIELD_LABEL: Record<string, string> = {
  job_reference: "Job",
  quantity: "Labels",
  first_serial: "First serial",
  last_serial: "Last serial",
  product_id: "Product",
  batch_id: "Batch",
  codes_revoked: "Codes cancelled",
  reason: "Reason",
  batch_number: "Batch number",
  manufacturing_date: "Made on",
  expiry_date: "Expires",
  manufacturing_location: "Made at",
  status: "Status",
  email: "Email",
  role: "Role",
  failed_login_count: "Failed attempts",
  locked_until: "Locked until",
};

export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action;
}

export function canReadAuditLog(admin: AdminProfile | null): boolean {
  return admin?.role === "SUPER_ADMIN";
}

export function listAuditLogs(fetcher: Fetcher, filters: AuditFilters, cursor: string | null, limit = 15) {
  return fetcher<{ items: AuditLogItem[]; next_cursor: string | null }>(`/admin/audit-logs${queryString({ ...filters, limit, cursor })}`);
}
