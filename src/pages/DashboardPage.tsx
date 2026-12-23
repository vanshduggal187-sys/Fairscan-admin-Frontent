import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowRight,
  Ban,
  Building2,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  Clock,
  Layers,
  QrCode,
  ScanLine,
  ShieldAlert,
  User,
  type LucideIcon,
} from "lucide-react";
import { Card, IconTile } from "../components/ui";
import { ErrorNotice, SlowServerHint } from "../components/list";
import { LABEL_STATES } from "../components/LabelBreakdown";
import { PageHeader } from "../layouts/AdminLayout";
import { RANGES, RECENT_ACTIVITY, sliceRange, type ActivityKind, type DailyPoint, type RangeDays } from "../data/dashboard";
import type { ApiError } from "../lib/api";
import { canReadAuditLog } from "../lib/auditLogs";
import { useAuth } from "../lib/auth";
import { listAllCompanies, sumLabels, type Company } from "../lib/companies";
import { formatCompact, formatDate, formatDateTime, formatDayMonth, formatNumber, formatPercent } from "../lib/format";
import { toApiError, useSlowHint } from "../lib/usePagedList";

/** Placeholder sections are marked, so nobody mistakes them for live numbers. */
function SampleBadge() {
  return (
    <span
      title="The API has no endpoint for this yet; these numbers are placeholders."
      className="rounded-md bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning"
    >
      Sample data
    </span>
  );
}

/* ---------- KPI cards ---------- */

function StatCard({
  icon: Icon,
  label,
  value,
  caption,
  to,
  danger = false,
}: {
  icon: LucideIcon;
  label: string;
  value: number | null; // null while loading
  caption: string;
  to?: string;
  danger?: boolean;
}) {
  const body = (
    <Card className={clsx("flex h-full items-start gap-3.5 p-4 2xl:gap-4 2xl:p-5", to && "transition-colors hover:border-brand/40")}>
      <IconTile className="h-12 w-12 2xl:h-14 2xl:w-14">
        <Icon className="h-6 w-6 2xl:h-7 2xl:w-7" strokeWidth={1.6} />
      </IconTile>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-text">{label}</p>
        {value === null ? (
          <div className="mt-2 h-7 w-28 animate-pulse rounded-md bg-surface-muted" />
        ) : (
          <p className={clsx("mt-1 text-[26px] font-bold leading-tight tracking-tight 2xl:text-[28px]", danger ? "text-danger" : "text-text")}>
            {formatNumber(value)}
          </p>
        )}
        <p className="mt-1 text-right text-xs text-text-muted">{caption}</p>
      </div>
    </Card>
  );
  return to ? (
    <Link to={to} className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30">
      {body}
    </Link>
  ) : (
    body
  );
}

/* ---------- Scan trend ---------- */

const SERIES = {
  scans: { label: "Scans", unit: "Scans", color: "#1d7a64" },
  valid: { label: "Valid", unit: "Valid scans", color: "#257de0" },
  suspicious: { label: "Suspicious", unit: "Suspicious scans", color: "#ec4647" },
} as const;
type SeriesKey = keyof typeof SERIES;

function ScanTrendCard() {
  const [range, setRange] = useState<RangeDays>(30);
  const points = sliceRange(range).current;
  const [series, setSeries] = useState<SeriesKey>("scans");
  const { color, unit } = SERIES[series];
  const showDots = points.length <= 31;
  const data = points.map((p) => ({ ...p, label: formatDayMonth(p.date) }));

  return (
    <Card className="flex flex-col p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <IconTile className="h-10 w-10 bg-transparent">
            <ChartColumn className="h-6 w-6 text-text" strokeWidth={1.8} />
          </IconTile>
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-text">
              Scan Trend <SampleBadge />
            </h2>
            <p className="text-xs text-text-muted">Product verification activity across the platform</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <span className="sr-only">Date range</span>
          <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text" />
          <select
            value={range}
            onChange={(e) => setRange(Number(e.target.value) as RangeDays)}
            className="appearance-none rounded-xl border border-border bg-surface py-1.5 pl-9 pr-8 text-xs font-medium text-text focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            {RANGES.map((r) => (
              <option key={r.days} value={r.days}>
                {r.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text" />
        </label>
        <div role="tablist" aria-label="Series" className="flex rounded-xl bg-surface-muted p-1">
          {(Object.keys(SERIES) as SeriesKey[]).map((key) => (
            <button
              key={key}
              role="tab"
              aria-selected={series === key}
              onClick={() => setSeries(key)}
              className={clsx(
                "rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors",
                series === key ? "bg-brand text-white shadow-sm" : "text-text-muted hover:text-text",
              )}
            >
              {SERIES[key].label}
            </button>
          ))}
        </div>
        </div>
      </div>

      <div className="mt-4 h-[230px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: -8 }}>
            <defs>
              <linearGradient id={`trend-fill-${series}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#e9eef1" vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: "#d9e0e5" }}
              tick={{ fill: "#66747e", fontSize: 11 }}
              interval="preserveStartEnd"
              minTickGap={18}
              tickMargin={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#66747e", fontSize: 11 }}
              tickFormatter={formatCompact}
              width={48}
            />
            <Tooltip
              cursor={{ stroke: "#9ba7af", strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as (DailyPoint & { label: string }) | undefined;
                if (!active || !row) return null;
                return (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 shadow-[0_8px_24px_rgba(22,36,46,0.12)]">
                    <p className="text-[11px] text-text-muted">{formatDate(row.date)}</p>
                    <p className="text-sm font-bold text-text">
                      {formatNumber(row[series])} {unit}
                    </p>
                  </div>
                );
              }}
            />
            <Area
              type="linear"
              dataKey={series}
              stroke={color}
              strokeWidth={2}
              fill={`url(#trend-fill-${series})`}
              dot={showDots ? { r: 3.5, fill: "#fff", stroke: color, strokeWidth: 2 } : false}
              activeDot={{ r: 5.5, fill: color, stroke: "#fff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/* ---------- QR code status donut ---------- */

type LabelTotals = ReturnType<typeof sumLabels>;

function QrStatusCard({ labels, failed }: { labels: LabelTotals | null; failed: boolean }) {
  const total = labels?.issued ?? 0;
  const segments = LABEL_STATES.map((s) => ({ ...s, value: labels?.[s.key] ?? 0 }));
  return (
    <Card className="@container flex flex-col p-5">
      <div className="flex items-start gap-3">
        <IconTile className="h-10 w-10 bg-transparent">
          <Layers className="h-6 w-6 text-text" strokeWidth={1.8} />
        </IconTile>
        <div>
          <h2 className="text-base font-bold text-text">QR Code Status</h2>
          <p className="text-xs text-text-muted">Every QR label issued, across all companies</p>
        </div>
      </div>

      {failed ? (
        <p className="mt-10 text-center text-sm text-text-muted">Couldn't load the label numbers.</p>
      ) : labels === null ? (
        <div className="mt-4 flex flex-1 flex-col items-center gap-5 @[400px]:flex-row">
          <div className="h-[150px] w-[150px] shrink-0 animate-pulse rounded-full border-[22px] border-surface-muted" />
          <div className="w-full flex-1 space-y-4">
            {LABEL_STATES.map((s) => (
              <div key={s.key} className="h-3.5 animate-pulse rounded bg-surface-muted" />
            ))}
          </div>
        </div>
      ) : total === 0 ? (
        <p className="mt-10 text-center text-sm text-text-muted">No QR labels issued yet.</p>
      ) : (
        <div className="mt-4 flex flex-1 flex-col items-center gap-5 @[400px]:flex-row @[400px]:gap-4">
          <div className="relative h-[150px] w-[150px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={segments.filter((s) => s.value > 0)}
                  dataKey="value"
                  nameKey="label"
                  innerRadius={51}
                  outerRadius={73}
                  startAngle={90}
                  endAngle={-270}
                  stroke="#ffffff"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {segments
                    .filter((s) => s.value > 0)
                    .map((s) => (
                      <Cell key={s.key} fill={s.color} />
                    ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    const item = payload?.[0]?.payload as (typeof segments)[number] | undefined;
                    if (!active || !item) return null;
                    return (
                      <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-[0_8px_24px_rgba(22,36,46,0.12)]">
                        <p className="font-semibold text-text">{item.label}</p>
                        <p className="text-text-muted">
                          {formatNumber(item.value)} · {formatPercent((item.value / total) * 100)}
                        </p>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-lg font-bold text-text">{formatNumber(total)}</p>
              <p className="text-xs text-text-muted">Total Codes</p>
            </div>
          </div>

          <ul className="w-full min-w-0 flex-1 space-y-3.5 text-[13px]">
            {segments.map((s) => (
              <li key={s.key} className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-2.5">
                <span className="h-3 w-3 rounded-[3px]" style={{ backgroundColor: s.color }} aria-hidden />
                <span className="whitespace-nowrap text-text">{s.label}</span>
                <span className="text-right font-semibold tabular-nums text-text">{formatNumber(s.value)}</span>
                <span className="w-11 text-right tabular-nums text-text-muted">{formatPercent((s.value / total) * 100)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/* ---------- Recent activity ---------- */

const ACTIVITY: Record<ActivityKind, { label: string; icon: LucideIcon; danger?: boolean }> = {
  generated: { label: "QR Codes Generated", icon: QrCode },
  scanned: { label: "Product Scanned", icon: ScanLine },
  suspicious: { label: "Suspicious Report", icon: ShieldAlert, danger: true },
  company: { label: "Company Added", icon: Building2 },
  blocked: { label: "Code Blocked", icon: Ban, danger: true },
};

const DETAIL_TONE = {
  neutral: "bg-surface-muted text-text",
  success: "bg-success-bg text-success",
  danger: "bg-danger-bg text-danger",
} as const;

function RecentActivityCard() {
  const { admin } = useAuth();
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <IconTile className="h-10 w-10 bg-transparent">
            <Clock className="h-6 w-6 text-text" strokeWidth={1.8} />
          </IconTile>
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-text">
              Recent Activity <SampleBadge />
            </h2>
            <p className="text-xs text-text-muted">Latest platform events across companies</p>
          </div>
        </div>
        {canReadAuditLog(admin) && (
          <Link to="/audit-log" className="flex items-center gap-1 text-sm font-semibold text-brand-dark hover:underline">
            View All Activity <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      <div className="mt-4">
        <table className="table-cards w-full text-left text-[13px]">
          <thead>
            <tr className="bg-surface-muted text-xs font-semibold text-text">
              <th className="rounded-l-lg px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">Activity</th>
              <th className="px-3 py-2.5">Company</th>
              <th className="px-3 py-2.5">Details</th>
              <th className="px-3 py-2.5">User</th>
              <th className="rounded-r-lg px-3 py-2.5">Date &amp; Time</th>
            </tr>
          </thead>
          <tbody>
            {RECENT_ACTIVITY.map((row, index) => {
              const kind = ACTIVITY[row.kind];
              const Icon = kind.icon;
              return (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td data-label="#" className="px-3 py-3 text-text-muted">{index + 1}</td>
                  <td data-label="Activity" className="px-3 py-3">
                    <span className="flex items-center gap-2.5 font-semibold text-text">
                      <Icon className={clsx("h-[18px] w-[18px]", kind.danger ? "text-danger" : "text-text-muted")} strokeWidth={1.8} />
                      {kind.label}
                    </span>
                  </td>
                  <td data-label="Company" className="px-3 py-3 text-text">{row.company ?? <span className="text-text-soft">—</span>}</td>
                  <td data-label="Details" className="px-3 py-3">
                    {row.detail.code ? (
                      <span className={clsx("inline-flex rounded-md px-2.5 py-1 text-xs", DETAIL_TONE[row.detail.tone ?? "neutral"])}>
                        Code: {row.detail.code} • {row.detail.text}
                      </span>
                    ) : (
                      <span className={clsx("inline-flex rounded-md px-2.5 py-1 text-xs", row.kind === "generated" ? DETAIL_TONE.neutral : "text-text")}>
                        {row.detail.text}
                      </span>
                    )}
                  </td>
                  <td data-label="User" className="px-3 py-3">
                    <span className="flex items-center gap-2 text-text">
                      <User className="h-4 w-4 text-text-muted" strokeWidth={1.8} />
                      {row.user}
                    </span>
                  </td>
                  <td data-label="Date & time" className="px-3 py-3 text-text">{formatDateTime(row.at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ---------- Page ---------- */

/** Platform totals, added up from every company (GET /admin/companies, all pages). */
function usePlatformTotals() {
  const { authFetch } = useAuth();
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setCompanies(null);
    setError(null);
    listAllCompanies(authFetch)
      .then((all) => current && setCompanies(all))
      .catch((e) => current && setError(toApiError(e)));
    return () => {
      current = false;
    };
  }, [authFetch, attempt]);

  return { companies, error, retry: () => setAttempt((a) => a + 1) };
}

export function DashboardPage() {
  const { companies, error, retry } = usePlatformTotals();
  const labels = companies ? sumLabels(companies) : null;
  const activeCompanies = companies?.filter((c) => c.status === "ACTIVE").length ?? 0;
  const slow = useSlowHint(companies === null && !error);

  return (
    <>
      <PageHeader
        eyebrow="Platform Dashboard"
        title="Super Admin Dashboard"
        description="Monitor platform activity, companies, QR codes and product verification across all brands."
      />

      {(slow || error) && (
        <div className="mb-4">
          {error ? <ErrorNotice error={error} onRetry={retry} /> : <SlowServerHint show={slow} />}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 wide:grid-cols-4">
        <StatCard
          icon={Building2}
          label="Total Companies"
          value={companies ? companies.length : null}
          caption={companies ? `${formatNumber(activeCompanies)} active` : "Loading..."}
          to="/companies"
        />
        <StatCard icon={QrCode} label="Generated QR Codes" value={labels?.issued ?? null} caption="Labels issued, all time" />
        <StatCard
          icon={ScanLine}
          label="Total Scans"
          value={labels?.total_scans ?? null}
          caption={labels ? `${formatNumber(labels.scanned)} labels scanned` : "Loading..."}
        />
        <StatCard
          icon={ShieldAlert}
          label="Suspicious Activity"
          value={labels?.scanned_more_than_once ?? null}
          caption="Possible copies: labels scanned again"
          danger={(labels?.scanned_more_than_once ?? 0) > 0}
          to="/suspicious-reports"
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ScanTrendCard />
        <QrStatusCard labels={labels} failed={!!error} />
      </div>

      <div className="mt-4">
        <RecentActivityCard />
      </div>
    </>
  );
}
