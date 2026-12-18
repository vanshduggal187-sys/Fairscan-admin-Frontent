import type { ReactNode } from "react";
import clsx from "clsx";
import { AlertTriangle, Inbox, Search } from "lucide-react";
import { Button, Notice } from "./ui";
import type { ApiError } from "../lib/api";
import { formatIso, formatShortIso } from "../lib/format";

export const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((w, i) => (i === 0 ? (w[0]?.toUpperCase() ?? "") + w.slice(1) : w))
    .join(" ");

const STATUS_TONE: Record<string, string> = {
  ACTIVE: "bg-success-bg text-success",
  INACTIVE: "bg-surface-muted text-text-muted",
  SUSPENDED: "bg-danger-bg text-danger",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={clsx("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold", STATUS_TONE[status] ?? "bg-surface-muted text-text")}>
      {humanize(status)}
    </span>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative block w-full sm:w-72">
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
      <input
        type="search"
        value={value}
        maxLength={100}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border bg-surface py-2 pl-10 pr-3 text-sm placeholder:text-text-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
      />
    </label>
  );
}

export function FilterSelect<T extends string>({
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

export function SkeletonRows({ rows = 5, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i} className="border-b border-border">
          {Array.from({ length: cols }, (_, j) => (
            <td key={j} className="px-3 py-3.5">
              <div className="h-3.5 animate-pulse rounded bg-surface-muted" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-14 text-center">
      <Inbox className="h-8 w-8 text-text-soft" strokeWidth={1.5} />
      <p className="text-sm font-semibold text-text">{title}</p>
      {hint && <p className="text-xs text-text-muted">{hint}</p>}
    </div>
  );
}

export function ErrorNotice({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  return (
    <Notice tone="danger" className="flex flex-wrap items-center gap-2">
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="flex-1">{error.message}</span>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </Notice>
  );
}

/** Shown while a first load drags on: the live server sleeps when idle. */
export function SlowServerHint({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <Notice tone="info">
      Waking up the FairScan server. The first request after a quiet period can take up to a minute.
    </Notice>
  );
}

export function LoadMore({ show, loading, onClick }: { show: boolean; loading: boolean; onClick: () => void }) {
  if (!show) return null;
  return (
    <div className="mt-4 flex justify-center">
      <Button variant="outline" onClick={onClick} disabled={loading}>
        {loading ? "Loading..." : "Load more"}
      </Button>
    </div>
  );
}

/** A table cell timestamp: short form, full date and time on hover. */
export function When({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-text-soft">—</span>;
  return <span title={formatIso(iso)}>{formatShortIso(iso)}</span>;
}

export function TableHead({ columns }: { columns: ReactNode[] }) {
  return (
    <thead>
      <tr className="bg-surface-muted text-xs font-semibold text-text">
        {columns.map((c, i) => (
          <th
            key={i}
            className={clsx("whitespace-normal px-3 py-2.5 align-bottom leading-tight", i === 0 && "rounded-l-lg", i === columns.length - 1 && "rounded-r-lg")}
          >
            {c}
          </th>
        ))}
      </tr>
    </thead>
  );
}
