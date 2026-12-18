import type { LabelSummary } from "../lib/companies";
import { formatNumber, formatPercent } from "../lib/format";

/**
 * The four label states, which always add up to `issued`. Colors and their order match the
 * dashboard donut (validated as a set: teal, blue, red, yellow), so a state keeps its color everywhere.
 */
export const LABEL_STATES = [
  { key: "unused", label: "Not yet verified", color: "#0f8a6e" },
  { key: "verified", label: "Verified genuine", color: "#257de0" },
  { key: "revoked", label: "Revoked", color: "#ec4647" },
  { key: "expired", label: "Expired", color: "#f2a600" },
] as const;

export function LabelBreakdown({ labels }: { labels: Pick<LabelSummary, "issued" | "unused" | "verified" | "revoked" | "expired"> }) {
  const total = labels.issued;
  if (total === 0) return <p className="text-sm text-text-muted">No QR labels issued yet.</p>;
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label="Label states">
        {LABEL_STATES.filter((s) => labels[s.key] > 0).map((s) => (
          <div
            key={s.key}
            title={`${s.label}: ${formatNumber(labels[s.key])} (${formatPercent((labels[s.key] / total) * 100)})`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(labels[s.key] / total) * 100}%`, minWidth: 4, backgroundColor: s.color }}
          />
        ))}
      </div>
      <ul className="mt-4 grid gap-x-6 gap-y-2.5 text-[13px] sm:grid-cols-2">
        {LABEL_STATES.map((s) => (
          <li key={s.key} className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-2.5">
            <span className="h-3 w-3 rounded-[3px]" style={{ backgroundColor: s.color }} aria-hidden />
            <span className="whitespace-nowrap text-text">{s.label}</span>
            <span className="text-right font-semibold tabular-nums text-text">{formatNumber(labels[s.key])}</span>
            <span className="w-11 text-right tabular-nums text-text-muted">{formatPercent((labels[s.key] / total) * 100)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
