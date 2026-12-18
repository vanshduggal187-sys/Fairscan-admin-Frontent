const indian = new Intl.NumberFormat("en-IN");
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

/** 1250000 -> "12,50,000" (Indian digit grouping, as in the mockup). */
export const formatNumber = (n: number) => indian.format(n);

/** Axis ticks: 40000 -> "40K". */
export const formatCompact = (n: number) => compact.format(n).replace("T", "K");

export const formatPercent = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });

/** "15 Dec" */
export const formatDayMonth = (d: Date) => dayMonth.format(d);
/** "15 Dec 2026" */
export const formatDate = (d: Date) => dayMonthYear.format(d);
/** "22 Dec 2026, 11:24 AM" */
export const formatDateTime = (d: Date) => `${dayMonthYear.format(d)}, ${time.format(d).toUpperCase()}`;

/** An API timestamp (UTC ISO 8601) in the admin's local time, or "—" when there is none. */
export const formatIso = (iso: string | null | undefined) => (iso ? formatDateTime(new Date(iso)) : "—");

/** A 0–1 ratio as a percentage, or "—" when there is no value. */
export const formatRatio = (ratio: number | null) => (ratio === null ? "—" : formatPercent(ratio * 100));

const dayMonthTime = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });

/** Compact local time for tables: "19 Dec, 01:26 AM" this year, "19 Dec 2025" before. */
export const formatShortIso = (iso: string) => {
  const d = new Date(iso);
  return d.getFullYear() === new Date().getFullYear() ? dayMonthTime.format(d).replace(/am|pm/, (m) => m.toUpperCase()) : dayMonthYear.format(d);
};
