import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { Plus, RefreshCw } from "lucide-react";
import { Button, Card } from "../components/ui";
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
import { AddBrandModal } from "../components/onboarding/AddBrandModal";
import { PageHeader } from "../layouts/AdminLayout";
import { canManage, useAuth } from "../lib/auth";
import { COMPANY_STATUSES, copyRate, listCompanies, type CompanyStatus } from "../lib/companies";
import { formatNumber, formatRatio } from "../lib/format";
import { useDebounced, usePagedList, useSlowHint } from "../lib/usePagedList";

const PAGE_SIZE = 20;
const COLUMNS = ["Company", "Status", "Products", "Labels issued", "Verified genuine", "Not yet verified", "Possible copies", "Copy rate", "Total scans", "Last scan"];

export function CompaniesPage() {
  const { admin, authFetch } = useAuth();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CompanyStatus | "">("");
  const q = useDebounced(search.trim());

  const fetchPage = useCallback(
    (cursor: string | null) => listCompanies(authFetch, { q, status, limit: PAGE_SIZE, cursor }),
    [authFetch, q, status],
  );
  const { items, loading, loadingMore, error, hasMore, loadMore, reload } = usePagedList(fetchPage);
  const slow = useSlowHint(loading);
  const filtered = q !== "" || status !== "";

  return (
    <>
      <PageHeader
        eyebrow="Brands"
        title="Companies"
        description="Brands on FairScans with their products and QR label numbers."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={reload} disabled={loading}>
              <RefreshCw className={clsx("h-4 w-4", loading && "animate-spin")} />
              Refresh
            </Button>
            {canManage(admin) && (
              <Button variant="brand" onClick={() => setAdding(true)}>
                <Plus className="h-4 w-4" /> Add brand
              </Button>
            )}
          </div>
        }
      />
      {adding && (
        <AddBrandModal
          onClose={() => setAdding(false)}
          onCreated={(company) => {
            setAdding(false);
            navigate(`/companies/${company.brand_id}`);
          }}
        />
      )}

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <SearchBox value={search} onChange={setSearch} placeholder="Search name or brand code..." />
          <FilterSelect label="Status" value={status} options={COMPANY_STATUSES} onChange={setStatus} />
        </div>

        <div className="mt-4 space-y-3 empty:hidden">
          {loading && <SlowServerHint show={slow} />}
          {error && <ErrorNotice error={error} onRetry={reload} />}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-[13px]">
            <TableHead columns={COLUMNS} />
            <tbody>
              {loading && <SkeletonRows cols={COLUMNS.length} />}
              {!loading &&
                items.map((c) => {
                  const copies = c.labels.scanned_more_than_once;
                  return (
                    <tr
                      key={c.brand_id}
                      onClick={() => navigate(`/companies/${c.brand_id}`)}
                      className="cursor-pointer border-b border-border transition-colors last:border-0 hover:bg-bg"
                    >
                      <td className="px-3 py-3">
                        <Link to={`/companies/${c.brand_id}`} className="font-semibold text-text hover:text-brand-dark" onClick={(e) => e.stopPropagation()}>
                          {c.name}
                        </Link>
                        <p className="text-xs text-text-muted">{c.brand_code}</p>
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={c.status} />
                      </td>
                      <td className="px-3 py-3 tabular-nums text-text">
                        {c.products.active} <span className="text-text-muted">/ {c.products.total} active</span>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-text">{formatNumber(c.labels.issued)}</td>
                      <td className="px-3 py-3 tabular-nums text-text">{formatNumber(c.labels.verified)}</td>
                      <td className="px-3 py-3 tabular-nums text-text">{formatNumber(c.labels.unused)}</td>
                      <td className="px-3 py-3 tabular-nums">
                        {copies > 0 ? (
                          <span className="rounded-md bg-danger-bg px-2 py-0.5 font-semibold text-danger">{formatNumber(copies)}</span>
                        ) : (
                          <span className="text-text-muted">0</span>
                        )}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-text">{formatRatio(copyRate(c.labels))}</td>
                      <td className="px-3 py-3 tabular-nums text-text">{formatNumber(c.labels.total_scans)}</td>
                      <td className="px-3 py-3 text-text">
                      <When iso={c.labels.last_scanned_at} />
                    </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {!loading && !error && items.length === 0 && (
            <EmptyState
              title={filtered ? "No companies match these filters" : "No companies yet"}
              hint={filtered ? "Try another name, brand code or status." : undefined}
            />
          )}
        </div>

        <LoadMore show={hasMore && !loading} loading={loadingMore} onClick={loadMore} />
      </Card>
    </>
  );
}
