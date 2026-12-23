/** Scan Activity API (GET /admin/scans, GET /admin/scans/{scan_id}). */

import { queryString } from "./api";
import type { AdminProfile } from "./auth";
import type { Page } from "./companies";

export type ScanResult = "GENUINE_FIRST_SCAN" | "ALREADY_SCANNED" | "INVALID_CODE" | "EXPIRED" | "REVOKED" | "RATE_LIMITED" | "ERROR";
export type ScanChannel = "WEB" | "MOBILE_APP" | "WHATSAPP";

export const SCAN_RESULTS: ScanResult[] = ["GENUINE_FIRST_SCAN", "ALREADY_SCANNED", "INVALID_CODE", "EXPIRED", "REVOKED", "RATE_LIMITED", "ERROR"];
export const SCAN_CHANNELS: ScanChannel[] = ["WEB", "MOBILE_APP", "WHATSAPP"];

export interface ScanItem {
  scan_id: number;
  scan_ref: string;
  /** UTC; show it in IST. */
  scanned_at: string;
  result: ScanResult | string;
  /** True only for GENUINE_FIRST_SCAN. */
  is_genuine: boolean;
  /** 1 = the label's first scan; 2 or more may mean a copied QR. Null for a made-up code. */
  scan_number: number | null;
  channel: ScanChannel | string;
  city: string | null;
  country_code: string | null;
  /** label, product, batch and brand are null for a made-up code (INVALID_CODE). */
  label: { code_serial: string; status: string } | null;
  product: { product_id: string; sku: string; name: string } | null;
  batch: { batch_id: string; batch_number: string; expiry_date: string | null; status: string } | null;
  brand: { brand_id: string; brand_code: string; name: string } | null;
  /** Null when the scan came without a registered device. */
  device: { device_id: string; platform: string } | null;
}

export interface LabelAlert {
  alert_id: string;
  alert_type: string;
  severity: string;
  status: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ScanDetail extends Omit<ScanItem, "label" | "device"> {
  label: (NonNullable<ScanItem["label"]> & { total_scans: number; first_verified_at: string | null; first_verified_scan_id: number | null }) | null;
  device:
    | (NonNullable<ScanItem["device"]> & {
        model: string | null;
        app_version: string | null;
        is_blocked: boolean;
        first_seen_at: string;
        last_seen_at: string | null;
      })
    | null;
  network: { ip_address: string | null; user_agent: string | null };
  /** Null when the phone did not share its location. */
  gps: { latitude: number; longitude: number; accuracy_m: number | null } | null;
  /** The label's newest 10 alerts; [] for a made-up code. */
  label_alerts: LabelAlert[];
}

/** Every filter the list takes. An empty value means "All". */
export interface ScanFilters {
  result: string;
  channel: string;
  brand_id: string;
  product_id: string;
  batch_id: string;
  code_serial: string;
  device_id: string;
  from_date: string;
  to_date: string;
}

export const FILTER_KEYS: (keyof ScanFilters)[] = [
  "result",
  "channel",
  "brand_id",
  "product_id",
  "batch_id",
  "code_serial",
  "device_id",
  "from_date",
  "to_date",
];

type Fetcher = <T>(path: string, init?: RequestInit) => Promise<T>;

export function listScans(fetcher: Fetcher, filters: ScanFilters, cursor: string | null, limit = 50) {
  return fetcher<Page<ScanItem>>(`/admin/scans${queryString({ ...filters, limit, cursor })}`);
}

export function getScan(fetcher: Fetcher, scanId: number) {
  return fetcher<ScanDetail>(`/admin/scans/${scanId}`);
}

/** IP address, browser, GPS and device are personal data: a VIEWER gets 403, so the page hides the link. */
export const SCAN_DETAIL_ROLES = ["SUPER_ADMIN", "OPERATIONS", "SUPPORT"];

export function canSeeScanDetail(admin: AdminProfile | null): boolean {
  return !!admin && SCAN_DETAIL_ROLES.includes(admin.role);
}

export const RESULT_LABEL: Record<string, string> = {
  GENUINE_FIRST_SCAN: "Genuine",
  ALREADY_SCANNED: "Already scanned",
  INVALID_CODE: "Invalid code",
  EXPIRED: "Expired",
  REVOKED: "Revoked",
  RATE_LIMITED: "Rate limited",
  ERROR: "Error",
};

export const RESULT_TONE: Record<string, string> = {
  GENUINE_FIRST_SCAN: "bg-success-bg text-success",
  ALREADY_SCANNED: "bg-warning-bg text-warning",
  INVALID_CODE: "bg-danger-bg text-danger",
  EXPIRED: "bg-warning-bg text-warning",
  REVOKED: "bg-danger-bg text-danger",
  RATE_LIMITED: "bg-info-bg text-info",
  ERROR: "bg-surface-muted text-text-muted",
};

/** A scan_id from the address bar: a positive whole number, or null. */
export function parseScanId(value: string | null): number | null {
  if (!value || !/^[1-9][0-9]{0,18}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}
