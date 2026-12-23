import type { DailyRevenueItem } from "@/lib/api";
import { getDaysFromRange, type DateRangeValue } from "@/components/ui/DateRangeFilter";

export const MAX_RANGE_DAYS = 90;

export interface ChartPoint extends DailyRevenueItem {
  ymd: string;
}

export interface RangeSpan {
  fetchDays: number;
  from: string;
  to: string;
  clamped: boolean;
}

// The API labels days in Vietnam time, so "today" must be resolved in that zone too.
export function vietnamToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now);
}

export function addDays(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export function diffDays(laterYmd: string, earlierYmd: string): number {
  const toMs = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toMs(laterYmd) - toMs(earlierYmd)) / 86400000);
}

// Presets end today; a custom range may sit in the past, so we fetch back to its start and slice.
export function resolveRangeSpan(range: DateRangeValue, today: string): RangeSpan {
  if (range.preset !== "CUSTOM" || (!range.from && !range.to)) {
    const days = getDaysFromRange(range);
    return { fetchDays: days, from: addDays(today, -(days - 1)), to: today, clamped: false };
  }
  let from = range.from || range.to;
  let to = range.to || range.from;
  if (from > to) [from, to] = [to, from];
  if (to > today) to = today;
  const earliest = addDays(today, -(MAX_RANGE_DAYS - 1));
  const clamped = from < earliest;
  if (clamped) from = earliest;
  if (from > to) return { fetchDays: 1, from, to, clamped };
  return { fetchDays: diffDays(today, from) + 1, from, to, clamped };
}

export function spanLength(span: RangeSpan): number {
  return Math.max(diffDays(span.to, span.from) + 1, 0);
}

export function toChartPoints(items: DailyRevenueItem[], today: string, span: RangeSpan): ChartPoint[] {
  return items
    .map((item, i) => ({ ...item, ymd: addDays(today, -(items.length - 1 - i)) }))
    .filter((p) => p.ymd >= span.from && p.ymd <= span.to);
}

export function yCeiling(max: number): number {
  const floor = 1e6;
  if (max <= floor) return floor;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const factor = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((f) => f * magnitude >= max);
  return (factor ?? 10) * magnitude;
}

export function formatAxis(value: number, millionUnit: string, thousandUnit: string): string {
  const fmt = (n: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(n);
  if (value === 0) return "0";
  if (value >= 1e6) return `${fmt(value / 1e6)} ${millionUnit}`;
  return `${fmt(value / 1e3)} ${thousandUnit}`;
}

// Every `step`-th label, counted back from the last day so today is always shown.
export function labelStep(count: number, plotWidth: number, labelWidth = 44): number {
  if (count <= 1 || plotWidth <= 0) return 1;
  return Math.max(Math.ceil(labelWidth / (plotWidth / count)), 1);
}

export function showLabel(idx: number, count: number, step: number): boolean {
  return (count - 1 - idx) % step === 0;
}

// Straight-segment path in 0..100 viewBox units, x at column centers.
export function buildLinePath(values: number[], ceiling: number): { line: string; area: string } {
  if (values.length === 0) return { line: "", area: "" };
  const pts = values.map((v, i) => {
    const x = ((i + 0.5) / values.length) * 100;
    const y = 100 - Math.min(v / ceiling, 1) * 100;
    return `${x.toFixed(3)} ${y.toFixed(3)}`;
  });
  const line = `M ${pts.join(" L ")}`;
  const first = ((0.5) / values.length) * 100;
  const last = ((values.length - 0.5) / values.length) * 100;
  return { line, area: `${line} L ${last.toFixed(3)} 100 L ${first.toFixed(3)} 100 Z` };
}
