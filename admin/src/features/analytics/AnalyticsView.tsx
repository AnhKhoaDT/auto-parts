"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Building2,
  LineChart,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Truck,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminOverviewApi, AdminOverview, AdminOrder } from "@/lib/api";
import LoadingOverlay from "@/components/ui/LoadingOverlay";
import DateRangeFilter, { DateRangeValue } from "@/components/ui/DateRangeFilter";
import RevenueChart from "./RevenueChart";
import { CategoryDetailTable, CategoryShareList } from "./CategoryBreakdown";
import OrderDrawer, { paymentLabel, statusLabel } from "./OrderDrawer";
import { resolveRangeSpan, spanLength, toChartPoints, vietnamToday } from "./chartMath";
import { useB2B } from "@/features/settings/useB2B";

interface AnalyticsViewProps {
  dict: ReturnType<typeof getDictionary>;
  initialOverview?: AdminOverview | null;
  onNavigateToOrders?: () => void;
}

const RECENT_LIMIT = 5;
const DEFAULT_DAYS = 7;
const NO_VALUE = "—";

function statusTone(status: string): string {
  if (status === "HOAN_THANH") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "DANG_GIAO_2H") return "bg-sky-50 text-sky-700 border-sky-200";
  if (status === "DA_HUY") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
}

// AnalyticsView renders the revenue chart, category shares and KPIs from /admin/overview.
export default function AnalyticsView({ dict, initialOverview, onNavigateToOrders }: AnalyticsViewProps) {
  const b2b = useB2B();
  const a = dict.analytics;
  const [loaded, setLoaded] = useState<{ days: number; data: AdminOverview } | null>(
    initialOverview ? { days: DEFAULT_DAYS, data: initialOverview } : null
  );
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [chartMode, setChartMode] = useState<"bar" | "area">("bar");
  const [dateRange, setDateRange] = useState<DateRangeValue>({ preset: "7D", from: "", to: "" });
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [showCategoryDetail, setShowCategoryDetail] = useState(false);
  const requestId = useRef(0);

  const today = vietnamToday();
  const span = useMemo(() => resolveRangeSpan(dateRange, today), [dateRange, today]);
  const overview = loaded?.data ?? null;

  const load = useCallback((days: number) => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadFailed(false);
    adminOverviewApi
      .getOverview(days)
      .then((res) => {
        if (id === requestId.current && res) setLoaded({ days, data: res });
      })
      .catch(() => {
        if (id === requestId.current) setLoadFailed(true);
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, []);

  useEffect(() => {
    load(span.fetchDays);
  }, [span.fetchDays, load]);

  const formatVnd = (amount: number) => `${new Intl.NumberFormat("vi-VN").format(amount)}${a.currencyUnit}`;
  const percent = (value: number | undefined) => (overview ? `${(value ?? 0).toFixed(1)}%` : NO_VALUE);

  const points = useMemo(
    () => (loaded && loaded.days === span.fetchDays ? toChartPoints(loaded.data.revenueChart ?? [], today, span) : []),
    [loaded, span, today]
  );
  const totalRangeRevenue = points.reduce((sum, p) => sum + p.revenue, 0);
  const avgDailyRevenue = points.length > 0 ? Math.round(totalRangeRevenue / points.length) : 0;
  const peakIndex = points.reduce((best, p, i, arr) => (p.revenue > arr[best].revenue ? i : best), 0);
  const peak = points.length > 0 && points[peakIndex].revenue > 0 ? points[peakIndex] : null;
  const recent = (overview?.recentOrders ?? []).slice(0, RECENT_LIMIT);
  const shares = overview?.categoryShares ?? [];

  const modeButton = (mode: "bar" | "area", label: string, Icon: typeof BarChart3) => (
    <button
      type="button"
      onClick={() => setChartMode(mode)}
      aria-pressed={chartMode === mode}
      className={`flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[11px] font-bold ${
        chartMode === mode ? "bg-white text-sky-700 shadow-xs" : "text-slate-500 hover:text-slate-900"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );

  const kpiLabel = "text-[11px] font-bold uppercase tracking-wider text-slate-400";
  const kpiCard = "relative rounded-lg border border-slate-200 bg-white p-5";

  return (
    <div className="relative space-y-6">
      <LoadingOverlay visible={loading && !loaded} label={a.refresh} />
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">{a.title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{a.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => load(span.fetchDays)}
          disabled={loading}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{a.refresh}</span>
        </button>
      </div>
      {loadFailed && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          <span>{a.loadError}</span>
          <button type="button" onClick={() => load(span.fetchDays)} className="cursor-pointer font-bold underline">
            {a.retry}
          </button>
        </div>
      )}
      <div className={`grid grid-cols-2 gap-4 ${b2b ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        <div className={`${kpiCard} col-span-2`}>
          <div className="mb-2 flex items-center justify-between">
            <span className={kpiLabel}>{a.revenueTotal}</span>
            <TrendingUp className="h-4 w-4 text-sky-600" />
          </div>
          <div data-testid="kpi-revenue" className="text-2xl font-bold tracking-tight text-slate-900">
            {overview ? formatVnd(overview.totalRevenue) : NO_VALUE}
          </div>
          <span data-testid="kpi-revenue-orders" className="mt-1 block text-[11px] font-medium text-slate-500">
            {overview ? `${overview.completedOrdersCount} ${a.activeOrdersSuffix}` : NO_VALUE} · {a.revenueTotalNote}
          </span>
        </div>
        {b2b && (
          <div className={kpiCard}>
            <div className="mb-2 flex items-center justify-between">
              <span className={kpiLabel}>{a.revenueB2B}</span>
              <Building2 className="h-4 w-4 text-sky-600" />
            </div>
            <div data-testid="kpi-b2b" className="text-2xl font-bold tracking-tight text-slate-900">
              {percent(overview?.revenueB2BPercent)}
            </div>
            <span className="mt-1 block text-[11px] font-medium text-slate-500">{a.b2bShareNotice}</span>
          </div>
        )}
        <div className={kpiCard}>
          <div className="mb-2 flex items-center justify-between">
            <span className={kpiLabel}>{a.onTimeRate}</span>
            <Truck className="h-4 w-4 text-emerald-600" />
          </div>
          <div data-testid="kpi-ontime" className="text-2xl font-bold tracking-tight text-slate-900">
            {percent(overview?.onTimeDeliveryRate)}
          </div>
          <span className="mt-1 block text-[11px] font-medium text-slate-500">{a.deliverySpeedNotice}</span>
        </div>
        <div className={kpiCard}>
          <div className="mb-2 flex items-center justify-between">
            <span className={kpiLabel}>{a.fitmentAccuracy}</span>
            <ShieldCheck className="h-4 w-4 text-amber-600" />
          </div>
          <div data-testid="kpi-fitment" className="text-2xl font-bold tracking-tight text-slate-900">
            {percent(overview?.fitmentAccuracy)}
          </div>
          <span className="mt-1 block text-[11px] font-medium text-slate-500">{a.fitmentAccuracyNotice}</span>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="relative rounded-lg border border-slate-200 bg-white p-6 xl:col-span-2">
          <LoadingOverlay visible={loading && Boolean(loaded)} label={a.refresh} />
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900" data-testid="chart-title">
                {a.chartTitleDays.replace("{days}", String(spanLength(span)))}
              </h3>
              <span className="text-xs text-slate-500">{a.chartSubtitle}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} hideAll />
              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                {modeButton("bar", a.chartBarMode, BarChart3)}
                {modeButton("area", a.chartAreaMode, LineChart)}
              </div>
            </div>
          </div>
          {span.clamped && <p className="mb-3 text-[11px] text-amber-700">{a.rangeClamped}</p>}
          <div className="mb-6 grid grid-cols-1 gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 sm:grid-cols-3 sm:gap-2">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {a.totalRangePrefix.replace("{days}", String(spanLength(span)))}
              </span>
              <span data-testid="range-total" className="text-sm font-bold text-slate-900">{formatVnd(totalRangeRevenue)}</span>
            </div>
            <div className="sm:border-x sm:border-slate-200 sm:px-3">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{a.chartAvgDaily}</span>
              <span data-testid="range-avg" className="text-sm font-bold text-slate-900">{formatVnd(avgDailyRevenue)}</span>
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{a.chartPeakRevenue}</span>
              <span data-testid="range-peak" className="block truncate text-sm font-bold text-slate-900">
                {peak ? `${peak.date}: ${formatVnd(peak.revenue)}` : NO_VALUE}
              </span>
            </div>
          </div>
          <RevenueChart points={points} mode={chartMode} peakIndex={peakIndex} formatVnd={formatVnd} dict={a} />
          <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500">{a.chartScaleNotice}</p>
        </div>
        <CategoryShareList
          shares={shares}
          expanded={showCategoryDetail}
          onToggle={() => setShowCategoryDetail((v) => !v)}
          formatVnd={formatVnd}
          dict={a}
        />
      </div>
      {showCategoryDetail && shares.length > 0 && <CategoryDetailTable shares={shares} formatVnd={formatVnd} dict={a} />}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShoppingBag className="h-4 w-4 text-sky-600" />
            <span>{a.recentTransactions}</span>
          </h3>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold text-slate-400" data-testid="recent-count">
              {a.recentCount.replace("{count}", String(recent.length))}
            </span>
            {onNavigateToOrders && (
              <button
                type="button"
                onClick={onNavigateToOrders}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-sky-50 px-3 text-xs font-bold text-sky-700 hover:bg-sky-100"
              >
                <span>{a.viewAllOrders}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">{dict.orders.orderCode}</th>
                <th className="px-4 py-3">{dict.orders.customer}</th>
                <th className="px-4 py-3">{a.vinNote}</th>
                <th className="px-4 py-3 text-right">{dict.orders.total}</th>
                <th className="px-4 py-3">{dict.orders.payment}</th>
                <th className="px-4 py-3">{dict.orders.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {recent.length > 0 ? (
                recent.map((order) => (
                  <tr
                    key={order.orderCode}
                    data-testid="recent-row"
                    tabIndex={0}
                    onClick={() => setSelectedOrder(order)}
                    onKeyDown={(e) => e.key === "Enter" && setSelectedOrder(order)}
                    className="cursor-pointer hover:bg-sky-50/50"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-sky-700">{order.orderCode}</td>
                    <td className="max-w-[16rem] px-4 py-3">
                      <span className="block break-words font-bold text-slate-900" title={order.customerName}>{order.customerName}</span>
                      <span className="font-mono text-[10px] text-slate-400">{order.phone}</span>
                    </td>
                    <td className="max-w-[14rem] break-words px-4 py-3 text-[11px] text-slate-500" title={order.vinNote}>
                      {order.vinNote || NO_VALUE}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">{formatVnd(order.totalAmount)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {paymentLabel(order.paymentMethod, dict.orders)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusTone(order.status)}`}>
                        {statusLabel(order.status, dict.orders)}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    {dict.orders.empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {selectedOrder && (
        <OrderDrawer
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onNavigateToOrders={onNavigateToOrders}
          formatVnd={formatVnd}
          dict={dict}
        />
      )}
    </div>
  );
}
