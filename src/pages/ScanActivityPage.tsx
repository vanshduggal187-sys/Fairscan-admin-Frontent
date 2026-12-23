import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import clsx from "clsx";
import { ExternalLink, MapPin, RefreshCw, Smartphone, X } from "lucide-react";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { EmptyState, FilterSelect, SearchBox, SkeletonRows, SlowServerHint, StatusBadge, TableHead, humanize } from "../components/list";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { Button, Card, Notice } from "../components/ui";
import { PageHeader } from "../layouts/AdminLayout";
import { ApiError, type FieldError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { listAllCompanies, listCompanyProducts } from "../lib/companies";
import { formatIst, todayIst } from "../lib/format";
import {
  FILTER_KEYS,
  RESULT_LABEL,
  RESULT_TONE,
  SCAN_CHANNELS,
  SCAN_RESULTS,
  canSeeScanDetail,
  getScan,
  listScans,
  parseScanId,
  type ScanDetail,
  type ScanFilters,
  type ScanItem,
} from "../lib/scans";
import { PAGE_SIZE, useDebounced, usePagedList, useSlowHint } from "../lib/usePagedList";
import { useResource } from "../lib/useResource";

const COLUMNS = ["Scanned (IST)", "Result", "Label", "Product · company · batch", "Channel / device", "Location", ""];
const FILTER_NAMES: Record<string, string> = {
  result: "Result",
  channel: "Channel",
  brand_id: "Company",
  product_id: "Product",
  batch_id: "Batch",
  code_serial: "Label serial",
  device_id: "Device",
  from_date: "From",
  to_date: "To",
  limit: "Page size",
  cursor: "Page link",
};

/** What a click in the table filters by, with a readable name for its chip. */
type Pick = { key: keyof ScanFilters; value: string; name?: string; also?: Partial<ScanFilters> };

export function ScanActivityPage() {
  const { admin } = useAuth();
  const [params, setParams] = useSearchParams();
  const [names, setNames] = useState<Record<string, string>>({});
  const [serverFields, setServerFields] = useState<FieldError[]>([]);
  const [reloads, setReloads] = useState(0);

  const paramText = params.toString();
  const filters = useMemo<ScanFilters>(() => {
    const read = new URLSearchParams(paramText);
    return Object.fromEntries(FILTER_KEYS.map((k) => [k, read.get(k)?.trim() ?? ""])) as unknown as ScanFilters;
  }, [paramText]);
  const scanParam = params.get("scan");

  const update = useCallback(
    (changes: Partial<ScanFilters> & { scan?: string }, push = false) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: !push },
      );
    },
    [setParams],
  );

  const pick = useCallback(
    ({ key, value, name, also }: Pick) => {
      if (name) setNames((n) => ({ ...n, [value]: name }));
      update({ ...also, [key]: value, scan: "" });
    },
    [update],
  );

  // The serial box: typed freely, sent once typing stops.
  const [serial, setSerial] = useState(filters.code_serial);
  const debouncedSerial = useDebounced(serial.trim());
  useEffect(() => setSerial(filters.code_serial), [filters.code_serial]);
  useEffect(() => {
    if (debouncedSerial !== filters.code_serial) update({ code_serial: debouncedSerial });
    // only when typing settles, not when the address changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSerial]);

  useEffect(() => setServerFields([]), [paramText]);

  const dateError = filters.from_date && filters.to_date && filters.to_date < filters.from_date ? "The end date can't be before the start date." : null;
  const fieldError = (key: string) => (key === "to_date" && dateError) || serverFields.find((f) => f.field === key)?.message;
  const otherFieldErrors = serverFields.filter((f) => !["result", "channel", "brand_id", "product_id", "code_serial", "from_date", "to_date"].includes(f.field));
  const anyFilter = FILTER_KEYS.some((k) => filters[k]);
  const chips = (["product_id", "batch_id", "device_id"] as const).filter((k) => filters[k] && !(k === "product_id" && filters.brand_id));

  return (
    <>
      <PageHeader
        eyebrow="Verification"
        title="Scan Activity"
        description="Every verification scan, newest first, with its label, product, batch and company."
        actions={
          <Button variant="outline" onClick={() => setReloads((n) => n + 1)}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        }
      />

      <Card className="p-5">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <SearchBox value={serial} onChange={setSerial} placeholder="Label serial, e.g. MRTEA-2612-0000000224" />
          <FilterSelect label="Result" value={filters.result} options={SCAN_RESULTS} onChange={(v) => update({ result: v })} />
          <FilterSelect label="Channel" value={filters.channel} options={SCAN_CHANNELS} onChange={(v) => update({ channel: v })} />
          <ErrorBoundary size="inline" what="the companies" resetKeys={[]}>
            <CompanyFilter value={filters.brand_id} onChange={(v) => update({ brand_id: v, product_id: "", batch_id: "" })} />
          </ErrorBoundary>
          {filters.brand_id && (
            <ErrorBoundary size="inline" what="the products" resetKeys={[filters.brand_id]}>
              <ProductFilter brandId={filters.brand_id} value={filters.product_id} onChange={(v) => update({ product_id: v, batch_id: "" })} />
            </ErrorBoundary>
          )}
          <DateFilter label="From" value={filters.from_date} error={fieldError("from_date")} onChange={(v) => update({ from_date: v })} />
          <DateFilter label="To" value={filters.to_date} min={filters.from_date} error={fieldError("to_date")} onChange={(v) => update({ to_date: v })} />
        </div>

        {(chips.length > 0 || anyFilter) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {chips.map((key) => (
              <span key={key} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
                {FILTER_NAMES[key]}: {names[filters[key]] ?? `${filters[key].slice(0, 8)}…`}
                <button type="button" aria-label={`Remove ${FILTER_NAMES[key]} filter`} onClick={() => update({ [key]: "" })} className="rounded hover:bg-brand/15">
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
            {anyFilter && (
              <button
                type="button"
                onClick={() => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])) as Partial<ScanFilters>)}
                className="text-xs font-semibold text-text-muted hover:text-text"
              >
                Clear all filters
              </button>
            )}
          </div>
        )}

        {["result", "channel", "brand_id", "product_id", "code_serial"].map((key) =>
          fieldError(key) ? (
            <p key={key} className="mt-2 text-xs text-danger">
              {FILTER_NAMES[key]}: {fieldError(key)}
            </p>
          ) : null,
        )}
        {otherFieldErrors.length > 0 && (
          <Notice tone="danger" className="mt-3">
            {otherFieldErrors.map((f) => (
              <p key={f.field}>
                {FILTER_NAMES[f.field] ?? f.field}: {f.message}
              </p>
            ))}
          </Notice>
        )}

        <ErrorBoundary resetKeys={[paramText, reloads]} what="the scan list">
          {dateError ? (
            <EmptyState title="Check the dates" hint="Pick an end date on or after the start date." />
          ) : (
            <ScanTable
              key={reloads}
              filters={filters}
              filtered={anyFilter}
              canOpen={canSeeScanDetail(admin)}
              onPick={pick}
              onOpen={(id) => update({ scan: String(id) }, true)}
              onFieldErrors={setServerFields}
            />
          )}
        </ErrorBoundary>
      </Card>

      {scanParam !== null && (
        <ScanDetailDialog
          scanParam={scanParam}
          onClose={() => update({ scan: "" })}
          onOpen={(id) => update({ scan: String(id) }, true)}
          onPick={pick}
        />
      )}
    </>
  );
}

/* ---------- Filters ---------- */

function SelectBox({
  label,
  value,
  options,
  onChange,
  loading,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  loading: boolean;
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
        <option value="">{loading ? "Loading..." : "All"}</option>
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

function CompanyFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { authFetch } = useAuth();
  const load = useCallback(() => listAllCompanies(authFetch), [authFetch]);
  const companies = useResource(load);
  const options = useMemo(() => (companies ?? []).map((c) => ({ value: c.brand_id, label: c.name })), [companies]);
  return <SelectBox label="Company" value={value} options={options} onChange={onChange} loading={!companies} />;
}

function ProductFilter({ brandId, value, onChange }: { brandId: string; value: string; onChange: (value: string) => void }) {
  const { authFetch } = useAuth();
  const load = useCallback(() => listCompanyProducts(authFetch, brandId, { limit: 100 }), [authFetch, brandId]);
  const page = useResource(load);
  const options = useMemo(() => (page?.items ?? []).map((p) => ({ value: p.product_id, label: `${p.name} (${p.sku})` })), [page]);
  return <SelectBox label="Product" value={value} options={options} onChange={onChange} loading={!page} />;
}

function DateFilter({ label, value, min, error, onChange }: { label: string; value: string; min?: string; error?: string | null | false; onChange: (v: string) => void }) {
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

/* ---------- The list ---------- */

function ScanTable({
  filters,
  filtered,
  canOpen,
  onPick,
  onOpen,
  onFieldErrors,
}: {
  filters: ScanFilters;
  filtered: boolean;
  canOpen: boolean;
  onPick: (pick: Pick) => void;
  onOpen: (scanId: number) => void;
  onFieldErrors: (fields: FieldError[]) => void;
}) {
  const { authFetch } = useAuth();
  const fetchPage = useCallback((cursor: string | null) => listScans(authFetch, filters, cursor, PAGE_SIZE), [authFetch, filters]);
  const { items, loading, error, page, hasPrev, hasNext, next, prev, retry } = usePagedList(fetchPage);
  const slow = useSlowHint(loading);

  const invalid = error?.status === 422 && error.code === "VALIDATION_ERROR";
  useEffect(() => {
    if (invalid) onFieldErrors(error.fields);
  }, [invalid, error, onFieldErrors]);

  // Page 1 failed: nothing to show but the error, so the ErrorBoundary around the list explains it and
  // offers Try again. A later page keeps Previous and retries in place.
  if (error && !invalid && page === 1) throw error;

  return (
    <>
      <div className="mt-4 space-y-3 empty:hidden">{loading && <SlowServerHint show={slow} />}</div>
      <div className="mt-4">
        <table className="table-cards-xl w-full text-left text-[13px]">
          <TableHead columns={COLUMNS} />
          <tbody>
            {loading && <SkeletonRows cols={COLUMNS.length} />}
            {!loading && items.map((scan) => <ScanRow key={scan.scan_id} scan={scan} canOpen={canOpen} onPick={onPick} onOpen={onOpen} />)}
          </tbody>
        </table>
        {!loading && !error && items.length === 0 && page === 1 && (
          <EmptyState
            title={filtered ? "No scans match these filters" : "No scans yet"}
            hint={filtered ? "Try a wider date range or remove a filter." : "Scans appear here as soon as a customer verifies a label."}
          />
        )}
        {invalid && <EmptyState title="Check the filters" hint="Fix the filter marked in red to see scans." />}
      </div>

      {error && !invalid && (
        <Notice tone="danger" className="mt-4 flex flex-wrap items-center gap-2">
          <span className="flex-1">Couldn't load page {page}. {error.message}</span>
          <Button size="sm" variant="outline" onClick={retry} disabled={loading}>
            Try again
          </Button>
        </Notice>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} count={items.length} hasPrev={hasPrev} hasNext={hasNext} loading={loading} onPrev={prev} onNext={next} noun="scans" />
    </>
  );
}

export function ResultBadge({ result }: { result: string }) {
  return (
    <span className={clsx("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold", RESULT_TONE[result] ?? "bg-surface-muted text-text")}>
      {RESULT_LABEL[result] ?? humanize(result)}
    </span>
  );
}

function LinkButton({ onClick, title, children, className }: { onClick: () => void; title: string; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={clsx("text-left hover:text-brand-dark hover:underline", className)}
    >
      {children}
    </button>
  );
}

function ScanNumber({ n }: { n: number | null }) {
  if (n === null) return null;
  return <span className={clsx("text-xs", n > 1 ? "font-semibold text-warning" : "text-text-muted")}>Scan #{n}</span>;
}

function ScanRow({ scan, canOpen, onPick, onOpen }: { scan: ScanItem; canOpen: boolean; onPick: (p: Pick) => void; onOpen: (id: number) => void }) {
  const place = [scan.city, scan.country_code].filter(Boolean).join(", ");
  const [day, time] = formatIst(scan.scanned_at).replace(" IST", "").split(", ");
  return (
    <tr
      onClick={canOpen ? () => onOpen(scan.scan_id) : undefined}
      className={clsx("border-b border-border align-top last:border-0", canOpen && "cursor-pointer transition-colors hover:bg-bg")}
    >
      <td data-label="Scanned (IST)" className="px-2.5 py-3 tabular-nums text-text">
        <span className="whitespace-nowrap">{day}</span>
        <span className="block whitespace-nowrap text-xs text-text-muted">{time}</span>
      </td>
      <td data-label="Result" className="px-2.5 py-3">
        <ResultBadge result={scan.result} />
        <div className="mt-1">
          <ScanNumber n={scan.scan_number} />
        </div>
      </td>
      <td data-label="Label" className="px-2.5 py-3">
        {scan.label ? (
          <LinkButton title="Show this label's full history" onClick={() => onPick({ key: "code_serial", value: scan.label!.code_serial })} className="break-all font-mono text-xs text-text">
            {scan.label.code_serial}
          </LinkButton>
        ) : (
          <span className="text-text-soft">Unknown code</span>
        )}
      </td>
      <td data-label="Product" className="px-2.5 py-3">
        {scan.product && scan.brand ? (
          <>
            <LinkButton
              title="Show this product's scans"
              onClick={() =>
                onPick({ key: "product_id", value: scan.product!.product_id, name: scan.product!.name, also: { brand_id: scan.brand!.brand_id, batch_id: "" } })
              }
              className="font-medium text-text"
            >
              {scan.product.name}
            </LinkButton>
            <div className="text-xs text-text-muted">
              <Link to={`/companies/${scan.brand.brand_id}`} onClick={(e) => e.stopPropagation()} className="hover:text-brand-dark hover:underline">
                {scan.brand.name}
              </Link>
              <span> · {scan.product.sku}</span>
            </div>
            {scan.batch && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                <span>Batch</span>
                <LinkButton title="Show this batch's scans" onClick={() => onPick({ key: "batch_id", value: scan.batch!.batch_id, name: scan.batch!.batch_number })} className="text-text">
                  {scan.batch.batch_number}
                </LinkButton>
                {scan.batch.status !== "ACTIVE" && <StatusBadge status={scan.batch.status} />}
              </div>
            )}
          </>
        ) : (
          <span className="text-text-soft">—</span>
        )}
      </td>
      <td data-label="Channel / device" className="px-2.5 py-3">
        <span className="text-text">{humanize(scan.channel)}</span>
        {scan.device ? (
          <LinkButton
            title="Show every scan from this device"
            onClick={() => onPick({ key: "device_id", value: scan.device!.device_id, name: `${humanize(scan.device!.platform)} ${scan.device!.device_id.slice(0, 8)}` })}
            className="flex items-center gap-1 text-xs text-text-muted"
          >
            <Smartphone className="h-3 w-3" /> {humanize(scan.device.platform)}
          </LinkButton>
        ) : (
          <span className="block text-xs text-text-soft">No device</span>
        )}
      </td>
      <td data-label="Location" className="px-2.5 py-3 text-text">
        {place || <span className="text-text-soft">—</span>}
      </td>
      <td data-label="" className="px-2.5 py-3 text-right">
        {canOpen && (
          <Button
            size="sm"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(scan.scan_id);
            }}
          >
            Details
          </Button>
        )}
      </td>
    </tr>
  );
}

/* ---------- One scan ---------- */

function ScanDetailDialog({
  scanParam,
  onClose,
  onOpen,
  onPick,
}: {
  scanParam: string;
  onClose: () => void;
  onOpen: (id: number) => void;
  onPick: (p: Pick) => void;
}) {
  const scanId = parseScanId(scanParam);
  return (
    <Modal title={scanId ? `Scan #${scanId}` : "Scan"} subtitle="IP address, device and location are personal data: don't share them." onClose={onClose} width="max-w-3xl">
      <ErrorBoundary resetKeys={[scanParam]} what="this scan">
        <ScanDetailBody key={scanParam} scanId={scanId} onOpen={onOpen} onPick={onPick} />
      </ErrorBoundary>
    </Modal>
  );
}

function ScanDetailBody({ scanId, onOpen, onPick }: { scanId: number | null; onOpen: (id: number) => void; onPick: (p: Pick) => void }) {
  const { authFetch } = useAuth();
  const load = useCallback(() => {
    if (scanId === null) return Promise.reject(new ApiError(404, "SCAN_NOT_FOUND", "There is no scan with this number."));
    return getScan(authFetch, scanId);
  }, [authFetch, scanId]);
  const scan = useResource(load);
  const slow = useSlowHint(!scan);

  if (!scan) {
    return (
      <div className="space-y-3">
        <SlowServerHint show={slow} />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-4 animate-pulse rounded bg-surface-muted" style={{ width: `${90 - i * 8}%` }} />
        ))}
      </div>
    );
  }
  return <ScanDetailView scan={scan} onOpen={onOpen} onPick={onPick} />;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border p-4">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-text-muted">{label}</dt>
          <dd className="min-w-0 break-words text-text">{value ?? <span className="text-text-soft">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

const SEVERITY_TONE: Record<string, string> = {
  CRITICAL: "bg-danger-bg text-danger",
  HIGH: "bg-danger-bg text-danger",
  MEDIUM: "bg-warning-bg text-warning",
  LOW: "bg-info-bg text-info",
};

function ScanDetailView({ scan, onOpen, onPick }: { scan: ScanDetail; onOpen: (id: number) => void; onPick: (p: Pick) => void }) {
  const { label, device, gps } = scan;
  const place = [scan.city, scan.country_code].filter(Boolean).join(", ");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <ResultBadge result={scan.result} />
        <span className="text-sm text-text">{formatIst(scan.scanned_at)}</span>
        <ScanNumber n={scan.scan_number} />
        <span className="ml-auto font-mono text-xs text-text-muted" title="Scan reference shown to the customer">
          {scan.scan_ref}
        </span>
      </div>

      {!label && <Notice tone="danger">This code matches no FairScan label: it was made up or copied wrongly. The product may be a fake.</Notice>}

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Label">
          {label ? (
            <>
              <Rows
                rows={[
                  ["Serial", <span className="font-mono text-xs">{label.code_serial}</span>],
                  ["Status now", <StatusBadge status={label.status} />],
                  ["Total scans", label.total_scans],
                  ["First verified", label.first_verified_at ? formatIst(label.first_verified_at) : null],
                ]}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => onPick({ key: "code_serial", value: label.code_serial })}>
                  Label history
                </Button>
                {label.first_verified_scan_id !== null && label.first_verified_scan_id !== scan.scan_id && (
                  <Button size="sm" variant="outline" onClick={() => onOpen(label.first_verified_scan_id!)}>
                    Open first genuine scan
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-text-muted">No label.</p>
          )}
        </Section>

        <Section title="Product">
          {scan.product && scan.brand ? (
            <Rows
              rows={[
                ["Product", `${scan.product.name} (${scan.product.sku})`],
                [
                  "Company",
                  <Link to={`/companies/${scan.brand.brand_id}`} className="font-medium hover:text-brand-dark hover:underline">
                    {scan.brand.name}
                  </Link>,
                ],
                ["Batch", scan.batch?.batch_number],
                ["Batch status", scan.batch ? <StatusBadge status={scan.batch.status} /> : null],
                ["Expires", scan.batch?.expiry_date],
              ]}
            />
          ) : (
            <p className="text-sm text-text-muted">Unknown: the code matched no label.</p>
          )}
        </Section>

        <Section title="Device">
          {device ? (
            <>
              <Rows
                rows={[
                  ["Platform", humanize(device.platform)],
                  ["Model", device.model],
                  ["App version", device.app_version],
                  [
                    "Blocked",
                    device.is_blocked ? <span className="rounded-md bg-danger-bg px-2 py-0.5 text-xs font-semibold text-danger">Blocked</span> : "No",
                  ],
                  ["First seen", formatIst(device.first_seen_at)],
                  ["Last seen", device.last_seen_at ? formatIst(device.last_seen_at) : null],
                ]}
              />
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => onPick({ key: "device_id", value: device.device_id, name: `${humanize(device.platform)} ${device.device_id.slice(0, 8)}` })}
              >
                Every scan from this device
              </Button>
            </>
          ) : (
            <p className="text-sm text-text-muted">The scan came without a registered device.</p>
          )}
        </Section>

        <Section title="Where and how">
          <Rows
            rows={[
              ["Channel", humanize(scan.channel)],
              ["Place", place || null],
              [
                "GPS",
                gps ? (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${gps.latitude}&mlon=${gps.longitude}#map=16/${gps.latitude}/${gps.longitude}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 font-medium text-brand-dark hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {gps.latitude.toFixed(5)}, {gps.longitude.toFixed(5)}
                    {gps.accuracy_m !== null && <span className="font-normal text-text-muted"> (±{Math.round(gps.accuracy_m)} m)</span>}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  "Not shared"
                ),
              ],
              ["IP address", scan.network.ip_address && <span className="font-mono text-xs">{scan.network.ip_address}</span>],
              ["Browser", scan.network.user_agent && <span className="text-xs">{scan.network.user_agent}</span>],
            ]}
          />
        </Section>
      </div>

      <Section title={`Alerts on this label (${scan.label_alerts.length})`}>
        {scan.label_alerts.length === 0 ? (
          <p className="text-sm text-text-muted">{label ? "No alerts on this label." : "A made-up code has no label alerts."}</p>
        ) : (
          <ul className="divide-y divide-border">
            {scan.label_alerts.map((a) => (
              <li key={a.alert_id} className="flex flex-wrap items-center gap-2 py-2 text-sm first:pt-0 last:pb-0">
                <span className={clsx("rounded-md px-2 py-0.5 text-xs font-semibold", SEVERITY_TONE[a.severity] ?? "bg-surface-muted text-text")}>{humanize(a.severity)}</span>
                <span className="flex-1 text-text">{a.title}</span>
                <StatusBadge status={a.status} />
                <span className="text-xs text-text-muted">{formatIst(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
