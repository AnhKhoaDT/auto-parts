"use client";

import { Calendar, X } from "lucide-react";

export type DatePreset = "ALL" | "TODAY" | "7D" | "30D" | "CUSTOM";

export interface DateRangeValue {
  preset: DatePreset;
  from: string;
  to: string;
}

export const DEFAULT_DATE_RANGE: DateRangeValue = {
  preset: "ALL",
  from: "",
  to: "",
};

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// matchesDateRange checks whether an ISO timestamp falls inside the selected date filter.
export function matchesDateRange(isoDate: string | undefined, range: DateRangeValue): boolean {
  if (range.preset === "ALL" && !range.from && !range.to) return true;
  if (!isoDate) return false;

  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return true;
  const itemYmd = toLocalYmd(parsed);
  const today = new Date();
  const todayYmd = toLocalYmd(today);

  if (range.preset === "TODAY") {
    return itemYmd === todayYmd;
  }

  if (range.preset === "7D" || range.preset === "30D") {
    const days = range.preset === "7D" ? 6 : 29;
    const start = new Date(today);
    start.setDate(today.getDate() - days);
    return itemYmd >= toLocalYmd(start) && itemYmd <= todayYmd;
  }

  // Custom: if only from is filled, match that exact 1 day; if both, match inclusive range.
  if (range.from && range.to) {
    return itemYmd >= range.from && itemYmd <= range.to;
  }
  if (range.from) {
    return itemYmd === range.from;
  }
  if (range.to) {
    return itemYmd <= range.to;
  }
  return true;
}

// rangeToDates turns the selection into server-side from/to days; a lone "from" means that one day.
export function rangeToDates(range: DateRangeValue): { from: string; to: string } {
  if (range.preset === "CUSTOM") return { from: range.from, to: range.to || range.from };
  if (range.preset === "ALL") return { from: "", to: "" };
  const start = new Date();
  start.setDate(start.getDate() - (range.preset === "TODAY" ? 0 : range.preset === "7D" ? 6 : 29));
  return { from: toLocalYmd(start), to: toLocalYmd(new Date()) };
}

// getDaysFromRange converts a DateRangeValue into a positive day count (1..90) for analytics APIs.
export function getDaysFromRange(range: DateRangeValue): number {
  if (range.preset === "TODAY") return 1;
  if (range.preset === "7D") return 7;
  if (range.preset === "30D") return 30;
  if (range.preset === "CUSTOM" && range.from) {
    const start = new Date(range.from);
    const end = range.to ? new Date(range.to) : start;
    const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return Math.min(Math.max(diff, 1), 90);
  }
  return 7;
}

interface DateRangeLabels {
  allDates: string;
  today: string;
  last7Days: string;
  last30Days: string;
  customDate: string;
  fromDate: string;
  toDate: string;
  clearDate: string;
}

interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  labels: DateRangeLabels;
  hideAll?: boolean;
}

// DateRangeFilter provides a flat, minimal preset and custom date-range selector.
export default function DateRangeFilter({
  value,
  onChange,
  labels,
  hideAll = false,
}: DateRangeFilterProps) {
  const presets: { key: DatePreset; label: string }[] = [
    ...(!hideAll ? [{ key: "ALL" as DatePreset, label: labels.allDates }] : []),
    { key: "TODAY", label: labels.today },
    { key: "7D", label: labels.last7Days },
    { key: "30D", label: labels.last30Days },
    { key: "CUSTOM", label: labels.customDate },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sm:hidden flex w-full items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 min-h-[44px] text-sm">
        <Calendar className="h-4 w-4 text-slate-400 shrink-0" aria-hidden />
        <select
          aria-label={labels.customDate}
          value={value.preset}
          onChange={(e) => {
            const preset = e.target.value as DatePreset;
            onChange({
              preset,
              from: preset === "CUSTOM" ? value.from : "",
              to: preset === "CUSTOM" ? value.to : "",
            });
          }}
          className="w-full bg-transparent font-semibold text-slate-800 outline-none"
        >
          {presets.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <div className="hidden sm:flex flex-wrap max-w-full items-center bg-white border border-slate-200 rounded-lg p-0.5 text-xs">
        <Calendar className="h-3.5 w-3.5 text-slate-400 mx-2 shrink-0" />
        {presets.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() =>
              onChange({
                preset: p.key,
                from: p.key === "CUSTOM" ? value.from : "",
                to: p.key === "CUSTOM" ? value.to : "",
              })
            }
            className={`shrink-0 whitespace-nowrap px-2.5 py-1 min-h-[32px] rounded-md text-xs font-semibold transition cursor-pointer ${
              value.preset === p.key
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {value.preset === "CUSTOM" && (
        <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs">
          <input
            type="date"
            aria-label={labels.fromDate}
            value={value.from}
            onChange={(e) => onChange({ ...value, preset: "CUSTOM", from: e.target.value })}
            className="text-xs text-slate-800 bg-transparent border-0 outline-none focus:outline-none"
          />
          <span className="text-slate-400">–</span>
          <input
            type="date"
            aria-label={labels.toDate}
            value={value.to}
            onChange={(e) => onChange({ ...value, preset: "CUSTOM", to: e.target.value })}
            className="text-xs text-slate-800 bg-transparent border-0 outline-none focus:outline-none"
          />
          {(value.from || value.to) && (
            <button
              type="button"
              onClick={() => onChange({ preset: hideAll ? "7D" : "ALL", from: "", to: "" })}
              title={labels.clearDate}
              className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
