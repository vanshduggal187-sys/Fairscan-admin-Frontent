import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import clsx from "clsx";
import { AlertTriangle, ArrowLeft, Boxes, Building2, Mail, Package, Phone, Plus, QrCode, RefreshCw, UserPlus, Users } from "lucide-react";
import { Button, Card, IconTile } from "../components/ui";
import {
  EmptyState,
  ErrorNotice,
  FilterSelect,
  SearchBox,
  SkeletonRows,
  SlowServerHint,
  StatusBadge,
  TableHead,
  When,
} from "../components/list";
import { LabelBreakdown } from "../components/LabelBreakdown";
import { MissingEndpointNotice } from "../components/MissingEndpoint";
import { AddBatchModal } from "../components/onboarding/AddBatchModal";
import { AddCustomerUserModal } from "../components/onboarding/AddCustomerUserModal";
import { AddProductModal } from "../components/onboarding/AddProductModal";
import { isMissingEndpoint, type ApiError } from "../lib/api";
import { canManage, useAuth } from "../lib/auth";
import { CUSTOMER_ROLES, listCustomerUsers, type CustomerUser } from "../lib/catalog";
import { PRODUCT_STATUSES, copyRate, getCompany, listCompanyProducts, type Company, type CompanyProduct, type ProductStatus } from "../lib/companies";
import { formatIso, formatNumber, formatRatio } from "../lib/format";
import { PAGE_SIZE, toApiError, useDebounced, usePagedList, useSlowHint } from "../lib/usePagedList";
import { Pagination } from "../components/Pagination";

const PRODUCT_COLUMNS = ["Product", "Batches", "Labels issued", "Verified genuine", "Possible copies (copy rate)", "Scans (last scan)"];
const ACTION_COLUMN = "Actions";

function Stat({ label, value, tone, hint }: { label: string; value: ReactNode; tone?: "danger"; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <p className="text-xs font-medium text-text-muted">{label}</p>
      <p className={clsx("mt-1 text-xl font-bold tabular-nums", tone === "danger" ? "text-danger" : "text-text")}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-text-muted">{hint}</p>}
    </div>
  );
}

function CompanyHeader({ company, manage, onInvite }: { company: Company; manage: boolean; onInvite: () => void }) {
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
          {manage && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={onInvite}>
                <UserPlus className="h-3.5 w-3.5" /> Invite user
              </Button>
              {company.status === "ACTIVE" && (
                <Link
                  to={`/qr-codes?brand=${encodeURIComponent(company.brand_id)}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark"
                >
                  <QrCode className="h-3.5 w-3.5" /> Generate QR codes
                </Link>
              )}
            </div>
          )}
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

function ProductsCard({ brandId, company, manage }: { brandId: string; company: Company | null; manage: boolean }) {
  const { authFetch } = useAuth();
  const [adding, setAdding] = useState(false);
  const [batchFor, setBatchFor] = useState<CompanyProduct | null>(null);
  const columns = manage ? [...PRODUCT_COLUMNS, ACTION_COLUMN] : PRODUCT_COLUMNS;
  const canGenerate = company?.status === "ACTIVE";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ProductStatus | "">("");
  const q = useDebounced(search.trim());

  const fetchPage = useCallback(
    (cursor: string | null) => listCompanyProducts(authFetch, brandId, { q, status, limit: PAGE_SIZE, cursor }),
    [authFetch, brandId, q, status],
  );
  const { items, loading, error, page, hasPrev, hasNext, next, prev, reload, retry } = usePagedList(fetchPage);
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
          {manage && (
            <Button variant="brand" size="sm" disabled={!company} onClick={() => setAdding(true)}>
              <Plus className="h-3.5 w-3.5" /> Add product
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorNotice error={error} onRetry={retry} />
        </div>
      )}

      <div className="mt-4">
        <table className="table-cards-xl w-full text-left text-[13px]">
          <TableHead columns={columns} />
          <tbody>
            {loading && <SkeletonRows rows={3} cols={columns.length} />}
            {!loading &&
              items.map((p) => (
                <tr key={p.product_id} className="border-b border-border last:border-0">
                  <td data-label="Product" className="px-2.5 py-3">
                    <div className="flex items-start gap-3">
                      {p.image_url ? (
                        <img src={p.image_url} alt="" className="h-9 w-9 shrink-0 rounded-lg border border-border object-cover" loading="lazy" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-text-soft" aria-hidden>
                          <Package className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-text">{p.name}</p>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
                          <span>
                            SKU {p.sku}
                            {p.category && ` · ${p.category}`}
                          </span>
                          <StatusBadge status={p.status} />
                        </p>
                      </div>
                    </div>
                  </td>
                  <td data-label="Batches" className="px-2.5 py-3 text-text">
                    <span className="tabular-nums">
                      {p.batches.active} <span className="text-text-muted">/ {p.batches.total} active</span>
                    </span>
                    {p.batches.recalled > 0 && (
                      <span className="mt-1 flex w-fit items-center gap-1 rounded-md bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {p.batches.recalled} recalled
                      </span>
                    )}
                  </td>
                  <td data-label="Labels issued" className="px-2.5 py-3 tabular-nums text-text">{formatNumber(p.labels.issued)}</td>
                  <td data-label="Verified genuine" className="px-2.5 py-3 tabular-nums text-text">{formatNumber(p.labels.verified)}</td>
                  <td data-label="Possible copies" className="px-2.5 py-3 tabular-nums">
                    {p.labels.scanned_more_than_once > 0 ? (
                      <span className="rounded-md bg-danger-bg px-2 py-0.5 font-semibold text-danger">{formatNumber(p.labels.scanned_more_than_once)}</span>
                    ) : (
                      <span className="text-text-muted">0</span>
                    )}
                    <span className="ml-1.5 text-xs text-text-muted">({formatRatio(copyRate(p.labels))})</span>
                  </td>
                  <td data-label="Scans" className="px-2.5 py-3 tabular-nums text-text">
                    {formatNumber(p.labels.total_scans)}
                    <span className="block text-xs text-text-muted">
                      <When iso={p.labels.last_scanned_at} />
                    </span>
                  </td>
                  {manage && (
                    <td data-label="" className="px-2.5 py-3">
                      <div className="flex w-[124px] flex-col gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => setBatchFor(p)} title="Add a manufacturing batch of this product">
                          <Boxes className="h-3.5 w-3.5" /> Add batch
                        </Button>
                        {canGenerate && p.status === "ACTIVE" && (
                          <Link
                            to={`/qr-codes?brand=${encodeURIComponent(brandId)}&product=${encodeURIComponent(p.product_id)}`}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-brand/30 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-dark hover:border-brand"
                          >
                            <QrCode className="h-3.5 w-3.5" /> Generate QR
                          </Link>
                        )}
                      </div>
                    </td>
                  )}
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

      <Pagination page={page} pageSize={PAGE_SIZE} count={items.length} hasPrev={hasPrev} hasNext={hasNext} loading={loading} onPrev={prev} onNext={next} noun="products" />

      {adding && company && (
        <AddProductModal
          brand={company}
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
      {batchFor && (
        <AddBatchModal
          brandId={brandId}
          product={batchFor}
          onClose={() => setBatchFor(null)}
          onCreated={() => {
            setBatchFor(null);
            reload();
          }}
        />
      )}
    </Card>
  );
}

const roleName = (role: string) => CUSTOMER_ROLES.find((r) => r.value === role)?.label ?? role;

/** The brand's customer portal users (customer_users). */
function CustomerUsersCard({ brandId, refreshKey }: { brandId: string; refreshKey: number }) {
  const { authFetch } = useAuth();
  const fetchPage = useCallback(
    (cursor: string | null) => listCustomerUsers(authFetch, brandId, cursor, PAGE_SIZE),
    // refreshKey: a new invite reloads page 1
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [authFetch, brandId, refreshKey],
  );
  const { items: users, loading, error, page, hasPrev, hasNext, next, prev, retry } = usePagedList<CustomerUser>(fetchPage);
  const missing = isMissingEndpoint(error);

  return (
    <Card className="mt-4 p-5">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-text-muted" />
        <h2 className="text-base font-bold text-text">Customer users</h2>
      </div>
      <p className="text-xs text-text-muted">People at this brand who can sign in to the FairScans customer portal</p>
      <div className="mt-4">
        {missing ? (
          <MissingEndpointNotice endpoint="GET /admin/companies/{brand_id}/users" what="list a brand's customer users" />
        ) : error ? (
          <ErrorNotice error={error} onRetry={retry} />
        ) : loading ? (
          <div className="h-16 animate-pulse rounded-xl bg-surface-muted/40" />
        ) : users.length === 0 ? (
          <EmptyState title="No customer users yet" hint="Invite someone from the brand so they can track their labels." />
        ) : (
          <div>
            <table className="table-cards w-full text-left text-[13px]">
              <TableHead columns={["Name", "Email", "Role", "Status", "Last sign-in"]} />
              <tbody>
                {users.map((u) => (
                  <tr key={u.customer_user_id} className="border-b border-border last:border-0">
                    <td data-label="Name" className="px-2.5 py-3">
                      <p className="font-semibold text-text">{u.full_name}</p>
                      {u.designation && <p className="text-xs text-text-muted">{u.designation}</p>}
                    </td>
                    <td data-label="Email" className="break-all px-2.5 py-3 text-text">{u.email}</td>
                    <td data-label="Role" className="px-2.5 py-3 text-text">{roleName(u.role)}</td>
                    <td data-label="Status" className="px-2.5 py-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td data-label="Last sign-in" className="px-2.5 py-3 text-text">
                      <When iso={u.last_login_at} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!missing && !error && (
          <Pagination page={page} pageSize={PAGE_SIZE} count={users.length} hasPrev={hasPrev} hasNext={hasNext} loading={loading} onPrev={prev} onNext={next} noun="users" />
        )}
      </div>
    </Card>
  );
}

export function CompanyDetailPage() {
  const { brandId = "" } = useParams();
  const { admin, authFetch } = useAuth();
  const [company, setCompany] = useState<Company | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [inviting, setInviting] = useState(false);
  const [usersKey, setUsersKey] = useState(0);
  const manage = canManage(admin);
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

      {company && <CompanyHeader company={company} manage={manage} onInvite={() => setInviting(true)} />}
      {/* Products load in parallel with the company; hidden if the company itself failed. */}
      {!error && <ProductsCard key={`${brandId}-${attempt}`} brandId={brandId} company={company} manage={manage} />}
      {company && <CustomerUsersCard brandId={brandId} refreshKey={usersKey + attempt} />}

      {inviting && company && (
        <AddCustomerUserModal
          brand={company}
          onClose={() => setInviting(false)}
          onCreated={() => {
            setInviting(false);
            setUsersKey((k) => k + 1);
          }}
        />
      )}
    </>
  );
}
