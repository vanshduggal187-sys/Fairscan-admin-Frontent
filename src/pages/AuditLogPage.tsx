import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import clsx from "clsx";
import {
  Ban,
  BellRing,
  FileText,
  History,
  Lock,
  LogIn,
  LogOut,
  Package,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldX,
  UserCog,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { CompanyFilter, DateFilter, FilterChip, SelectBox } from "../components/filters";
import { EmptyState, SkeletonRows, SlowServerHint, TableHead, humanize } from "../components/list";
import { Pagination } from "../components/Pagination";
import { Button, Card, Notice } from "../components/ui";
import { PageHeader } from "../layouts/AdminLayout";
import type { FieldError } from "../lib/api";
import { roleLabel, useAuth } from "../lib/auth";
import {
  ACTION_LABEL,
  ACTOR_TYPE_LABEL,
  ACTOR_TYPES,
  AUDIT_FILTER_KEYS,
  ENTITY_LABEL,
  FIELD_LABEL,
  WARNING_ACTIONS,
  actionLabel,
  canReadAuditLog,
  listAuditLogs,
  type AuditFilters,
  type AuditLogItem,
} from "../lib/auditLogs";
import { formatIst } from "../lib/format";
import { PAGE_SIZE, usePagedList, useSlowHint } from "../lib/usePagedList";

const COLUMNS = ["When (IST)", "Action", "Done by", "Company", "Record", "Details"];
const FILTER_NAMES: Record<string, string> = {
  action: "Action",
  actor_type: "Done by",
  actor_id: "Person",
  brand_id: "Company",
  entity_type: "Record type",
  entity_id: "Record",
  from_date: "From",
  to_date: "To",
  limit: "Page size",
  cursor: "Page link",
};
/** Filters with their own control: a 422 for them shows under that control, the rest in one notice. */
const INLINE_FIELDS = ["action", "actor_type", "brand_id", "from_date", "to_date"];

const ACTION_ICON: Record<string, LucideIcon> = {
  "code_job.create": QrCode,
  "code_job.revoke": Ban,
  "batch.create": Package,
  "alert.status_change": BellRing,
  "admin.signup": UserPlus,
  "admin.login": LogIn,
  "admin.logout": LogOut,
  "admin.login_failed": ShieldX,
  "admin.locked": Lock,
  "admin.refresh_token_reused": ShieldAlert,
  "admin.role_change": UserCog,
};

const ACTION_OPTIONS = Object.entries(ACTION_LABEL).map(([value, label]) => ({ value, label }));
const ACTOR_OPTIONS = ACTOR_TYPES.map((value) => ({ value, label: ACTOR_TYPE_LABEL[value] }));

/** What a click in the table filters by, with a readable name for its chip. */
type Pick = { changes: Partial<AuditFilters>; name?: string };

export function AuditLogPage() {
  const { admin } = useAuth();
  if (!canReadAuditLog(admin)) {
    return (
      <>
        <PageHeader eyebrow="Compliance" title="Audit Log" description="Who did what, and when, across the admin panel." />
        <Card className="p-5">
          <EmptyState title="Only super admins may read the audit log." hint="It holds other admins' emails, IP addresses and failed sign-ins." />
        </Card>
      </>
    );
  }
  return <AuditLog />;
}

function AuditLog() {
  const [params, setParams] = useSearchParams();
  const [names, setNames] = useState<Record<string, string>>({});
  const [serverFields, setServerFields] = useState<FieldError[]>([]);
  const [reloads, setReloads] = useState(0);

  const paramText = params.toString();
  const filters = useMemo<AuditFilters>(() => {
    const read = new URLSearchParams(paramText);
    return Object.fromEntries(AUDIT_FILTER_KEYS.map((k) => [k, read.get(k)?.trim() ?? ""])) as unknown as AuditFilters;
  }, [paramText]);

  const update = useCallback(
    (changes: Partial<AuditFilters>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const pick = useCallback(
    ({ changes, name }: Pick) => {
      const id = changes.actor_id || changes.entity_id;
      if (name && id) setNames((n) => ({ ...n, [id]: name }));
      update(changes);
    },
    [update],
  );

  useEffect(() => setServerFields([]), [paramText]);

  const dateError = filters.from_date && filters.to_date && filters.to_date < filters.from_date ? "The end date can't be before the start date." : null;
  const fieldError = (key: string) => (key === "to_date" && dateError) || serverFields.find((f) => f.field === key)?.message;
  const otherFieldErrors = serverFields.filter((f) => !INLINE_FIELDS.includes(f.field));
  const anyFilter = AUDIT_FILTER_KEYS.some((k) => filters[k]);
  const short = (id: string) => names[id] ?? `${id.slice(0, 8)}…`;

  return (
    <>
      <PageHeader
        eyebrow="Compliance"
        title="Audit Log"
        description="Who did what, and when, across the admin panel. Newest first."
        actions={
          <Button variant="outline" onClick={() => setReloads((n) => n + 1)}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        }
      />

      <Card className="p-5">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <SelectBox label="Action" value={filters.action} options={ACTION_OPTIONS} allLabel="All actions" onChange={(v) => update({ action: v })} />
          <SelectBox label="Done by" value={filters.actor_type} options={ACTOR_OPTIONS} allLabel="Anyone" onChange={(v) => update({ actor_type: v, actor_id: "" })} />
          <ErrorBoundary size="inline" what="the companies" resetKeys={[]}>
            <CompanyFilter value={filters.brand_id} onChange={(v) => update({ brand_id: v })} />
          </ErrorBoundary>
          <DateFilter label="From" value={filters.from_date} error={fieldError("from_date")} onChange={(v) => update({ from_date: v })} />
          <DateFilter label="To" value={filters.to_date} min={filters.from_date} error={fieldError("to_date")} onChange={(v) => update({ to_date: v })} />
        </div>

        {anyFilter && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {filters.actor_id && (
              <FilterChip label="Person" onRemove={() => update({ actor_id: "" })}>
                {short(filters.actor_id)}
              </FilterChip>
            )}
            {(filters.entity_type || filters.entity_id) && (
              <FilterChip label="Record" onRemove={() => update({ entity_type: "", entity_id: "" })}>
                {entityName(filters.entity_type)} {filters.entity_id && short(filters.entity_id)}
              </FilterChip>
            )}
            <button
              type="button"
              onClick={() => update(Object.fromEntries(AUDIT_FILTER_KEYS.map((k) => [k, ""])) as Partial<AuditFilters>)}
              className="text-xs font-semibold text-text-muted hover:text-text"
            >
              Clear all filters
            </button>
          </div>
        )}

        {["action", "actor_type", "brand_id"].map((key) =>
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

        <ErrorBoundary resetKeys={[paramText, reloads]} what="the audit log">
          {dateError ? (
            <EmptyState title="Check the dates" hint="Pick an end date on or after the start date." />
          ) : (
            <AuditTable key={reloads} filters={filters} filtered={anyFilter} onPick={pick} onFieldErrors={setServerFields} />
          )}
        </ErrorBoundary>
      </Card>
    </>
  );
}

function entityName(type: string) {
  return ENTITY_LABEL[type] ?? humanize(type);
}

/* ---------- The list ---------- */

function AuditTable({
  filters,
  filtered,
  onPick,
  onFieldErrors,
}: {
  filters: AuditFilters;
  filtered: boolean;
  onPick: (pick: Pick) => void;
  onFieldErrors: (fields: FieldError[]) => void;
}) {
  const { authFetch } = useAuth();
  const fetchPage = useCallback((cursor: string | null) => listAuditLogs(authFetch, filters, cursor, PAGE_SIZE), [authFetch, filters]);
  const { items, loading, error, page, hasPrev, hasNext, next, prev, retry } = usePagedList(fetchPage);
  const slow = useSlowHint(loading);

  const invalid = error?.status === 422 && error.code === "VALIDATION_ERROR";
  useEffect(() => {
    if (invalid) onFieldErrors(error.fields);
  }, [invalid, error, onFieldErrors]);

  // Page 1 failed: nothing to show but the error, so the ErrorBoundary around the list explains it (403 says
  // only super admins may read it, 503 counts down Retry-After). A later page keeps Previous and retries in place.
  // INVALID_CURSOR never gets here: usePagedList reloads from page 1.
  if (error && !invalid && page === 1) throw error;

  return (
    <>
      <div className="mt-4 space-y-3 empty:hidden">{loading && <SlowServerHint show={slow} />}</div>
      <div className="mt-4">
        <table className="table-cards-xl w-full text-left text-[13px]">
          <TableHead columns={COLUMNS} />
          <tbody>
            {loading && <SkeletonRows cols={COLUMNS.length} />}
            {!loading && items.map((entry) => <AuditRow key={entry.audit_id} entry={entry} onPick={onPick} />)}
          </tbody>
        </table>
        {!loading && !error && items.length === 0 && page === 1 && (
          <EmptyState
            title={filtered ? "No entries match these filters" : "Nothing in the audit log yet"}
            hint={filtered ? "Try a wider date range or remove a filter." : "Admin actions appear here as they happen."}
          />
        )}
        {invalid && <EmptyState title="Check the filters" hint="Fix the filter marked in red to see the log." />}
      </div>

      {error && !invalid && (
        <Notice tone="danger" className="mt-4 flex flex-wrap items-center gap-2">
          <span className="flex-1">Couldn't load page {page}. {error.message}</span>
          <Button size="sm" variant="outline" onClick={retry} disabled={loading}>
            Try again
          </Button>
        </Notice>
      )}
      <Pagination page={page} pageSize={PAGE_SIZE} count={items.length} hasPrev={hasPrev} hasNext={hasNext} loading={loading} onPrev={prev} onNext={next} noun="entries" />
    </>
  );
}

function LinkButton({ onClick, title, children, className }: { onClick: () => void; title: string; children: ReactNode; className?: string }) {
  return (
    <button type="button" title={title} onClick={onClick} className={clsx("text-left hover:text-brand-dark hover:underline", className)}>
      {children}
    </button>
  );
}

function AuditRow({ entry, onPick }: { entry: AuditLogItem; onPick: (p: Pick) => void }) {
  const [day, time] = formatIst(entry.created_at).replace(" IST", "").split(", ");
  const Icon = ACTION_ICON[entry.action] ?? FileText;
  const warning = WARNING_ACTIONS.has(entry.action);
  const { actor, brand, entity } = entry;
  const typeLabel = ACTOR_TYPE_LABEL[actor.type] ?? humanize(actor.type);
  const actorName = actor.name ?? actor.email ?? typeLabel;
  // "Customer user" / "Consumer" under the name; not for admins (the usual case) or when the name is the type.
  const showType = actor.type !== "PLATFORM_ADMIN" && actorName !== typeLabel;

  return (
    <tr className="border-b border-border align-top last:border-0">
      <td data-label="When (IST)" className="px-2.5 py-3 tabular-nums text-text">
        <span className="whitespace-nowrap">{day}</span>
        <span className="block whitespace-nowrap text-xs text-text-muted">{time}</span>
      </td>

      <td data-label="Action" className="px-2.5 py-3">
        <LinkButton title="Show only this action" onClick={() => onPick({ changes: { action: entry.action } })} className={clsx("flex items-start gap-2 font-semibold", warning ? "text-danger" : "text-text")}>
          <Icon className={clsx("mt-px h-4 w-4 shrink-0", warning ? "text-danger" : "text-text-muted")} strokeWidth={1.8} />
          {actionLabel(entry.action)}
        </LinkButton>
        {ACTION_LABEL[entry.action] && <span className="block break-all pl-6 font-mono text-[11px] text-text-soft">{entry.action}</span>}
      </td>

      <td data-label="Done by" className="px-2.5 py-3">
        {actor.id ? (
          <LinkButton
            title="Show everything this person did"
            onClick={() => onPick({ changes: { actor_id: actor.id!, actor_type: actor.type }, name: actorName })}
            className="font-medium text-text"
          >
            {actorName}
          </LinkButton>
        ) : (
          <span className="font-medium text-text">{actorName}</span>
        )}
        {actor.email && actor.name && <span className="block break-all text-xs text-text-muted">{actor.email}</span>}
        <span className="block text-xs text-text-muted">
          {showType && typeLabel}
          {showType && entry.ip_address && " · "}
          {entry.ip_address && <span className="font-mono" title="IP address">{entry.ip_address}</span>}
        </span>
      </td>

      <td data-label="Company" className="px-2.5 py-3">
        {brand ? (
          <>
            <Link to={`/companies/${brand.brand_id}`} title="Open this company" className="font-medium text-text hover:text-brand-dark hover:underline">
              {brand.name}
            </Link>
            <span className="block text-xs text-text-muted">{brand.brand_code}</span>
          </>
        ) : (
          <span className="text-text-soft">—</span>
        )}
      </td>

      <td data-label="Record" className="px-2.5 py-3">
        <span className="text-text">{entityName(entity.type)}</span>
        {entity.id && (
          <LinkButton
            title="Show this record's full history"
            onClick={() => onPick({ changes: { entity_type: entity.type, entity_id: entity.id! }, name: shortValue(entity.id!) })}
            className="flex items-center gap-1 text-xs text-text-muted"
          >
            <History className="h-3 w-3 shrink-0" />
            <span className="break-all font-mono">{shortValue(entity.id)}</span>
          </LinkButton>
        )}
      </td>

      <td data-label="Details" className="px-2.5 py-3">
        <Changes entry={entry} />
        {entry.request_id && (
          <span className="mt-1 block font-mono text-[11px] text-text-soft" title="Request id: matches the server log">
            Request {entry.request_id}
          </span>
        )}
      </td>
    </tr>
  );
}

/* ---------- old_values / new_values ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function shortValue(value: string) {
  return UUID.test(value) ? `${value.slice(0, 8)}…` : value;
}

function formatValue(key: string, value: unknown): ReactNode {
  if (value === null || value === undefined || value === "") return <span className="text-text-soft">—</span>;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value.toLocaleString("en-IN");
  if (typeof value === "string") {
    if (key === "role") return roleLabel(value);
    if (key === "status") return humanize(value);
    if (TIMESTAMP.test(value)) return formatIst(value);
    if (UUID.test(value)) return <span className="font-mono" title={value}>{shortValue(value)}</span>;
    return value;
  }
  const text = JSON.stringify(value);
  return <span className="font-mono">{text.length > 120 ? `${text.slice(0, 120)}…` : text}</span>;
}

function Changes({ entry }: { entry: AuditLogItem }) {
  const before = entry.old_values ?? {};
  const after = entry.new_values ?? {};
  const keys = [...new Set([...Object.keys(after), ...Object.keys(before)])];
  if (keys.length === 0) return <span className="text-text-soft">—</span>;

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
      {keys.map((key) => {
        const had = key in before;
        const has = key in after;
        const changed = had && has && JSON.stringify(before[key]) !== JSON.stringify(after[key]);
        return (
          <div key={key} className="contents">
            <dt className="text-text-muted">{FIELD_LABEL[key] ?? humanize(key)}</dt>
            <dd className="min-w-0 break-words text-text">
              {changed || (had && !has) ? (
                <>
                  <span className="text-text-muted line-through decoration-text-soft">{formatValue(key, before[key])}</span>
                  {" → "}
                  <span className="font-semibold">{has ? formatValue(key, after[key]) : "removed"}</span>
                </>
              ) : (
                formatValue(key, after[key])
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
