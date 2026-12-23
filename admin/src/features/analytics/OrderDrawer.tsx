"use client";
import { ArrowRight, Car, Clock, CreditCard, FileText, MapPin, Phone, X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AdminOrder } from "@/lib/api";
import { useModalDismiss } from "@/hooks/useModalDismiss";

interface OrderDrawerProps {
  order: AdminOrder;
  onClose: () => void;
  onNavigateToOrders?: () => void;
  formatVnd: (amount: number) => string;
  dict: ReturnType<typeof getDictionary>;
}

export function paymentLabel(method: string, orders: ReturnType<typeof getDictionary>["orders"]): string {
  return ({ VIETQR: orders.payVietqr, COD: orders.payCod, DEBT: orders.payDebt } as Record<string, string>)[method] ?? method;
}

export function statusLabel(status: string, orders: ReturnType<typeof getDictionary>["orders"]): string {
  const map: Record<string, string> = {
    CHO_THANH_TOAN: orders.pendingPayment,
    DANG_XU_LY: orders.processing,
    DANG_GIAO_2H: orders.dispatching,
    HOAN_THANH: orders.completed,
    DA_HUY: orders.cancelled,
  };
  return map[status] ?? status;
}

// OrderDrawer shows a read-only order summary in a right-side panel.
export default function OrderDrawer({ order, onClose, onNavigateToOrders, formatVnd, dict }: OrderDrawerProps) {
  const a = dict.analytics;
  useModalDismiss(true, onClose);
  const vat = order.vatInfo && Object.entries(order.vatInfo).filter(([, v]) => v !== "" && v != null);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={a.orderDetailTitle}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-lg"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">{a.orderDetailTitle}</h3>
              <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-xs font-bold text-sky-700">
                #{order.orderCode}
              </span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {a.orderCreatedAt}: {new Date(order.createdAt).toLocaleString("vi-VN")}
              </span>
              {order.updatedAt && (
                <span>
                  {a.orderUpdatedAt}: {new Date(order.updatedAt).toLocaleString("vi-VN")}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={a.closeModal}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{a.orderCustomer}</span>
              <p className="break-words font-bold text-slate-900">{order.customerName}</p>
              <p className="inline-flex items-center gap-1.5 font-mono text-slate-600">
                <Phone className="h-3 w-3 text-slate-400" />
                {order.phone}
              </p>
              <p className="flex items-start gap-1.5 text-slate-600">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="break-words">{order.address}</span>
              </p>
            </div>
            <div className="min-w-0 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{a.orderVehicleVin}</span>
              <p className="flex items-start gap-1.5 font-bold text-sky-700">
                <Car className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="break-words">{order.vinNote || "—"}</span>
              </p>
              <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                  <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                  {paymentLabel(order.paymentMethod, dict.orders)}
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700">
                  {statusLabel(order.status, dict.orders)}
                </span>
              </div>
            </div>
          </div>
          {vat && vat.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
              <span className="mb-1 inline-flex items-center gap-1.5 font-bold text-amber-900">
                <FileText className="h-3.5 w-3.5" />
                {a.orderVatInfo}
              </span>
              <dl className="space-y-0.5 text-[11px] text-amber-900">
                {vat.map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="shrink-0 font-mono text-amber-700">{k}</dt>
                    <dd className="break-words">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {a.orderItemsList} ({order.items?.length || 0})
            </div>
            <table className="w-full min-w-[420px] text-left">
              <thead className="border-b border-slate-100 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">{dict.fitment.table.oem}</th>
                  <th className="px-4 py-2.5">{dict.fitment.table.name}</th>
                  <th className="px-4 py-2.5 text-right">{a.orderQty}</th>
                  <th className="px-4 py-2.5 text-right">{a.orderUnitPrice}</th>
                  <th className="px-4 py-2.5 text-right">{a.orderSubtotal}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items?.map((it, idx) => (
                  <tr key={`${it.oem}-${idx}`}>
                    <td className="px-4 py-2.5 font-mono font-bold text-sky-700">{it.oem}</td>
                    <td className="max-w-[14rem] break-words px-4 py-2.5 font-medium text-slate-900">{it.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{it.quantity}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatVnd(it.price)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-slate-900">{formatVnd(it.price * it.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3">
              <span className="font-bold text-slate-600">{dict.orders.total}</span>
              <span className="text-base font-bold text-sky-700" data-testid="drawer-total">
                {formatVnd(order.totalAmount)}
              </span>
            </div>
          </div>
        </div>
        <footer className="flex items-center justify-end gap-2.5 border-t border-slate-100 p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            {a.closeModal}
          </button>
          {onNavigateToOrders && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToOrders();
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-sky-700 px-4 text-xs font-bold text-white hover:bg-sky-600"
            >
              <span>{a.viewAllOrders}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </footer>
      </aside>
    </div>
  );
}
