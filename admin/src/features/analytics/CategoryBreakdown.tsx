"use client";
import { ArrowUpRight, ChevronUp, Layers } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { CategoryShareItem } from "@/lib/api";

interface CategoryBreakdownProps {
  shares: CategoryShareItem[];
  expanded: boolean;
  onToggle: () => void;
  formatVnd: (amount: number) => string;
  dict: ReturnType<typeof getDictionary>["analytics"];
}

const TOP_COUNT = 5;

// CategoryShareList shows the top categories by revenue with a toggle for the full table.
export function CategoryShareList({ shares, expanded, onToggle, formatVnd, dict }: CategoryBreakdownProps) {
  return (
    <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-6">
      <div className="mb-1 flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Layers className="h-4 w-4 text-sky-600" />
          <span>{dict.categoryDistribution}</span>
        </h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 text-[11px] font-bold text-sky-700 hover:text-sky-800"
        >
          <span>{expanded ? dict.hideCategoryDetail : dict.viewCategoryDetail}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
        </button>
      </div>
      <p className="mb-5 text-xs text-slate-500">{dict.topSellingParts}</p>
      {shares.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400">{dict.chartEmpty}</div>
      ) : (
        <ul className="space-y-4" data-testid="category-list">
          {shares.slice(0, TOP_COUNT).map((cat) => (
            <li key={cat.categoryId || cat.name} data-testid="category-row" className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="min-w-0 truncate font-bold text-slate-800" title={cat.name}>
                  {cat.name}
                </span>
                <span className="shrink-0 font-mono text-[11px] font-bold text-slate-600">
                  {cat.percentage}% · {formatVnd(cat.revenue)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-sky-600"
                  style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// CategoryDetailTable lists every category inline so no popup is needed.
export function CategoryDetailTable({ shares, formatVnd, dict }: Omit<CategoryBreakdownProps, "expanded" | "onToggle">) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white" data-testid="category-detail">
      <div className="border-b border-slate-100 p-5">
        <h3 className="text-sm font-bold text-slate-900">{dict.categoryDetailTitle}</h3>
        <p className="mt-0.5 text-xs text-slate-500">{dict.categoryDetailSubtitle}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">{dict.categoryCode}</th>
              <th className="px-4 py-3">{dict.categoryName}</th>
              <th className="px-4 py-3 text-right">{dict.categoryOrders}</th>
              <th className="px-4 py-3 text-right">{dict.categoryItemsSold}</th>
              <th className="px-4 py-3 text-right">{dict.categoryShare}</th>
              <th className="px-4 py-3 text-right">{dict.categoryRevenue}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {shares.map((cat) => (
              <tr key={cat.categoryId || cat.name} data-testid="category-detail-row">
                <td className="px-4 py-3 font-mono font-bold text-sky-700">{cat.code || "—"}</td>
                <td className="max-w-[18rem] break-words px-4 py-3 font-bold text-slate-900" title={cat.name}>
                  {cat.name}
                </td>
                <td className="px-4 py-3 text-right font-mono">{cat.orderCount ?? 0}</td>
                <td className="px-4 py-3 text-right font-mono">{cat.itemsSold ?? 0}</td>
                <td className="px-4 py-3 text-right font-mono font-bold">{cat.percentage}%</td>
                <td className="px-4 py-3 text-right font-bold text-slate-900">{formatVnd(cat.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
