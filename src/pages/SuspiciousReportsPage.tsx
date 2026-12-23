import { useCallback, useState } from "react";
import clsx from "clsx";
import { Inbox, RefreshCw } from "lucide-react";
import { ErrorNotice } from "../components/list";
import { Pagination } from "../components/Pagination";
import { Button, Card } from "../components/ui";
import { PageHeader } from "../layouts/AdminLayout";
import { useAuth } from "../lib/auth";
import { formatDateTime } from "../lib/format";
import { PAGE_SIZE, usePagedList } from "../lib/usePagedList";

interface AlertItem {
  alert_id: string;
  alert_type: string;
  severity: string;
  status: string;
  title: string;
  details: Record<string, unknown>;
  brand_id: string | null;
  code_id: string | null;
  scan_id: number | null;
  created_at: string;
  updated_at: string;
}

interface AlertListResponse {
  items: AlertItem[];
  next_cursor: string | null;
}

const STATUSES = ["OPEN", "ACKNOWLEDGED", "RESOLVED", "DISMISSED"] as const;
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

export function SuspiciousReportsPage() {
  const { authFetch } = useAuth();
  const [status, setStatus] = useState<(typeof STATUSES)[number] | "">("OPEN");
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number] | "">("");
  const [alertType, setAlertType] = useState<(typeof TYPES)[number] | "">("");

  const load = useCallback(
    (after: string | null) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (status) params.set("status", status);
      if (severity) params.set("severity", severity);
      if (alertType) params.set("alert_type", alertType);
      if (after) params.set("cursor", after);
      return authFetch<AlertListResponse>(`/admin/alerts?${params}`);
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
          <FilterSelect label="Status" value={status} options={STATUSES} onChange={setStatus} />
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
                  <tr key={alert.alert_id} className="border-b border-border last:border-0">
                    <td data-label="Alert" className="px-4 py-3 font-medium text-text">{alert.title}</td>
                    <td data-label="Type" className="px-4 py-3 text-text-muted">{humanize(alert.alert_type)}</td>
                    <td data-label="Severity" className="px-4 py-3">
                      <Badge value={alert.severity} tones={SEVERITY_TONE} />
                    </td>
                    <td data-label="Status" className="px-4 py-3">
                      <Badge value={alert.status} tones={STATUS_TONE} />
                    </td>
                    <td data-label="Raised" className="px-4 py-3 text-text">{formatDateTime(new Date(alert.created_at))}</td>
                  </tr>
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
