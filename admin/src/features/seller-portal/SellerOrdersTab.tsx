"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  PackageCheck,
  Phone,
  RefreshCw,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";
import { formatVnd, sellerPortalApi, type SellerOrder } from "./sellerPortalApi";

type Dict = ReturnType<typeof getDictionary>;

const STATUS_FILTERS = [
  "ALL",
  "CHO_THANH_TOAN",
  "DANG_XU_LY",
  "DANG_GIAO_2H",
  "HOAN_THANH",
  "DA_HUY",
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number];

const STATUS_BADGE_STYLES: Record<string, string> = {
  CHO_THANH_TOAN: "bg-amber-50 text-amber-800 border-amber-200",
  DANG_XU_LY: "bg-sky-50 text-sky-800 border-sky-200",
  DANG_GIAO_2H: "bg-slate-100 text-slate-800 border-slate-300",
  HOAN_THANH: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DA_HUY: "bg-rose-50 text-rose-700 border-rose-200",
};

interface OrderAction {
  nextStatus: string;
  label: string;
  primary: boolean;
  icon: "process" | "ship" | "complete" | "cancel";
}

function getStatusLabel(status: string, dict: Dict): string {
  const od = dict.sellerPortal.orders;
  const chatStatuses = dict.chat.orderStatuses;
  switch (status) {
    case "ALL":
      return od.filterAll;
    case "CHO_THANH_TOAN":
      return chatStatuses.CHO_THANH_TOAN;
    case "DANG_XU_LY":
      return chatStatuses.DANG_XU_LY;
    case "DANG_GIAO_2H":
      return chatStatuses.DANG_GIAO_2H;
    case "HOAN_THANH":
      return chatStatuses.HOAN_THANH;
    case "DA_HUY":
      return chatStatuses.DA_HUY;
    default:
      return status;
  }
}

function getTransitions(status: string, dict: Dict): OrderAction[] {
  const od = dict.sellerPortal.orders;
  if (status === "CHO_THANH_TOAN") {
    return [
      { nextStatus: "DANG_XU_LY", label: od.btnProcess, primary: true, icon: "process" },
      { nextStatus: "DA_HUY", label: od.btnCancel, primary: false, icon: "cancel" },
    ];
  }
  if (status === "DANG_XU_LY") {
    return [
      { nextStatus: "DANG_GIAO_2H", label: od.btnShip, primary: true, icon: "ship" },
      { nextStatus: "DA_HUY", label: od.btnCancel, primary: false, icon: "cancel" },
    ];
  }
  if (status === "DANG_GIAO_2H") {
    return [
      { nextStatus: "HOAN_THANH", label: od.btnComplete, primary: true, icon: "complete" },
      { nextStatus: "DA_HUY", label: od.btnCancel, primary: false, icon: "cancel" },
    ];
  }
  return [];
}

function ActionIcon({ kind }: { kind: OrderAction["icon"] }) {
  if (kind === "process") return <PackageCheck className="h-3.5 w-3.5 shrink-0" />;
  if (kind === "ship") return <Truck className="h-3.5 w-3.5 shrink-0" />;
  if (kind === "complete") return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />;
  return <XCircle className="h-3.5 w-3.5 shrink-0" />;
}

function StatusBadge({ status, dict }: { status: string; dict: Dict }) {
  const style = STATUS_BADGE_STYLES[status] ?? "bg-slate-50 text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap ${style}`}>
      {getStatusLabel(status, dict)}
    </span>
  );
}

function OrderActionButtons({
  order,
  dict,
  isUpdating,
  onTransition,
  mobile = false,
}: {
  order: SellerOrder;
  dict: Dict;
  isUpdating: boolean;
  onTransition: (orderCode: string, nextStatus: string) => void;
  mobile?: boolean;
}) {
  const actions = getTransitions(order.status, dict);
  if (actions.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${mobile ? "w-full" : "justify-end"}`}>
      {actions.map((action) => (
        <button
          key={action.nextStatus}
          type="button"
          disabled={isUpdating}
          onClick={() => onTransition(order.order_code, action.nextStatus)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            mobile ? "flex-1 min-h-[44px]" : "min-h-[34px]"
          } ${
            action.primary
              ? "bg-amber-500 text-slate-950 hover:bg-amber-600"
              : "bg-white text-rose-700 border border-rose-200 hover:bg-rose-50"
          }`}
        >
          {isUpdating ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
          ) : (
            <ActionIcon kind={action.icon} />
          )}
          <span>{action.label}</span>
        </button>
      ))}
    </div>
  );
}

// SellerOrdersTab lists shop orders with status filters and valid fulfillment transitions.
export default function SellerOrdersTab({ dict }: { dict: Dict }) {
  const od = dict.sellerPortal.orders;
  const sp = dict.sellerPortal;

  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);

  const loadOrders = useCallback(
    async (filter: StatusFilter) => {
      setLoading(true);
      setError(null);
      try {
        const res = await sellerPortalApi.listOrders(filter);
        setOrders(res.items ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : sp.error);
      } finally {
        setLoading(false);
      }
    },
    [sp.error]
  );

  useEffect(() => {
    void loadOrders(statusFilter);
  }, [statusFilter, loadOrders]);

  const handleTransition = async (orderCode: string, nextStatus: string) => {
    setUpdatingCode(orderCode);
    try {
      const updated = await sellerPortalApi.updateOrderStatus(orderCode, nextStatus);
      // Drop row from filtered view immediately when its new status leaves the active tab.
      setOrders((prev) =>
        statusFilter !== "ALL" && updated.status !== statusFilter
          ? prev.filter((item) => item.order_code !== orderCode)
          : prev.map((item) => (item.order_code === orderCode ? updated : item))
      );
      toast.success(od.updatedOk);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : sp.error);
    } finally {
      setUpdatingCode(null);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">{od.title}</h2>
        <button
          type="button"
          onClick={() => void loadOrders(statusFilter)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{sp.retry}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 pb-1">
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              onClick={() => setStatusFilter(filter)}
              className={`shrink-0 rounded-md border px-3.5 py-2 text-xs font-semibold transition cursor-pointer min-h-[38px] ${
                active
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:border-amber-400 hover:text-slate-900"
              }`}
            >
              {getStatusLabel(filter, dict)}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white py-16 text-slate-500 gap-2.5">
          <RefreshCw className="h-5 w-5 animate-spin text-amber-500" />
          <p className="text-sm font-medium">{sp.loading}</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-rose-200 bg-white px-6 py-12 text-center gap-3">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm font-medium text-slate-800">{error}</p>
          <button
            type="button"
            onClick={() => void loadOrders(statusFilter)}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{sp.retry}</span>
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white py-16 text-slate-500 gap-2.5">
          <ShoppingBag className="h-6 w-6 text-slate-400" />
          <p className="text-sm font-medium">{od.empty}</p>
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th className="px-4 py-3">{od.colCode}</th>
                  <th className="px-4 py-3">{od.colCustomer}</th>
                  <th className="px-4 py-3 text-right">{od.colTotal}</th>
                  <th className="px-4 py-3 text-right">{od.colCommission}</th>
                  <th className="px-4 py-3">{od.colStatus}</th>
                  <th className="px-4 py-3 text-right">{od.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3.5 font-mono text-xs font-bold text-slate-900 whitespace-nowrap">
                      {order.order_code}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{order.customer_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{order.phone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatVnd(order.total_amount)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs font-medium tabular-nums text-slate-600 whitespace-nowrap">
                      {formatVnd(order.commission_amount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={order.status} dict={dict} />
                    </td>
                    <td className="px-4 py-3.5">
                      <OrderActionButtons
                        order={order}
                        dict={dict}
                        isUpdating={updatingCode === order.order_code}
                        onTransition={handleTransition}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 md:hidden">
            {orders.map((order) => (
              <article
                key={order.id}
                className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {order.order_code}
                  </span>
                  <StatusBadge status={order.status} dict={dict} />
                </div>

                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">{order.customer_name}</p>
                  <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>{order.phone}</span>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">{od.colTotal}</p>
                    <p className="text-sm font-bold tabular-nums text-slate-900">
                      {formatVnd(order.total_amount)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-medium text-slate-500">{od.colCommission}</p>
                    <p className="text-sm font-semibold tabular-nums text-slate-700">
                      {formatVnd(order.commission_amount)}
                    </p>
                  </div>
                </div>

                <OrderActionButtons
                  order={order}
                  dict={dict}
                  isUpdating={updatingCode === order.order_code}
                  onTransition={handleTransition}
                  mobile
                />
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
