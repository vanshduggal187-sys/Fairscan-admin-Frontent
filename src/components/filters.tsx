/** Filter controls shared by the list pages (Scan Activity, Audit Log). */
import { useCallback, useMemo, type ReactNode } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { listAllCompanies, listCompanyProducts } from "../lib/companies";
import { todayIst } from "../lib/format";
import { useResource } from "../lib/useResource";

export function SelectBox({
  label,
  value,
  options,
  onChange,
  loading = false,
  allLabel = "All",
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  loading?: boolean;
  allLabel?: string;
}) {
  const known = !value || options.some((o) => o.value === value);
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-text-muted">{label}</span>
      <select
        value={value}
        disabled={loading}
        onChange={(e) => onChange(e.target.value)}
        className="max-w-56 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:opacity-60"
      >
        <option value="">{loading ? "Loading..." : allLabel}</option>
        {!known && !loading && <option value={value}>Selected {label.toLowerCase()}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Every company, for a Company filter. Wrap it in an inline ErrorBoundary: a failed load throws. */
export function CompanyFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { authFetch } = useAuth();
  const load = useCallback(() => listAllCompanies(authFetch), [authFetch]);
  const companies = useResource(load);
  const options = useMemo(() => (companies ?? []).map((c) => ({ value: c.brand_id, label: c.name })), [companies]);
  return <SelectBox label="Company" value={value} options={options} onChange={onChange} loading={!companies} />;
}

/** One company's products. Wrap it in an inline ErrorBoundary: a failed load throws. */
export function ProductFilter({ brandId, value, onChange }: { brandId: string; value: string; onChange: (value: string) => void }) {
  const { authFetch } = useAuth();
  const load = useCallback(() => listCompanyProducts(authFetch, brandId, { limit: 100 }), [authFetch, brandId]);
  const page = useResource(load);
  const options = useMemo(() => (page?.items ?? []).map((p) => ({ value: p.product_id, label: `${p.name} (${p.sku})` })), [page]);
  return <SelectBox label="Product" value={value} options={options} onChange={onChange} loading={!page} />;
}

/** A day in India time (YYYY-MM-DD), no later than today. */
export function DateFilter({
  label,
  value,
  min,
  error,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  error?: string | null | false;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-col text-sm">
      <span className="flex items-center gap-2">
        <span className="text-text-muted">{label}</span>
        <input
          type="date"
          value={value}
          min={min || undefined}
          max={todayIst()}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)}
          className={clsx(
            "rounded-xl border bg-surface px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2",
            error ? "border-danger focus:ring-danger/20" : "border-border focus:border-brand focus:ring-brand/20",
          )}
        />
      </span>
      {error && <span className="mt-1 text-xs text-danger">{error}</span>}
    </label>
  );
}

/** A filter set by clicking in the table, with a button to remove it. */
export function FilterChip({ label, children, onRemove }: { label: string; children: ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
      <span className="min-w-0 truncate">
        {label}: {children}
      </span>
      <button type="button" aria-label={`Remove ${label} filter`} onClick={onRemove} className="rounded hover:bg-brand/15">
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}
