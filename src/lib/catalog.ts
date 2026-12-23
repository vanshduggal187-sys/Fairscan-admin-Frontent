/**
 * Onboarding and label generation: brands (customers), customer users, products, batches and
 * QR generation jobs. Field names and limits follow FairScan_Data_Model.xlsx (v1.8).
 *
 * LIVE in the backend:           batches (list, add), POST /admin/code-jobs/view and /download,
 *                                GET /admin/code-jobs/{job_id}
 * PROPOSED (not deployed yet):   everything marked "proposed" below. The contract is written up in
 *                                docs/admin-api-contract.md for the backend team. Until a route is
 *                                deployed the screens show which endpoint is missing (isMissingEndpoint).
 */

import type { DownloadedFile, ResponseMode } from "./api";
import { ApiError, queryString } from "./api";
import type { Company, CompanyProduct, Page } from "./companies";

type Fetcher = <T>(path: string, init?: RequestInit, mode?: ResponseMode) => Promise<T>;
const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });
const id = (value: string) => encodeURIComponent(value);

/* ---------------- Limits from the data model ---------------- */

export const LIMITS = {
  brandCode: 24, // brands.brand_code is varchar(50), but the default serial prefix "<code>-YYMM-" must fit in 30
  brandName: 200, // brands.brand_name
  email: 320, // support_email, customer_users.email
  phone: 30, // support_phone, customer_users.phone
  fullName: 200, // customer_users.full_name
  designation: 100, // customer_users.designation
  sku: 100, // products.sku (unique per brand)
  productName: 300, // products.product_name
  category: 100, // products.category
  batchNumber: 100, // product_batches.batch_number (unique per product)
  location: 300, // product_batches.manufacturing_location
  serialPrefix: 30, // code_generation_jobs.serial_prefix
  maxLabelsPerJob: 1000, // API: CODE_JOB_MAX_QUANTITY (default 1000, server hard limit 2000)
} as const;

export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]*$/; // brand codes and serial prefixes: printed under every QR

export const CUSTOMER_ROLES = [
  { value: "CUSTOMER_ADMIN", label: "Customer admin", hint: "Manages their portal users, revokes labels, recalls batches" },
  { value: "CUSTOMER_MANAGER", label: "Customer manager", hint: "Tracks labels and scans, handles alerts and reports" },
  { value: "CUSTOMER_VIEWER", label: "Customer viewer", hint: "Read-only tracking of labels, scans and dashboards" },
] as const;
export type CustomerRole = (typeof CUSTOMER_ROLES)[number]["value"];

export type BatchStatus = "ACTIVE" | "RECALLED" | "CLOSED";

/* ---------------- Brands (customers) — proposed ---------------- */

/** brands row. `name` is brand_name, as the live GET /admin/companies already calls it. */
export interface NewBrand {
  brand_code: string;
  name: string;
  support_email?: string | null;
  support_phone?: string | null;
  status?: "ACTIVE" | "INACTIVE";
}

/** Proposed: POST /admin/companies → 201 Company. 409 BRAND_CODE_TAKEN. */
export function createBrand(fetcher: Fetcher, brand: NewBrand) {
  return fetcher<Company>("/admin/companies", post(brand));
}

/* ---------------- Customer users — proposed ---------------- */

export interface CustomerUser {
  customer_user_id: string;
  brand_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  designation: string | null;
  role: CustomerRole | string;
  status: "INVITED" | "ACTIVE" | "DISABLED" | string;
  last_login_at: string | null;
  created_at: string;
}

export interface NewCustomerUser {
  full_name: string;
  email: string;
  phone?: string | null;
  designation?: string | null;
  role: CustomerRole;
}

/** Proposed: POST /admin/companies/{brand_id}/users → 201 CustomerUser (status INVITED). 409 EMAIL_TAKEN. */
export function createCustomerUser(fetcher: Fetcher, brandId: string, user: NewCustomerUser) {
  return fetcher<CustomerUser>(`/admin/companies/${id(brandId)}/users`, post(user));
}

/** Proposed: GET /admin/companies/{brand_id}/users?limit&cursor → Page<CustomerUser>. */
export function listCustomerUsers(fetcher: Fetcher, brandId: string, cursor: string | null = null, limit = 50) {
  return fetcher<Page<CustomerUser>>(`/admin/companies/${id(brandId)}/users${queryString({ limit, cursor })}`);
}

/* ---------------- Products — proposed ---------------- */

export interface NewProduct {
  sku: string;
  name: string; // products.product_name
  category?: string | null;
  description?: string | null;
  image_url?: string | null;
  attributes: Record<string, string>; // products.attributes (jsonb)
  status?: "ACTIVE" | "INACTIVE";
}

/** Proposed: POST /admin/companies/{brand_id}/products → 201 CompanyProduct. 409 SKU_TAKEN. */
export function createProduct(fetcher: Fetcher, brandId: string, product: NewProduct) {
  return fetcher<CompanyProduct>(`/admin/companies/${id(brandId)}/products`, post(product));
}

/** Every product of a brand (live endpoint), following next_cursor. */
export async function listAllProducts(fetcher: Fetcher, brandId: string, maxPages = 20): Promise<CompanyProduct[]> {
  const all: CompanyProduct[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    const result: Page<CompanyProduct> = await fetcher(`/admin/companies/${id(brandId)}/products${queryString({ limit: 100, cursor })}`);
    all.push(...result.items);
    cursor = result.next_cursor;
    if (!cursor) break;
  }
  return all;
}

/* ---------------- Batches — live ---------------- */

export interface Batch {
  batch_id: string;
  product_id: string;
  batch_number: string;
  manufacturing_date: string | null; // YYYY-MM-DD
  expiry_date: string | null; // YYYY-MM-DD; labels expire at the end of this day
  manufacturing_location: string | null;
  status: BatchStatus | string;
  recall_reason: string | null;
  created_at: string;
}

export interface NewBatch {
  batch_number: string;
  manufacturing_date?: string | null;
  expiry_date?: string | null;
  manufacturing_location?: string | null;
}

/**
 * Live: GET /admin/companies/{brand_id}/products/{product_id}/batches?status&limit&cursor →
 * Page<Batch>, newest first. Returns every batch, following next_cursor. A product with no
 * batches is 200 with no items. 422 INVALID_CURSOR (the list changed under a page link) starts
 * again from the first page once.
 */
export async function listAllBatches(
  fetcher: Fetcher,
  brandId: string,
  productId: string,
  { status, maxPages = 20 }: { status?: BatchStatus; maxPages?: number } = {},
): Promise<Batch[]> {
  for (let restarted = false; ; restarted = true) {
    const all: Batch[] = [];
    let cursor: string | null = null;
    try {
      for (let page = 0; page < maxPages; page++) {
        const result: Page<Batch> = await fetcher(
          `/admin/companies/${id(brandId)}/products/${id(productId)}/batches${queryString({ status, limit: 100, cursor })}`,
        );
        all.push(...result.items);
        cursor = result.next_cursor;
        if (!cursor) break;
      }
      return all;
    } catch (e) {
      if (restarted || cursor === null || !(e instanceof ApiError) || e.code !== "INVALID_CURSOR") throw e;
    }
  }
}

/**
 * What to tell the admin when listing ("list") or adding ("add") a batch fails, by status and
 * error.code as the batches API documents them. 422 VALIDATION_ERROR field messages are shown on
 * their fields by the form; this is the message for the form or page.
 */
export function batchErrorMessage(error: ApiError, action: "list" | "add"): string {
  switch (error.status) {
    case 0:
      return error.message; // network: can't reach the server
    case 401:
      return "Your session has ended. Please sign in again.";
    case 403:
      return action === "add"
        ? "Your role can't add batches. Ask a Super Admin or Operations admin."
        : "Your role can't see this product's batches.";
    case 404:
      if (error.code === "BRAND_NOT_FOUND") return "This company wasn't found. It may have been removed: reload the page.";
      if (error.code === "PRODUCT_NOT_FOUND") return "This product wasn't found for this company. It may have been removed: reload the page.";
      return error.message;
    case 409:
      return error.code === "BATCH_NUMBER_TAKEN"
        ? "This product already has a batch with this number. Use another batch number."
        : error.message;
    case 422:
      if (error.code === "INVALID_CURSOR") return "The batch list changed while loading. Load it again.";
      return error.message || "Some values aren't valid. Check the fields and try again.";
    case 429:
    case 503:
      return `${error.message || "The server is busy."}${error.retryAfter ? ` Try again in ${error.retryAfter} seconds.` : " Try again in a moment."}`;
    default:
      return error.status >= 500 ? "The server ran into a problem. Please try again in a moment." : error.message;
  }
}

/** Today as YYYY-MM-DD where the server decides expiry (its EXPIRY_TIMEZONE, Asia/Kolkata). */
export const expiryToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/**
 * Why a batch can't get new labels, or null when it can. An expired batch keeps the status ACTIVE,
 * so its date is checked too; it still counts on its expiry day.
 */
export function batchBlocked(batch: Batch): string | null {
  if (batch.status !== "ACTIVE") return batch.status.toLowerCase();
  return batch.expiry_date && batch.expiry_date < expiryToday() ? "expired" : null;
}

/**
 * Live: POST /admin/companies/{brand_id}/products/{product_id}/batches → 201 Batch (SUPER_ADMIN,
 * OPERATIONS). Only batch_number is required; unknown fields are refused with 422. Errors: 401
 * INVALID_ACCESS_TOKEN, 403 ROLE_NOT_ALLOWED, 404 BRAND_NOT_FOUND / PRODUCT_NOT_FOUND, 409
 * BATCH_NUMBER_TAKEN, 422 VALIDATION_ERROR (error.fields), 503 SERVICE_BUSY / SERVICE_UNAVAILABLE.
 */
export function createBatch(fetcher: Fetcher, brandId: string, productId: string, batch: NewBatch) {
  return fetcher<Batch>(`/admin/companies/${id(brandId)}/products/${id(productId)}/batches`, post(batch));
}

/* ---------------- QR generation — live ---------------- */

export interface CodeJobRequest {
  product_id: string;
  batch_id: string;
  quantity: number;
  serial_prefix?: string; // leave out for "<BRAND_CODE>-<YYMM>-"
}

export interface CodeJobInfo {
  job_id: string;
  job_reference: string;
  status: string;
  quantity: number;
  codes_generated: number;
  first_serial: string;
  last_serial: string;
  brand_code: string;
  brand_name: string;
  sku: string;
  product_name: string;
  batch_number: string;
  expiry_date: string | null;
  requested_by: string;
  created_at: string;
  completed_at: string | null;
}

/**
 * Live: POST /admin/code-jobs/view or /download → 201 application/pdf, the only copy of the label tokens.
 * Every call makes new labels, except one that repeats an idempotency key: that gets 409 instead.
 */
export function generateLabels(fetcher: Fetcher, action: "view" | "download", request: CodeJobRequest, idempotencyKey: string) {
  return fetcher<DownloadedFile>(
    `/admin/code-jobs/${action}`,
    { ...post(request), headers: { "Idempotency-Key": idempotencyKey } },
    "file",
  );
}

/** Live: GET /admin/code-jobs/{job_id}. */
export function getCodeJob(fetcher: Fetcher, jobId: string) {
  return fetcher<CodeJobInfo>(`/admin/code-jobs/${id(jobId)}`);
}

/** The prefix the server uses when none is given: "<BRAND_CODE>-<YYMM>-". */
export function defaultSerialPrefix(brandCode: string, now = new Date()): string {
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, "0")}`;
  return `${brandCode}-${yymm}-`;
}

/** Suggests a brand code from a name: "Kesari Grove Spices" → "KESARIGROVE". */
export function suggestBrandCode(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  return words.join("").slice(0, 12);
}
