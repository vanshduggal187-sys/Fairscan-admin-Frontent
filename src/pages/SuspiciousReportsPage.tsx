import { useCallback, useState } from "react";
import clsx from "clsx";
import { Inbox, Loader2, RefreshCw } from "lucide-react";
import { ErrorNotice } from "../components/list";
import { Pagination } from "../components/Pagination";
import { Button, Card } from "../components/ui";
import { PageHeader } from "../layouts/AdminLayout";
import {
  ALERT_STATUSES,
  canTriageAlerts,
  listAlerts,
  statusChangeError,
  updateAlertStatus,
  type AlertItem,
  type AlertStatus,
} from "../lib/alerts";
import { useAuth } from "../lib/auth";
import { formatDateTime } from "../lib/format";
import { PAGE_SIZE, usePagedList } from "../lib/usePagedList";

const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const TYPES = [
  "DUPLICATE_SCAN",
  "REVOKED_CODE_SCAN",
  "GEO_ANOMALY",
  "HIGH_VELOCITY",
  "BRUTE_FORCE_INVALID",
  "RECALLED_BATCH_SCAN",
  "INVALID_CODE_SCAN",
] as const;

const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((w, i) => (i === 0 ? w[0]?.toUpperCase() + w.slice(1) : w))
    .join(" ")
    .replace(/\bqr\b/gi, "QR");

const SEVERITY_TONE: Record<string, string> = {
  CRITICAL: "bg-danger text-white",
  HIGH: "bg-danger-bg text-danger",
  MEDIUM: "bg-warning-bg text-warning",
  LOW: "bg-info-bg text-info",
};

const STATUS_TONE: Record<string, string> = {
  OPEN: "bg-danger-bg text-danger",
  ACKNOWLEDGED: "bg-warning-bg text-warning",
  RESOLVED: "bg-success-bg text-success",
  DISMISSED: "bg-surface-muted text-text-muted",
};

function Badge({ value, tones }: { value: string; tones: Record<string, string> }) {
  return (
    <span className={clsx("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold", tones[value] ?? "bg-surface-muted text-text")}>
      {humanize(value)}
    </span>
  );
}

function FilterSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | "";
  options: readonly T[];
  onChange: (value: T | "") => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-text-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T | "")}
        className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {humanize(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

function AlertRow({ alert, canEdit }: { alert: AlertItem; canEdit: boolean }) {
  // A saved change applies to the alert as this list load returned it; a new load (Refresh, filter,
  // page) brings new objects, so the server's answer wins again.
  const [local, setLocal] = useState<{ from: AlertItem; row: AlertItem } | null>(null);
  const row = local?.from === alert ? local.row : alert;
  const setRow = (next: AlertItem) => setLocal({ from: alert, row: next });
  return (
    <tr className="border-b border-border last:border-0">
      <td data-label="Alert" className="px-4 py-3 font-medium text-text">{row.title}</td>
      <td data-label="Type" className="px-4 py-3 text-text-muted">{humanize(row.alert_type)}</td>
      <td data-label="Severity" className="px-4 py-3">
        <Badge value={row.severity} tones={SEVERITY_TONE} />
      </td>
      <td data-label="Status" className="px-4 py-3">
        {canEdit ? <StatusSelect alert={row} onSaved={setRow} /> : <Badge value={row.status} tones={STATUS_TONE} />}
      </td>
      <td data-label="Raised" className="px-4 py-3 text-text">{formatDateTime(new Date(row.created_at))}</td>
    </tr>
  );
}

/**
 * Open / Acknowledged / Resolved. The new status shows at once; if the server refuses, the old one comes
 * back with the reason underneath. The row stays put even when it no longer matches the Status filter, so
 * it doesn't vanish under the admin's cursor; Refresh re-applies the filter.
 */
function StatusSelect({ alert, onSaved }: { alert: AlertItem; onSaved: (alert: AlertItem) => void }) {
  const { authFetch } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const known = (ALERT_STATUSES as readonly string[]).includes(alert.status);

  const change = async (next: AlertStatus) => {
    if (next === alert.status || saving) return;
    const before = alert;
    onSaved({ ...alert, status: next });
    setSaving(true);
    setError(null);
    try {
      const saved = await updateAlertStatus(authFetch, alert.alert_id, next);
      onSaved(saved?.alert_id === alert.alert_id ? saved : { ...before, status: next });
    } catch (e) {
      onSaved(before);
      setError(statusChangeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-1.5">
        <select
          value={alert.status}
          disabled={saving}
          aria-label={`Status of alert: ${alert.title}`}
          onChange={(e) => change(e.target.value as AlertStatus)}
          className={clsx(
            "cursor-pointer rounded-md border border-transparent py-1 pl-2 pr-7 text-xs font-semibold",
            "focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-wait disabled:opacity-70",
            STATUS_TONE[alert.status] ?? "bg-surface-muted text-text",
          )}
        >
          {!known && (
            <option value={alert.status} disabled>
              {humanize(alert.status)}
            </option>
          )}
          {ALERT_STATUSES.map((s) => (
            <option key={s} value={s} className="bg-surface text-text">
              {humanize(s)}
            </option>
          ))}
        </select>
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin text-text-muted" aria-label="Saving" />}
      </div>
      {error && (
        <p role="alert" className="max-w-[16rem] text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function SuspiciousReportsPage() {
  const { authFetch, admin } = useAuth();
  const canEdit = canTriageAlerts(admin);
  const [status, setStatus] = useState<AlertStatus | "">("OPEN");
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number] | "">("");
  const [alertType, setAlertType] = useState<(typeof TYPES)[number] | "">("");

  const load = useCallback(
    (after: string | null) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (status) params.set("status", status);
      if (severity) params.set("severity", severity);
      if (alertType) params.set("alert_type", alertType);
      if (after) params.set("cursor", after);
      return listAlerts(authFetch, params);
    },
    [authFetch, status, severity, alertType],
  );
  const { items, loading, error, page, hasPrev, hasNext, next, prev, reload, retry } = usePagedList(load);

  return (
    <>
      <PageHeader
        eyebrow="Fraud Monitoring"
        title="Suspicious Reports"
        description="Invalid QR scans, duplicate scans, revoked codes and recalled batches, newest first."
        actions={
          <Button variant="outline" onClick={reload} disabled={loading}>
            <RefreshCw className={clsx("h-4 w-4", loading && "animate-spin")} />
            Refresh
          </Button>
        }
      />

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <FilterSelect label="Status" value={status} options={ALERT_STATUSES} onChange={setStatus} />
          <FilterSelect label="Severity" value={severity} options={SEVERITIES} onChange={setSeverity} />
          <FilterSelect label="Type" value={alertType} options={TYPES} onChange={setAlertType} />
        </div>

        {error && (
          <div className="mt-4">
            <ErrorNotice error={error} onRetry={retry} />
          </div>
        )}

        <div className="mt-4">
          <table className="table-cards w-full text-left text-sm">
            <thead>
              <tr className="bg-surface-muted text-xs font-semibold text-text">
                <th className="rounded-l-lg px-4 py-2.5">Alert</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Severity</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="rounded-r-lg px-4 py-2.5">Raised</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} className="border-b border-border">
                    {Array.from({ length: 5 }, (_, j) => (
                      <td key={j} className="px-4 py-3.5">
                        <div className="h-3.5 animate-pulse rounded bg-surface-muted" />
                      </td>
                    ))}
                  </tr>
                ))}
              {!loading &&
                items.map((alert) => (
                  <AlertRow key={alert.alert_id} alert={alert} canEdit={canEdit} />
                ))}
            </tbody>
          </table>

          {!loading && !error && items.length === 0 && page === 1 && (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <Inbox className="h-8 w-8 text-text-soft" strokeWidth={1.5} />
              <p className="text-sm font-semibold text-text">No alerts match these filters</p>
              <p className="text-xs text-text-muted">Try another status, severity or type.</p>
            </div>
          )}
        </div>

        <Pagination page={page} pageSize={PAGE_SIZE} count={items.length} hasPrev={hasPrev} hasNext={hasNext} loading={loading} onPrev={prev} onNext={next} noun="alerts" />
      </Card>
    </>
  );
}
