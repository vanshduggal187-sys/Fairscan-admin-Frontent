/** Companies API (GET /admin/companies, /admin/companies/{id}, /admin/companies/{id}/products). */

import { queryString } from "./api";

export type CompanyStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type ProductStatus = "ACTIVE" | "INACTIVE";

/** Counted over every QR label ever issued. issued = unused + verified + expired + revoked. */
export interface LabelSummary {
  issued: number;
  unused: number;
  verified: number;
  expired: number;
  revoked: number;
  scanned: number;
  scanned_more_than_once: number;
  total_scans: number;
  last_issued_at: string | null;
  last_scanned_at: string | null;
}

export interface Company {
  brand_id: string;
  brand_code: string;
  name: string;
  status: CompanyStatus | string;
  support_email: string | null;
  support_phone: string | null;
  created_at: string;
  updated_at: string;
  products: { total: number; active: number };
  labels: LabelSummary;
}

export interface CompanyProduct {
  product_id: string;
  sku: string;
  name: string;
  category: string | null;
  image_url: string | null;
  status: ProductStatus | string;
  created_at: string;
  updated_at: string;
  batches: { total: number; active: number; recalled: number };
  labels: LabelSummary;
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export const COMPANY_STATUSES: CompanyStatus[] = ["ACTIVE", "INACTIVE", "SUSPENDED"];
export const PRODUCT_STATUSES: ProductStatus[] = ["ACTIVE", "INACTIVE"];

type Fetcher = <T>(path: string, init?: RequestInit) => Promise<T>;

export interface ListQuery {
  q?: string;
  status?: string;
  limit?: number;
  cursor?: string | null;
}

export function listCompanies(fetcher: Fetcher, query: ListQuery) {
  return fetcher<Page<Company>>(`/admin/companies${queryString({ ...query })}`);
}

export function getCompany(fetcher: Fetcher, brandId: string) {
  return fetcher<Company>(`/admin/companies/${encodeURIComponent(brandId)}`);
}

export function listCompanyProducts(fetcher: Fetcher, brandId: string, query: ListQuery) {
  return fetcher<Page<CompanyProduct> & { brand_id: string }>(
    `/admin/companies/${encodeURIComponent(brandId)}/products${queryString({ ...query })}`,
  );
}

/** Every company, following next_cursor. The dashboard adds their numbers up. */
export async function listAllCompanies(fetcher: Fetcher, maxPages = 50): Promise<Company[]> {
  const all: Company[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    const result: Page<Company> = await listCompanies(fetcher, { limit: 100, cursor });
    all.push(...result.items);
    cursor = result.next_cursor;
    if (!cursor) break;
  }
  return all;
}

/** Possible copies / verified, or null when nothing is verified yet (show a dash, not 0%). */
export function copyRate(labels: LabelSummary): number | null {
  return labels.verified > 0 ? labels.scanned_more_than_once / labels.verified : null;
}

export function sumLabels(list: { labels: LabelSummary }[]): Omit<LabelSummary, "last_issued_at" | "last_scanned_at"> {
  const total = { issued: 0, unused: 0, verified: 0, expired: 0, revoked: 0, scanned: 0, scanned_more_than_once: 0, total_scans: 0 };
  for (const { labels } of list) {
    for (const key of Object.keys(total) as (keyof typeof total)[]) total[key] += labels[key];
  }
  return total;
}
