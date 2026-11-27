"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  LineChart,
  TrendingUp,
  Truck,
  ShieldCheck,
  Building2,
  ArrowUpRight,
  RefreshCw,
  ShoppingBag,
  Layers,
  Sparkles,
  X,
  MapPin,
  Phone,
  Car,
  CreditCard,
  Clock,
  FileText,
  ArrowRight,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminOverviewApi, AdminOverview, AdminOrder } from "@/lib/api";
import LoadingOverlay from "@/components/ui/LoadingOverlay";
import DateRangeFilter, {
  DateRangeValue,
  getDaysFromRange,
} from "@/components/ui/DateRangeFilter";

interface AnalyticsViewProps {
  dict: ReturnType<typeof getDictionary>;
  initialOverview?: AdminOverview | null;
  onNavigateToOrders?: () => void;
}

// AnalyticsView renders responsive revenue charts, B2B distributions, and operational KPIs.
export default function AnalyticsView({ dict, initialOverview, onNavigateToOrders }: AnalyticsViewProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(initialOverview || null);
  const [loading, setLoading] = useState(!initialOverview);
  const [selectedBar, setSelectedBar] = useState<number | null>(null);
  const [chartMode, setChartMode] = useState<"bar" | "area">("bar");
  const [dateRange, setDateRange] = useState<DateRangeValue>({ preset: "7D", from: "", to: "" });
  const selectedDays = getDaysFromRange(dateRange);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState<boolean>(false);

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + " đ";

  const loadOverview = (days = selectedDays) => {
    setLoading(true);
    adminOverviewApi
      .getOverview(days)
      .then((res) => {
        if (res) setOverview(res);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (initialOverview && selectedDays === 7) {
      setOverview(initialOverview);
      setLoading(false);
      return;
    }
    loadOverview(selectedDays);
  }, [selectedDays]);

  const handleDateRangeChange = (next: DateRangeValue) => {
    setDateRange(next);
    const nextDays = getDaysFromRange(next);
    if (nextDays !== selectedDays || next.preset === "CUSTOM") {
      loadOverview(nextDays);
    }
  };

  const chartData = overview?.revenueChart || [];
  const rawMax = Math.max(...chartData.map((c) => c.revenue), 1000000);

  // Compute clean Y-axis ceiling rounded to nearest 5M or 10M
  const calculateYCeiling = (val: number) => {
    if (val <= 5000000) return 5000000;
    if (val <= 10000000) return 10000000;
    if (val <= 20000000) return 20000000;
    if (val <= 50000000) return 50000000;
    return Math.ceil(val / 10000000) * 10000000;
  };

  const yCeiling = calculateYCeiling(rawMax);
  const totalRangeRevenue = chartData.reduce((acc, curr) => acc + curr.revenue, 0);
  const avgDailyRevenue = chartData.length > 0 ? Math.round(totalRangeRevenue / chartData.length) : 0;
  const peakIndex = chartData.reduce(
    (maxIdx, curr, idx, arr) => (curr.revenue > (arr[maxIdx]?.revenue || 0) ? idx : maxIdx),
    0
  );

  const formatYAxis = (num: number) => {
    if (num === 0) return "0 ₫";
    if (num >= 1000000) return (num / 1000000).toFixed(num % 1000000 === 0 ? 0 : 1) + " tr";
    if (num >= 1000) return (num / 1000).toFixed(0) + " k";
    return String(num);
  };

  const shouldShowDateLabel = (idx: number, days: number, total: number) => {
    if (days <= 7) return true;
    if (days <= 14) return idx % 2 === 0 || idx === total - 1;
    return idx === 0 || idx % 5 === 0 || idx === total - 1;
  };

  // Pre-calculate SVG coordinates for Area Spline Curve
  const svgWidth = 640;
  const svgHeight = 190;
  const padX = 24;
  const padY = 20;
  const plotW = svgWidth - padX * 2;
  const plotH = svgHeight - padY * 2;

  const splinePoints = chartData.map((d, i) => {
    const x = padX + (i / Math.max(chartData.length - 1, 1)) * plotW;
    const y = padY + (1 - d.revenue / yCeiling) * plotH;
    return { x, y, ...d };
  });

  const generateSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return "";
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpX = p0.x + (p1.x - p0.x) / 2;
      d += ` C ${cpX} ${p0.y}, ${cpX} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const curveD = generateSmoothPath(splinePoints);
  const areaD =
    splinePoints.length > 0
      ? `${curveD} L ${splinePoints[splinePoints.length - 1].x} ${svgHeight - padY} L ${splinePoints[0].x} ${svgHeight - padY} Z`
      : "";

  return (
    <div className="space-y-6">
      {/* Title & Refresh Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">
            {dict.analytics.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{dict.analytics.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => loadOverview(selectedDays)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition shadow-xs cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{dict.analytics.refresh}</span>
        </button>
      </div>

      {/* Asymmetric Operational KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Revenue (Primary Anchor KPI) */}
        <div className="col-span-2 bg-white p-5 rounded-xl border border-slate-200 border-t-4 border-t-sky-600 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {dict.analytics.revenueTotal}
            </span>
            <div className="p-2 rounded-xl bg-sky-50 text-sky-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 tracking-tight">
            {formatVnd(overview?.totalRevenue || 0)}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-bold mt-1">
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>
              {overview?.totalOrdersCount || 0} {dict.analytics.ordersCountSuffix}
            </span>
          </div>
        </div>

        {/* B2B Revenue Share */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-sky-600 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {dict.analytics.revenueB2B}
            </span>
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-sky-600 tracking-tight">
            {(overview?.revenueB2BPercent || 72.4).toFixed(1)}%
          </div>
          <span className="text-[11px] text-slate-500 font-medium block mt-1">
            {dict.analytics.b2bShareNotice}
          </span>
        </div>

        {/* 2H Dispatch On-time Rate */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-emerald-600 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {dict.analytics.onTimeRate}
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-600 tracking-tight">
            {(overview?.onTimeDeliveryRate || 98.6).toFixed(1)}%
          </div>
          <span className="text-[11px] text-emerald-700 font-medium block mt-1">
            {dict.analytics.deliverySpeedNotice}
          </span>
        </div>

        {/* Fitment Accuracy */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 border-l-4 border-l-amber-500 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {dict.analytics.fitmentAccuracy}
            </span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-800 tracking-tight">
            {(overview?.fitmentAccuracy || 99.8).toFixed(1)}%
          </div>
          <span className="text-[11px] text-slate-500 font-medium block mt-1">
            {dict.analytics.fitmentAccuracyNotice}
          </span>
        </div>
      </div>

      {/* Revenue Dynamic Chart & Category Breakdown Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Dynamic Multi-day Revenue Enterprise Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            {/* Header with Switchers and Range Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-sky-600" />
                  <span>
                    {dict.analytics.chartTitleDays.replace("{days}", String(selectedDays))}
                  </span>
                </h3>
                <span className="text-xs text-slate-500">{dict.analytics.chartSubtitle}</span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Custom & Preset Date Range Selector */}
                <DateRangeFilter
                  value={dateRange}
                  onChange={handleDateRangeChange}
                  labels={dict.filters}
                  hideAll
                />

                {/* Chart Mode Toggle */}
                <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setChartMode("bar")}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg flex items-center gap-1.5 transition ${
                      chartMode === "bar"
                        ? "bg-white text-sky-700 shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span>{dict.analytics.chartBarMode}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("area")}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg flex items-center gap-1.5 transition ${
                      chartMode === "area"
                        ? "bg-white text-sky-700 shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <LineChart className="h-3.5 w-3.5" />
                    <span>{dict.analytics.chartAreaMode}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Micro KPI highlights header bar */}
            <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50/80 rounded-xl border border-slate-100 mb-6">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  {dict.analytics.totalRangePrefix.replace("{days}", String(selectedDays))}
                </span>
                <span className="text-sm font-black text-slate-900">
                  {formatVnd(totalRangeRevenue)}
                </span>
              </div>
              <div className="border-x border-slate-200/60 px-3">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  {dict.analytics.chartAvgDaily}
                </span>
                <span className="text-sm font-black text-sky-700">
                  {formatVnd(avgDailyRevenue)}
                </span>
              </div>
              <div className="pl-1">
                <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                  {dict.analytics.chartPeakRevenue}
                </span>
                <span className="text-sm font-black text-emerald-700 truncate block">
                  {chartData[peakIndex]?.date || "—"}: {formatVnd(chartData[peakIndex]?.revenue || 0)}
                </span>
              </div>
            </div>

            {/* Main Interactive Chart Canvas with Y-Axis and Dashed Gridlines */}
            <div className="relative h-64 w-full flex">
              {/* Y-Axis scale labels */}
              <div className="w-14 shrink-0 flex flex-col justify-between py-2 pr-2 text-right text-[10px] font-mono text-slate-400 select-none">
                <span>{formatYAxis(yCeiling)}</span>
                <span>{formatYAxis(yCeiling * 0.75)}</span>
                <span>{formatYAxis(yCeiling * 0.5)}</span>
                <span>{formatYAxis(yCeiling * 0.25)}</span>
                <span>{formatYAxis(0)}</span>
              </div>

              {/* Chart Plot Area */}
              <div className="relative flex-1 h-full">
                {/* Horizontal Dashed Gridlines */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none py-2">
                  <div className="border-b border-dashed border-slate-200/70 w-full" />
                  <div className="border-b border-dashed border-slate-200/70 w-full" />
                  <div className="border-b border-dashed border-slate-200/70 w-full" />
                  <div className="border-b border-dashed border-slate-200/70 w-full" />
                  <div className="border-b border-slate-300 w-full" />
                </div>

                {chartData.length > 0 ? (
                  chartMode === "bar" ? (
                    /* Mode 1: Sleek Adaptive Bar Chart */
                    <div className="absolute inset-0 flex items-end justify-between px-1 pb-2 pt-2">
                      {chartData.map((c, idx) => {
                        const heightPct = Math.max(Math.round((c.revenue / yCeiling) * 100), 2);
                        const isHovered = selectedBar === idx;
                        const isPeak = idx === peakIndex && c.revenue > 0;

                        return (
                          <div
                            key={c.date || idx}
                            className="relative flex-1 h-full flex flex-col items-center justify-end group cursor-pointer"
                            onMouseEnter={() => setSelectedBar(idx)}
                            onMouseLeave={() => setSelectedBar(null)}
                          >
                            {/* Hover spotlight beam */}
                            <div
                              className={`absolute inset-y-0 w-full rounded-xl transition-colors pointer-events-none ${
                                isHovered ? "bg-sky-50/70" : "bg-transparent group-hover:bg-slate-50/40"
                              }`}
                            />

                            {/* Floating Glassmorphism Tooltip */}
                            {isHovered && (
                              <div className="absolute -top-12 z-30 bg-slate-900/95 text-white backdrop-blur-md px-3 py-1.5 rounded-xl shadow-xl border border-slate-800 text-center pointer-events-none whitespace-nowrap animate-in fade-in zoom-in-95 duration-150">
                                <span className="text-[10px] text-slate-400 block font-medium">
                                  {c.date}
                                </span>
                                <span className="text-xs font-black text-sky-400">
                                  {formatVnd(c.revenue)}
                                </span>
                                <span className="text-[10px] text-slate-300 block font-mono">
                                  {c.orderCount} {dict.analytics.chartOrdersSuffix}
                                </span>
                              </div>
                            )}

                            {/* Peak Day Badge */}
                            {isPeak && !isHovered && selectedDays <= 14 && (
                              <div className="absolute top-1 z-10 flex items-center gap-0.5 bg-sky-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-xs">
                                <Sparkles className="h-2.5 w-2.5" />
                                <span>{dict.analytics.chartPeakDay}</span>
                              </div>
                            )}

                            {/* Modern Slim Bar Container with proper height */}
                            <div className="w-full flex-1 h-[190px] max-h-[190px] flex flex-col justify-end items-center z-10 pb-0.5">
                              <div
                                style={{ height: `${Math.max(heightPct, 2)}%` }}
                                className={`w-full transition-all duration-300 shadow-xs ${
                                  selectedDays === 7
                                    ? "max-w-[32px] rounded-t-lg"
                                    : selectedDays === 14
                                    ? "max-w-[18px] rounded-t-md"
                                    : "max-w-[12px] rounded-t-sm"
                                } ${
                                  isPeak
                                    ? "bg-gradient-to-t from-sky-700 via-sky-600 to-sky-400 ring-2 ring-sky-300/40"
                                    : isHovered
                                    ? "bg-gradient-to-t from-sky-600 to-sky-400 brightness-110 shadow-md"
                                    : c.revenue > 0
                                    ? "bg-gradient-to-t from-slate-700 to-sky-600"
                                    : "bg-slate-200"
                                }`}
                              />
                            </div>

                            {/* Date Label with smart thinning for 14/30 days */}
                            <div className="h-6 flex items-center justify-center mt-1 z-10">
                              {shouldShowDateLabel(idx, selectedDays, chartData.length) ? (
                                <span
                                  className={`text-[10px] sm:text-[11px] font-mono transition-colors ${
                                    isHovered
                                      ? "font-black text-sky-600"
                                      : isPeak
                                      ? "font-bold text-slate-800"
                                      : "text-slate-500 font-medium"
                                  }`}
                                >
                                  {c.date}
                                </span>
                              ) : (
                                <span className="w-1 h-1 rounded-full bg-slate-300" />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Mode 2: Vercel / Linear-style Smooth Area Curve */
                    <div className="absolute inset-0 pt-2 pb-2">
                      <svg
                        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                        preserveAspectRatio="none"
                        className="w-full h-full overflow-visible"
                      >
                        <defs>
                          <linearGradient id="revenueAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.25" />
                            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>

                        {/* Area gradient under spline */}
                        <path d={areaD} fill="url(#revenueAreaGrad)" />

                        {/* Spline curve stroke */}
                        <path
                          d={curveD}
                          fill="none"
                          stroke="#0284c7"
                          strokeWidth="2.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />

                        {/* Interactive Data Nodes */}
                        {splinePoints.map((p, idx) => {
                          const isHovered = selectedBar === idx;
                          return (
                            <g
                              key={p.date || idx}
                              className="cursor-pointer"
                              onMouseEnter={() => setSelectedBar(idx)}
                              onMouseLeave={() => setSelectedBar(null)}
                            >
                              {/* Vertical dashed guide line on hover */}
                              {isHovered && (
                                <line
                                  x1={p.x}
                                  y1={padY}
                                  x2={p.x}
                                  y2={svgHeight - padY}
                                  stroke="#0284c7"
                                  strokeWidth="1.5"
                                  strokeDasharray="3 3"
                                />
                              )}

                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={isHovered ? 6 : selectedDays <= 14 ? 4 : 2.5}
                                fill={isHovered ? "#0284c7" : "#ffffff"}
                                stroke="#0284c7"
                                strokeWidth={isHovered ? 3 : selectedDays <= 14 ? 2 : 1.5}
                                className="transition-all duration-200"
                              />
                            </g>
                          );
                        })}
                      </svg>

                      {/* Tooltip for Area mode */}
                      {selectedBar !== null && splinePoints[selectedBar] && (
                        <div
                          className="absolute z-30 bg-slate-900/95 text-white backdrop-blur-md px-3 py-1.5 rounded-xl shadow-xl border border-slate-800 text-center pointer-events-none whitespace-nowrap"
                          style={{
                            left: `${(splinePoints[selectedBar].x / svgWidth) * 100}%`,
                            top: `${Math.max((splinePoints[selectedBar].y / svgHeight) * 100 - 30, 0)}%`,
                            transform: "translate(-50%, -100%)",
                          }}
                        >
                          <span className="text-[10px] text-slate-400 block font-medium">
                            {splinePoints[selectedBar].date}
                          </span>
                          <span className="text-xs font-black text-sky-400">
                            {formatVnd(splinePoints[selectedBar].revenue)}
                          </span>
                          <span className="text-[10px] text-slate-300 block font-mono">
                            {splinePoints[selectedBar].orderCount} {dict.analytics.chartOrdersSuffix}
                          </span>
                        </div>
                      )}

                      {/* Date Axis under SVG Area */}
                      <div className="absolute inset-x-0 -bottom-5 flex justify-between px-6 text-[10px] sm:text-[11px] font-mono text-slate-500 font-medium">
                        {chartData.map((d, idx) => {
                          if (!shouldShowDateLabel(idx, selectedDays, chartData.length))
                            return null;
                          return (
                            <span
                              key={d.date || idx}
                              className={`cursor-pointer ${
                                selectedBar === idx ? "text-sky-600 font-black" : ""
                              }`}
                              onMouseEnter={() => setSelectedBar(idx)}
                              onMouseLeave={() => setSelectedBar(null)}
                            >
                              {d.date}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    {dict.analytics.chartEmpty}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-7 text-[11px] text-slate-500 border-t border-slate-100 mt-2">
            <span>{dict.analytics.chartScaleNotice}</span>
            <span className="font-bold text-slate-700">
              {dict.analytics.chartPeakRevenue}: {formatVnd(chartData[peakIndex]?.revenue || 0)}
            </span>
          </div>
        </div>

        {/* Category Sales Distribution */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2 mb-1">
              <h3 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-600" />
                <span>{dict.analytics.categoryDistribution}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCategoryModal(true)}
                className="text-[11px] font-bold text-sky-600 hover:text-sky-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>{dict.analytics.viewCategoryDetail}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-5">{dict.analytics.topSellingParts}</p>

            <div className="space-y-4">
              {overview?.categoryShares && overview.categoryShares.length > 0 ? (
                overview.categoryShares.slice(0, 5).map((cat, idx) => (
                  <button
                    key={cat.name || idx}
                    type="button"
                    onClick={() => setShowCategoryModal(true)}
                    className="w-full text-left space-y-1.5 hover:bg-slate-50 p-1.5 -mx-1.5 rounded-xl transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 truncate pr-2">{cat.name}</span>
                      <span className="font-mono font-bold text-slate-600 text-[11px] shrink-0">
                        {cat.percentage}% ({formatVnd(cat.revenue)})
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          idx === 0
                            ? "bg-sky-600"
                            : idx === 1
                            ? "bg-blue-600"
                            : idx === 2
                            ? "bg-teal-600"
                            : "bg-slate-400"
                        }`}
                        style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                      />
                    </div>
                  </button>
                ))
              ) : (
                <div className="text-xs text-slate-400 py-6 text-center">
                  {dict.analytics.chartEmpty}
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 mt-4 text-[11px] text-slate-500">
            {dict.analytics.chartScaleNotice}
          </div>
        </div>
      </div>

      {/* Recent Orders Overview Stream */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-sky-600" />
              <span>{dict.analytics.recentTransactions}</span>
            </h3>
            <span className="text-xs text-slate-500">{dict.analytics.subtitle}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono font-bold text-slate-400">
              {overview?.recentOrders?.length || 0} {dict.analytics.ordersCountSuffix}
            </span>
            {onNavigateToOrders && (
              <button
                type="button"
                onClick={onNavigateToOrders}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-xs transition cursor-pointer"
              >
                <span>{dict.analytics.viewAllOrders}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">{dict.orders.orderCode}</th>
                <th className="py-3 px-4">{dict.orders.customer}</th>
                <th className="py-3 px-4">{dict.analytics.vinNote}</th>
                <th className="py-3 px-4">{dict.orders.total}</th>
                <th className="py-3 px-4">{dict.orders.payment}</th>
                <th className="py-3 px-4">{dict.orders.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {overview?.recentOrders && overview.recentOrders.length > 0 ? (
                overview.recentOrders.slice(0, 5).map((order) => (
                  <tr
                    key={order.orderCode}
                    onClick={() => setSelectedOrder(order)}
                    className="hover:bg-sky-50/40 transition cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-sky-700 underline decoration-sky-200 underline-offset-2">
                      {order.orderCode}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">{order.customerName}</span>
                      <span className="text-[10px] font-mono text-slate-400">{order.phone}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">
                      {order.vinNote || "—"}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {formatVnd(order.totalAmount)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-[10px] font-bold text-slate-600 px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                        {order.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                          order.status === "HOAN_THANH"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : order.status === "DANG_GIAO_2H"
                            ? "bg-sky-50 text-sky-700 border-sky-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {order.status === "HOAN_THANH"
                          ? dict.orders.completed
                          : order.status === "DANG_GIAO_2H"
                          ? dict.orders.dispatching
                          : dict.orders.processing}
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

      {/* Category Revenue Breakdown Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Layers className="h-5 w-5 text-sky-600" />
                  <span>{dict.analytics.categoryDetailTitle}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{dict.analytics.categoryDetailSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto my-4 rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">{dict.analytics.categoryCode}</th>
                    <th className="py-3 px-4">{dict.analytics.categoryName}</th>
                    <th className="py-3 px-4 text-center">{dict.analytics.categoryOrders}</th>
                    <th className="py-3 px-4 text-center">{dict.analytics.categoryItemsSold}</th>
                    <th className="py-3 px-4 text-right">{dict.analytics.categoryShare}</th>
                    <th className="py-3 px-4 text-right">{dict.analytics.categoryRevenue}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {overview?.categoryShares?.map((cat, idx) => (
                    <tr key={cat.categoryId || cat.name || idx} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-sky-700">
                        {cat.code || "—"}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">{cat.name}</td>
                      <td className="py-3 px-4 text-center font-mono">{cat.orderCount ?? 0}</td>
                      <td className="py-3 px-4 text-center font-mono">{cat.itemsSold ?? 0}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-sky-700">
                        {cat.percentage}%
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatVnd(cat.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
              >
                {dict.analytics.closeModal}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-base font-black text-slate-900">
                    {dict.analytics.orderDetailTitle}
                  </h3>
                  <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200">
                    #{selectedOrder.orderCode}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {dict.analytics.orderCreatedAt}:{" "}
                    {new Date(selectedOrder.createdAt).toLocaleString("vi-VN")}
                  </span>
                  {selectedOrder.updatedAt && (
                    <span>
                      {dict.analytics.orderUpdatedAt}:{" "}
                      {new Date(selectedOrder.updatedAt).toLocaleString("vi-VN")}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto my-4 space-y-4 pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    {dict.analytics.orderCustomer}
                  </span>
                  <p className="font-bold text-slate-900">{selectedOrder.customerName}</p>
                  <p className="text-slate-600 inline-flex items-center gap-1.5 font-mono">
                    <Phone className="h-3 w-3 text-slate-400" />
                    {selectedOrder.phone}
                  </p>
                  <p className="text-slate-600 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{selectedOrder.address}</span>
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      {dict.analytics.orderVehicleVin}
                    </span>
                    <p className="font-bold text-sky-700 flex items-start gap-1.5 mt-0.5">
                      <Car className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{selectedOrder.vinNote || "—"}</span>
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                    <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                      <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                      {selectedOrder.paymentMethod}
                    </span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                      {selectedOrder.status}
                    </span>
                  </div>
                </div>
              </div>

              {selectedOrder.vatInfo && Object.keys(selectedOrder.vatInfo).length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 text-xs">
                  <span className="font-bold text-amber-900 inline-flex items-center gap-1.5 mb-1">
                    <FileText className="h-3.5 w-3.5" />
                    {dict.analytics.orderVatInfo}
                  </span>
                  <pre className="text-[11px] font-mono text-amber-800 whitespace-pre-wrap">
                    {JSON.stringify(selectedOrder.vatInfo, null, 2)}
                  </pre>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {dict.analytics.orderItemsList} ({selectedOrder.items?.length || 0})
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-white text-slate-400 text-[10px] uppercase border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-4">{dict.fitment.table.oem}</th>
                      <th className="py-2.5 px-4">{dict.fitment.table.name}</th>
                      <th className="py-2.5 px-4 text-center">{dict.analytics.orderQty}</th>
                      <th className="py-2.5 px-4 text-right">{dict.analytics.orderUnitPrice}</th>
                      <th className="py-2.5 px-4 text-right">{dict.analytics.orderSubtotal}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedOrder.items?.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-4 font-mono font-bold text-sky-700">{it.oem}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{it.name}</td>
                        <td className="py-2.5 px-4 text-center font-mono">{it.quantity}</td>
                        <td className="py-2.5 px-4 text-right font-mono">{formatVnd(it.price)}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                          {formatVnd(it.price * it.quantity)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="bg-slate-50 px-4 py-3 border-t border-slate-200 flex items-center justify-between">
                  <span className="font-bold text-slate-600">{dict.orders.total}</span>
                  <span className="text-base font-black text-sky-700">
                    {formatVnd(selectedOrder.totalAmount)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {dict.analytics.closeModal}
              </button>
              {onNavigateToOrders && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrder(null);
                    onNavigateToOrders();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition cursor-pointer"
                >
                  <span>{dict.analytics.viewAllOrders}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
