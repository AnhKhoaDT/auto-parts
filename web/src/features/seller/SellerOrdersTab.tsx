"use client";

import { useState } from "react";
import { ClipboardList, Loader2, RefreshCw } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { formatDate } from "@/lib/formatDate";
import type { SellerOrder } from "@/lib/sellerApi";
import {
  formatVnd,
  ORDER_FILTER_STATUSES,
  ORDER_STATUS_BADGE_CLASS,
  ORDER_TRANSITIONS,
} from "@/features/seller/sellerFormat";

interface SellerOrdersTabProps {
  orders: SellerOrder[];
  loading: boolean;
  statusFilter: string;
  onFilterChange: (status: string) => void;
  onRefresh: () => void;
  onTransition: (code: string, nextStatus: string) => Promise<void>;
}

// SellerOrdersTab lists seller sub-orders with status filtering and transition actions.
export default function SellerOrdersTab({
  orders,
  loading,
  statusFilter,
  onFilterChange,
  onRefresh,
  onTransition,
}: SellerOrdersTabProps) {
  const dict = getDictionary("vi");
  const t = dict.seller;
  const p = t.portal;

  const [updatingCode, setUpdatingCode] = useState<string | null>(null);

  const handleTransition = async (code: string, nextStatus: string) => {
    setUpdatingCode(`${code}:${nextStatus}`);
    try {
      await onTransition(code, nextStatus);
    } finally {
      setUpdatingCode(null);
    }
  };

  const orderStatusLabel = (status: string) =>
    t.orderStatus[status as keyof typeof t.orderStatus] || status;

  const transitionLabel = (status: string) =>
    p.transitionTo[status as keyof typeof p.transitionTo] || status;

  return (
    <section aria-label={p.tabOrders} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {ORDER_FILTER_STATUSES.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                aria-pressed={active}
                onClick={() => onFilterChange(st)}
                className={`inline-flex min-h-[44px] shrink-0 items-center rounded-lg border px-3.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {orderStatusLabel(st)}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {p.refreshBtn}
        </button>
      </div>

      <p className="text-sm font-medium text-slate-600 tabular-nums">
        {p.ordersCount.replace("{count}", String(orders.length))}
      </p>

      {loading && orders.length === 0 ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-slate-500" />
          {t.common.loading}
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <ClipboardList className="mb-3 h-10 w-10 text-slate-400" />
          <p className="text-sm font-semibold text-slate-800">{p.emptyOrders}</p>
          <p className="mt-1 text-xs text-slate-500">{p.noOrdersHint}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">{p.colOrderCode}</th>
                <th className="px-4 py-3">{p.colCustomer}</th>
                <th className="px-4 py-3 text-right">{p.colTotal}</th>
                <th className="px-4 py-3 text-right">{p.colCommission}</th>
                <th className="px-4 py-3">{p.colPayment}</th>
                <th className="px-4 py-3">{p.colStatus}</th>
                <th className="px-4 py-3">{p.colDate}</th>
                <th className="px-4 py-3 text-right">{p.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((order) => {
                const nextStatuses = ORDER_TRANSITIONS[order.status.toUpperCase()] || [];
                const badgeClass =
                  ORDER_STATUS_BADGE_CLASS[order.status.toUpperCase()] ||
                  "bg-slate-100 text-slate-700 border-slate-300";

                return (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                      {order.order_code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{order.customer_name}</div>
                      <div className="text-xs text-slate-500">{order.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <div className="font-semibold text-slate-900">
                        {formatVnd(order.total_amount)}
                      </div>
                      <div className="text-xs text-slate-500">
                        {p.shippingFeeLabel}: {formatVnd(order.shipping_fee)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                      {formatVnd(order.commission_amount)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {order.payment_method}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {orderStatusLabel(order.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {formatDate(order.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {nextStatuses.map((next) => {
                          const busy = updatingCode === `${order.order_code}:${next}`;
                          const isCancel = next === "DA_HUY";
                          return (
                            <button
                              key={next}
                              type="button"
                              disabled={Boolean(updatingCode)}
                              onClick={() => handleTransition(order.order_code, next)}
                              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                                isCancel
                                  ? "border-red-200 bg-white text-red-700 hover:bg-red-50"
                                  : "border-slate-900 bg-slate-900 text-white hover:bg-slate-800"
                              }`}
                            >
                              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              {transitionLabel(next)}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
