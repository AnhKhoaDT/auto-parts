"use client";

import { ShopNotices } from "@/features/compliance/ShopCompliance";
import { complianceRequest, FeeState } from "@/features/compliance/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Clock,
  ExternalLink,
  Loader2,
  Package,
  Percent,
  RefreshCw,
  ShoppingBag,
  Tag,
  TrendingUp,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  formatVnd,
  sellerPortalApi,
  type SellerCoupon,
  type SellerOrder,
  type SellerOrderSummary,
  type SellerProduct,
  type SellerProfile,
} from "./sellerPortalApi";

interface SellerDashboardTabProps {
  dict: ReturnType<typeof getDictionary>;
}

const ORDER_STATUS_STYLES: Record<string, string> = {
  CHO_THANH_TOAN: "bg-amber-50 text-amber-800 border-amber-200",
  DANG_XU_LY: "bg-sky-50 text-sky-800 border-sky-200",
  DANG_GIAO_2H: "bg-blue-50 text-blue-800 border-blue-200",
  HOAN_THANH: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DA_HUY: "bg-rose-50 text-rose-800 border-rose-200",
};

function getOrderStatusLabel(
  dict: ReturnType<typeof getDictionary>,
  status: string
): string {
  const statuses = dict.chat.orderStatuses as Record<string, string>;
  return statuses[status] || status;
}

// SellerDashboardTab renders the merchant overview with live KPIs and recent orders.
export default function SellerDashboardTab({ dict }: SellerDashboardTabProps) {
  const t = dict.sellerPortal;
  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [summary, setSummary] = useState<SellerOrderSummary>({ total: 0, pending: 0, revenue: 0, commission: 0 });
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [coupons, setCoupons] = useState<SellerCoupon[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [chargedRate, setChargedRate] = useState<number | null>(null);
  useEffect(() => {
    complianceRequest<FeeState>("/seller/fee").then((fee) => setChargedRate(fee.current_rate)).catch(() => setChargedRate(null));
  }, []);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [meRes, ordersRes, productsRes, couponsRes, summaryRes] = await Promise.all([
        sellerPortalApi.getMe(),
        sellerPortalApi.listOrders({ limit: 5 }),
        sellerPortalApi.listProducts(),
        sellerPortalApi.listCoupons(),
        sellerPortalApi.orderSummary(),
      ]);
      setProfile(meRes);
      setOrders(ordersRes.items || []);
      setSummary(summaryRes);
      setProducts(productsRes.items || []);
      setCoupons(couponsRes.items || []);
    } catch (err) {
      setErrorMsg(err instanceof Error && err.message ? err.message : t.error);
    } finally {
      setIsLoading(false);
    }
  }, [t.error]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const metrics = useMemo(() => {
    const activeProducts = products.filter((product) => product.is_active).length;
    const activeCoupons = coupons.filter((coupon) => coupon.is_active).length;
    return {
      revenue: summary.revenue,
      commission: summary.commission,
      totalOrders: summary.total,
      pendingOrders: summary.pending,
      activeProducts,
      activeCoupons,
    };
  }, [summary, products, coupons]);

  const recentOrders = orders;

  if (isLoading) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
        <p className="text-sm font-medium">{t.loading}</p>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="flex min-h-[240px] flex-col items-center justify-center gap-4 rounded-xl border border-rose-200 bg-white p-8 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-900">{t.error}</p>
          {errorMsg && errorMsg !== t.error && (
            <p className="text-xs text-slate-500">{errorMsg}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" />
          {t.retry}
        </button>
      </div>
    );
  }

  const webBaseUrl = process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000";
  const publicShopUrl = `${webBaseUrl}/shop/${profile.slug}`;
  const commissionNote = t.dashboard.commissionRateNote.replace(
    "{rate}",
    String(chargedRate ?? profile.commission_rate)
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {profile.shop_name}
          </h1>
          <p className="text-sm text-slate-600">{t.dashboard.subtitle}</p>
          <ShopNotices />
          <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">
            <Percent className="h-3.5 w-3.5 text-amber-600" />
            <span>{commissionNote}</span>
          </div>
        </div>
        <a
          href={publicShopUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <span>{t.viewPublicShop}</span>
          <ExternalLink className="h-4 w-4 text-amber-400" />
        </a>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-900 bg-slate-900 p-5 text-white sm:col-span-2 lg:col-span-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-300">
              {t.dashboard.kpiRevenue}
            </span>
            <TrendingUp className="h-5 w-5 text-amber-400" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight sm:text-3xl">
            {formatVnd(metrics.revenue)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t.dashboard.kpiCommission}
            </span>
            <Percent className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
            {formatVnd(metrics.commission)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t.dashboard.kpiOrders}
            </span>
            <ShoppingBag className="h-5 w-5 text-slate-700" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
            {metrics.totalOrders}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {t.dashboard.kpiPending}
            </p>
            <p
              className={`mt-1 text-2xl font-bold tabular-nums ${
                metrics.pendingOrders > 0 ? "text-amber-600" : "text-slate-900"
              }`}
            >
              {metrics.pendingOrders}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {t.dashboard.kpiProducts}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {metrics.activeProducts}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Package className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {t.dashboard.kpiCoupons}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {metrics.activeCoupons}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Tag className="h-5 w-5" />
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            {t.dashboard.recentOrders}
          </h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {recentOrders.length} / {orders.length}
          </span>
        </div>

        {recentOrders.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            {t.dashboard.noOrders}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-5 py-3">{t.orders.colCode}</th>
                  <th className="px-5 py-3">{t.orders.colCustomer}</th>
                  <th className="px-5 py-3 text-right">{t.orders.colTotal}</th>
                  <th className="px-5 py-3 text-right">{t.orders.colCommission}</th>
                  <th className="px-5 py-3">{t.orders.colStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((order) => {
                  const statusClass =
                    ORDER_STATUS_STYLES[order.status] ||
                    "bg-slate-100 text-slate-700 border-slate-200";
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                        {order.order_code}
                      </td>
                      <td className="px-5 py-3.5 text-slate-800">
                        {order.customer_name}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatVnd(order.total_amount)}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums text-slate-600">
                        {formatVnd(order.commission_amount)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${statusClass}`}
                        >
                          {getOrderStatusLabel(dict, order.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
