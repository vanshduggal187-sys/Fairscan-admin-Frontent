/**
 * SAMPLE DATA for the two Overview sections the API can't feed yet: the daily scan trend and
 * the recent-activity feed. Made up but deterministic, so it doesn't change on reload. Each
 * section shows a "Sample data" badge. The KPI cards and QR status come from the live API.
 */

export interface DailyPoint {
  date: Date;
  scans: number;
  valid: number;
  suspicious: number;
}

// Small seeded PRNG so the sample series looks organic but is the same on every load.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HISTORY_DAYS = 180; // enough for the longest range plus its previous period

function buildDaily(): DailyPoint[] {
  const random = mulberry32(20261218);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const points: DailyPoint[] = [];
  for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const progress = (HISTORY_DAYS - 1 - i) / (HISTORY_DAYS - 1); // 0 -> 1
    const trend = 2500 + 36000 * Math.pow(progress, 2.2);
    const weekly = date.getDay() === 0 || date.getDay() === 6 ? 0.86 : 1;
    const scans = Math.round(trend * weekly * (0.82 + random() * 0.36));
    const suspicious = Math.round(scans * (0.0009 + random() * 0.0012));
    points.push({ date, scans, valid: scans - suspicious - Math.round(scans * 0.01 * random()), suspicious });
  }
  return points;
}

export const DAILY = buildDaily();

export const RANGES = [
  { days: 7, label: "Last 7 Days" },
  { days: 30, label: "Last 30 Days" },
  { days: 90, label: "Last 90 Days" },
] as const;

export type RangeDays = (typeof RANGES)[number]["days"];

export function sliceRange(days: number) {
  const current = DAILY.slice(-days);
  const previous = DAILY.slice(-days * 2, -days);
  return { current, previous };
}

export type ActivityKind = "generated" | "scanned" | "suspicious" | "company" | "blocked";

export interface ActivityRow {
  id: number;
  kind: ActivityKind;
  company: string | null;
  detail: { code?: string; text: string; tone?: "neutral" | "success" | "danger" };
  user: string;
  at: Date;
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

export const RECENT_ACTIVITY: ActivityRow[] = [
  { id: 1, kind: "generated", company: "Healthy Harvest Foods", detail: { text: "1,00,000 codes • Batch: HH-DEC-001" }, user: "admin@harvestfoods.com", at: minutesAgo(12) },
  { id: 2, kind: "scanned", company: "PureGrain Exports", detail: { code: "FS7G3K9D2A", text: "First Verification", tone: "success" }, user: "Consumer (Web)", at: minutesAgo(29) },
  { id: 3, kind: "suspicious", company: "Nature Bite Foods", detail: { code: "FS9K2L8Q7Z", text: "Reported as duplicate", tone: "danger" }, user: "Consumer (Web)", at: minutesAgo(44) },
  { id: 4, kind: "company", company: null, detail: { text: "New company registered: GreenField Products" }, user: "Super Admin", at: minutesAgo(75) },
  { id: 5, kind: "blocked", company: "DailyDairy Foods", detail: { code: "FS3M7N1P9E", text: "Marked as invalid" }, user: "admin@dailydairy.com", at: minutesAgo(107) },
];
