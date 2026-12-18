import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import clsx from "clsx";
import { AlertTriangle, ArrowLeft, Building2, Mail, Package, Phone, RefreshCw } from "lucide-react";
import { Button, Card, IconTile } from "../components/ui";
import {
  EmptyState,
  ErrorNotice,
  FilterSelect,
  LoadMore,
  SearchBox,
  SkeletonRows,
  SlowServerHint,
  StatusBadge,
  TableHead,
  When,
} from "../components/list";
import { LabelBreakdown } from "../components/LabelBreakdown";
import type { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { PRODUCT_STATUSES, copyRate, getCompany, listCompanyProducts, type Company, type ProductStatus } from "../lib/companies";
import { formatIso, formatNumber, formatRatio } from "../lib/format";
import { toApiError, useDebounced, usePagedList, useSlowHint } from "../lib/usePagedList";

const PAGE_SIZE = 20;
const PRODUCT_COLUMNS = ["Product", "Status", "Batches", "Labels issued", "Verified genuine", "Possible copies", "Copy rate", "Total scans", "Last scan"];

function Stat({ label, value, tone, hint }: { label: string; value: ReactNode; tone?: "danger"; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <p className="text-xs font-medium text-text-muted">{label}</p>
      <p className={clsx("mt-1 text-xl font-bold tabular-nums", tone === "danger" ? "text-danger" : "text-text")}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-text-muted">{hint}</p>}
    </div>
  );
}

function CompanyHeader({ company }: { company: Company }) {
  const l = company.labels;
  return (
    <>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <IconTile className="h-14 w-14">
            <Building2 className="h-7 w-7" strokeWidth={1.6} />
          </IconTile>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-text">{company.name}</h1>
              <StatusBadge status={company.status} />
            </div>
            <p className="mt-0.5 text-sm text-text-muted">
              Brand code <span className="font-semibold text-text">{company.brand_code}</span> · On FairScans since {formatIso(company.created_at)}
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-text">
              {company.support_email && (
                <a href={`mailto:${company.support_email}`} className="flex items-center gap-1.5 hover:text-brand-dark">
                  <Mail className="h-4 w-4 text-text-muted" /> {company.support_email}
                </a>
              )}
              {company.support_phone && (
                <span className="flex items-center gap-1.5">
                  <Phone className="h-4 w-4 text-text-muted" /> {company.support_phone}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <Package className="h-4 w-4 text-text-muted" /> {company.products.active} of {company.products.total} products active
              </span>
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <h2 className="text-base font-bold text-text">QR labels</h2>
          <p className="text-xs text-text-muted">Every label ever issued for this company</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Labels issued" value={formatNumber(l.issued)} hint={`Last: ${formatIso(l.last_issued_at)}`} />
            <Stat label="Labels scanned" value={formatNumber(l.scanned)} />
            <Stat label="Total scans" value={formatNumber(l.total_scans)} hint={`Last: ${formatIso(l.last_scanned_at)}`} />
            <Stat label="Verified genuine" value={formatNumber(l.verified)} />
            <Stat
              label="Possible copies"
              value={formatNumber(l.scanned_more_than_once)}
              tone={l.scanned_more_than_once > 0 ? "danger" : undefined}
              hint="Scanned again after the first scan"
            />
            <Stat label="Copy rate" value={formatRatio(copyRate(l))} hint="Possible copies / verified genuine" />
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-bold text-text">Label status</h2>
          <p className="text-xs text-text-muted">The four states always add up to the labels issued</p>
          <div className="mt-5">
            <LabelBreakdown labels={l} />
          </div>
        </Card>
      </div>
    </>
  );
}

function ProductsCard({ brandId }: { brandId: string }) {
  const { authFetch } = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ProductStatus | "">("");
  const q = useDebounced(search.trim());

  const fetchPage = useCallback(
    (cursor: string | null) => listCompanyProducts(authFetch, brandId, { q, status, limit: PAGE_SIZE, cursor }),
    [authFetch, brandId, q, status],
  );
  const { items, loading, loadingMore, error, hasMore, loadMore, reload } = usePagedList(fetchPage);
  const filtered = q !== "" || status !== "";

  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-text">Products</h2>
          <p className="text-xs text-text-muted">Batches and QR label numbers per product</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <SearchBox value={search} onChange={setSearch} placeholder="Search product name or SKU..." />
          <FilterSelect label="Status" value={status} options={PRODUCT_STATUSES} onChange={setStatus} />
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorNotice error={error} onRetry={reload} />
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left text-[13px]">
          <TableHead columns={PRODUCT_COLUMNS} />
          <tbody>
            {loading && <SkeletonRows rows={3} cols={PRODUCT_COLUMNS.length} />}
            {!loading &&
              items.map((p) => (
                <tr key={p.product_id} className="border-b border-border last:border-0">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      {p.image_url ? (
                        <img src={p.image_url} alt="" className="h-9 w-9 rounded-lg border border-border object-cover" loading="lazy" />
                      ) : (
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-muted text-text-soft" aria-hidden>
                          <Package className="h-4 w-4" />
                        </span>
                      )}
                      <div>
                        <p className="font-semibold text-text">{p.name}</p>
                        <p className="text-xs text-text-muted">
                          SKU {p.sku}
                          {p.category && ` · ${p.category}`}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-3 py-3 text-text">
                    <span className="tabular-nums">
                      {p.batches.active} <span className="text-text-muted">/ {p.batches.total} active</span>
                    </span>
                    {p.batches.recalled > 0 && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-md bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {p.batches.recalled} recalled
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-text">{formatNumber(p.labels.issued)}</td>
                  <td className="px-3 py-3 tabular-nums text-text">{formatNumber(p.labels.verified)}</td>
                  <td className="px-3 py-3 tabular-nums">
                    {p.labels.scanned_more_than_once > 0 ? (
                      <span className="rounded-md bg-danger-bg px-2 py-0.5 font-semibold text-danger">{formatNumber(p.labels.scanned_more_than_once)}</span>
                    ) : (
                      <span className="text-text-muted">0</span>
                    )}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-text">{formatRatio(copyRate(p.labels))}</td>
                  <td className="px-3 py-3 tabular-nums text-text">{formatNumber(p.labels.total_scans)}</td>
                  <td className="px-3 py-3 text-text">
                      <When iso={p.labels.last_scanned_at} />
                    </td>
                </tr>
              ))}
          </tbody>
        </table>
        {!loading && !error && items.length === 0 && (
          <EmptyState
            title={filtered ? "No products match these filters" : "This company has no products yet"}
            hint={filtered ? "Try another name, SKU or status." : undefined}
          />
        )}
      </div>

      <LoadMore show={hasMore && !loading} loading={loadingMore} onClick={loadMore} />
    </Card>
  );
}

export function CompanyDetailPage() {
  const { brandId = "" } = useParams();
  const { authFetch } = useAuth();
  const [company, setCompany] = useState<Company | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const slow = useSlowHint(loading);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    setCompany(null);
    getCompany(authFetch, brandId)
      .then((c) => current && setCompany(c))
      .catch((e) => current && setError(toApiError(e)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
  }, [authFetch, brandId, attempt]);

  const notFound = error?.code === "BRAND_NOT_FOUND" || (error?.status === 422 && error.code === "VALIDATION_ERROR");

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link to="/companies" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-dark hover:underline">
          <ArrowLeft className="h-4 w-4" /> All companies
        </Link>
        {company && (
          <Button variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        )}
      </div>

      {loading && (
        <div className="space-y-4">
          <SlowServerHint show={slow} />
          <Card className="h-[132px] animate-pulse bg-surface-muted/40" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="h-[220px] animate-pulse bg-surface-muted/40" />
            <Card className="h-[220px] animate-pulse bg-surface-muted/40" />
          </div>
        </div>
      )}

      {notFound && (
        <Card className="p-10 text-center">
          <p className="text-lg font-bold text-text">Company not found</p>
          <p className="mt-1 text-sm text-text-muted">This company does not exist or was removed.</p>
          <Link to="/companies" className="mt-4 inline-block text-sm font-semibold text-brand-dark hover:underline">
            Back to all companies
          </Link>
        </Card>
      )}
      {error && !notFound && <ErrorNotice error={error} onRetry={() => setAttempt((a) => a + 1)} />}

      {company && <CompanyHeader company={company} />}
      {/* Products load in parallel with the company; hidden if the company itself failed. */}
      {!error && <ProductsCard key={`${brandId}-${attempt}`} brandId={brandId} />}
    </>
  );
}
