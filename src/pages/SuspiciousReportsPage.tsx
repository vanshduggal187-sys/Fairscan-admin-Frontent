import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import { Button, Card, Notice } from "../components/ui";
import { PageHeader } from "../layouts/AdminLayout";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDateTime } from "../lib/format";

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

const PAGE_SIZE = 50;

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

  const [items, setItems] = useState<AlertItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (after: string | null) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (status) params.set("status", status);
      if (severity) params.set("severity", severity);
      if (alertType) params.set("alert_type", alertType);
      if (after) params.set("cursor", after);
      return authFetch<AlertListResponse>(`/admin/alerts?${params}`);
    },
    [authFetch, status, severity, alertType],
  );

  // Every first-page load gets a new number. A response, from the first page or from "Load more",
  // that arrives after a newer load started belongs to old filters and is ignored.
  const requestId = useRef(0);

  const reload = useCallback(() => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setItems([]); // never show the previous filters' rows, or keep their cursor, under the new filters
    setCursor(null);
    load(null)
      .then((page) => {
        if (id !== requestId.current) return;
        setItems(page.items);
        setCursor(page.next_cursor);
      })
      .catch((e) => id === requestId.current && setError(e instanceof ApiError ? e.message : "Could not load alerts."))
      .finally(() => id === requestId.current && setLoading(false));
  }, [load]);

  useEffect(() => {
    reload();
    return () => {
      requestId.current++; // filters changed or the page closed: drop answers still on the way
    };
  }, [reload]);

  async function loadMore() {
    if (!cursor) return;
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const page = await load(cursor);
      if (id !== requestId.current) return;
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.next_cursor);
    } catch (e) {
      if (id === requestId.current) setError(e instanceof ApiError ? e.message : "Could not load more alerts.");
    } finally {
      if (id === requestId.current) setLoadingMore(false);
    }
  }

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
          <Notice tone="danger" className="mt-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </Notice>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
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
                    <td className="px-4 py-3 font-medium text-text">{alert.title}</td>
                    <td className="px-4 py-3 text-text-muted">{humanize(alert.alert_type)}</td>
                    <td className="px-4 py-3">
                      <Badge value={alert.severity} tones={SEVERITY_TONE} />
                    </td>
                    <td className="px-4 py-3">
                      <Badge value={alert.status} tones={STATUS_TONE} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-text">{formatDateTime(new Date(alert.created_at))}</td>
                  </tr>
                ))}
            </tbody>
          </table>

          {!loading && !error && items.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <Inbox className="h-8 w-8 text-text-soft" strokeWidth={1.5} />
              <p className="text-sm font-semibold text-text">No alerts match these filters</p>
              <p className="text-xs text-text-muted">Try another status, severity or type.</p>
            </div>
          )}
        </div>

        {cursor && !loading && (
          <div className="mt-4 flex justify-center">
            <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading..." : "Load more"}
            </Button>
          </div>
        )}
      </Card>
    </>
  );
}
