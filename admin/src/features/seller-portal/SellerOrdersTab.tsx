"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertCircle, ChevronDown, ChevronUp, Download, RefreshCw, Search, ShoppingBag } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import Pagination from "@/components/ui/Pagination";
import { exportToCsv } from "@/lib/exportCsv";
import { formatVnd, sellerPortalApi, type SellerOrder, type SellerOrderQuery } from "./sellerPortalApi";

type Dict = ReturnType<typeof getDictionary>;

const PAGE_SIZE = 20;
const STATUS_FILTERS = ["ALL", "CHO_THANH_TOAN", "DANG_XU_LY", "DANG_GIAO_2H", "HOAN_THANH", "DA_HUY"] as const;

const STATUS_BADGE_STYLES: Record<string, string> = {
  CHO_THANH_TOAN: "bg-amber-50 text-amber-800 border-amber-200",
  DANG_XU_LY: "bg-sky-50 text-sky-800 border-sky-200",
  DANG_GIAO_2H: "bg-slate-100 text-slate-800 border-slate-300",
  HOAN_THANH: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DA_HUY: "bg-rose-50 text-rose-700 border-rose-200",
};

function statusLabel(status: string, dict: Dict): string {
  if (status === "ALL") return dict.sellerPortal.orders.filterAll;
  return (dict.chat.orderStatuses as Record<string, string>)[status] ?? status;
}

function nextStep(status: string, dict: Dict): { to: string; label: string } | null {
  const od = dict.sellerPortal.orders;
  if (status === "CHO_THANH_TOAN") return { to: "DANG_XU_LY", label: od.btnConfirmPayment };
  if (status === "DANG_XU_LY") return { to: "DANG_GIAO_2H", label: od.btnShip };
  if (status === "DANG_GIAO_2H") return { to: "HOAN_THANH", label: od.btnComplete };
  return null;
}

function OrderDetail({ order, dict }: { order: SellerOrder; dict: Dict }) {
  const od = dict.sellerPortal.orders;
  const money = [
    [od.shippingFee, order.shipping_fee],
    [od.discount, order.discount_amount],
    [od.subsidy, order.platform_subsidy],
    [od.colCommission, order.commission_amount],
  ] as const;
  return (
    <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-4 text-sm">
      <p className="break-words">
        <span className="text-slate-500">{od.address}: </span>
        {order.address}
      </p>
      {order.vin_note && (
        <p className="break-words">
          <span className="text-slate-500">{od.note}: </span>
          {order.vin_note}
        </p>
      )}
      <div>
        <p className="text-xs font-semibold text-slate-500">{od.items}</p>
        <ul className="divide-y divide-slate-200">
          {order.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-3 py-1.5">
              <span className="min-w-0 break-words">
                <b className="tabular-nums">{item.quantity} ×</b> {item.name} <span className="text-slate-500">{item.oem}</span>
              </span>
              <span className="shrink-0 tabular-nums">{formatVnd(item.price)}</span>
            </li>
          ))}
        </ul>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
        {money.map(([label, value]) =>
          value > 0 ? (
            <div key={label} className="flex gap-1.5">
              <dt className="text-slate-500">{label}</dt>
              <dd className="font-semibold tabular-nums">{formatVnd(value)}</dd>
            </div>
          ) : null
        )}
      </dl>
    </div>
  );
}

function CancelDialog({
  code,
  dict,
  onClose,
  onSubmit,
}: {
  code: string;
  dict: Dict;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const od = dict.sellerPortal.orders;
  const [reason, setReason] = useState("");
  return (
    <ModalOverlay onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) onSubmit(reason.trim());
        }}
        className="w-full max-w-md space-y-3 rounded-lg border border-slate-200 bg-white p-5"
      >
        <h3 className="text-base font-bold text-slate-900">{od.cancelTitle.replace("{code}", code)}</h3>
        <label className="block text-xs font-semibold text-slate-700">
          {od.cancelReason}
          <textarea
            required
            maxLength={300}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm font-normal"
          />
        </label>
        <p className="text-xs text-slate-500">{od.cancelReasonHint}</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-[44px] rounded-md border border-slate-300 px-4 text-sm font-semibold">
            {od.keep}
          </button>
          <button
            type="submit"
            disabled={!reason.trim()}
            className="min-h-[44px] rounded-md bg-rose-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {od.cancelSubmit}
          </button>
        </div>
      </form>
    </ModalOverlay>
  );
}

// SellerOrdersTab lists, searches and exports shop orders with their lines and fulfilment actions.
export default function SellerOrdersTab({ dict }: { dict: Dict }) {
  const od = dict.sellerPortal.orders;
  const sp = dict.sellerPortal;

  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState<SellerOrderQuery>({ status: "ALL", page: 1, limit: PAGE_SIZE });
  const [searchText, setSearchText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [cancelCode, setCancelCode] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await sellerPortalApi.listOrders(query);
      setOrders(res.items ?? []);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : sp.error);
    } finally {
      setLoading(false);
    }
  }, [query, sp.error]);

  useEffect(() => {
    void load();
  }, [load]);

  const filter = (patch: SellerOrderQuery) => setQuery((q) => ({ ...q, ...patch, page: 1 }));

  const search = (e: FormEvent) => {
    e.preventDefault();
    filter({ search: searchText.trim() });
  };

  const move = async (code: string, status: string, reason?: string) => {
    setUpdatingCode(code);
    try {
      await sellerPortalApi.updateOrderStatus(code, status, reason);
      toast.success(od.updatedOk);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : sp.error);
    } finally {
      setUpdatingCode(null);
      void load();
    }
  };

  const exportAll = async () => {
    setExporting(true);
    try {
      const rows: SellerOrder[] = [];
      for (let page = 1; ; page++) {
        const res = await sellerPortalApi.listOrders({ ...query, page, limit: 100 });
        rows.push(...res.items);
        if (res.items.length === 0 || rows.length >= res.total) break;
      }
      exportToCsv(
        `orders-${new Date().toLocaleDateString("en-CA")}`,
        [od.colCode, od.date, od.colCustomer, od.address, od.items, od.colTotal, od.subsidy, od.colCommission, od.colStatus],
        rows.map((o) => [
          o.order_code,
          new Date(o.created_at).toLocaleString("vi-VN"),
          `${o.customer_name} ${o.phone}`,
          o.address,
          o.items.map((i) => `${i.quantity} x ${i.name} (${i.oem})`).join("; "),
          o.total_amount,
          o.platform_subsidy,
          o.commission_amount,
          statusLabel(o.status, dict),
        ])
      );
    } catch {
      toast.error(od.exportError);
    } finally {
      setExporting(false);
    }
  };

  const field = "min-h-[44px] rounded-md border border-slate-300 bg-white px-3 text-sm";

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">{od.title}</h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => void exportAll()} disabled={exporting || total === 0} className={`${field} inline-flex items-center gap-1.5 font-semibold disabled:opacity-50`}>
            <Download className="h-4 w-4" />
            {od.exportCsv}
          </button>
          <button type="button" onClick={() => void load()} disabled={loading} aria-label={sp.retry} className={`${field} disabled:opacity-50`}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <form onSubmit={search} className="flex min-w-0 flex-1 gap-2">
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={od.searchPlaceholder}
            aria-label={od.searchPlaceholder}
            className={`${field} min-w-0 flex-1`}
          />
          <button type="submit" className={`${field} inline-flex items-center gap-1.5 font-semibold`}>
            <Search className="h-4 w-4" />
            {od.search}
          </button>
        </form>
        {(["from", "to"] as const).map((key) => (
          <label key={key} className="text-xs font-semibold text-slate-600">
            {od[key]}
            <input type="date" value={query[key] ?? ""} onChange={(e) => filter({ [key]: e.target.value })} className={`${field} block font-normal`} />
          </label>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={query.status === status}
            onClick={() => filter({ status })}
            className={`min-h-[44px] rounded-md border px-3.5 text-xs font-semibold ${
              query.status === status ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-amber-400"
            }`}
          >
            {statusLabel(status, dict)}
          </button>
        ))}
      </div>

      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-rose-200 bg-white px-6 py-10 text-center">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm font-medium text-slate-800">{error}</p>
          <button type="button" onClick={() => void load()} className="min-h-[44px] rounded-md bg-slate-900 px-4 text-xs font-semibold text-white">
            {sp.retry}
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-lg border border-slate-200 bg-white py-16 text-slate-500">
          {loading ? <RefreshCw className="h-5 w-5 animate-spin" /> : <ShoppingBag className="h-6 w-6" />}
          <p className="text-sm font-medium">{loading ? sp.loading : od.empty}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {orders.map((order) => {
              const step = nextStep(order.status, dict);
              const open = openCode === order.order_code;
              const busy = updatingCode === order.order_code;
              return (
                <li key={order.id}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenCode(open ? null : order.order_code)}
                      className="flex min-h-[44px] min-w-0 flex-1 basis-64 items-center gap-2 text-left"
                    >
                      {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                      <span className="min-w-0">
                        <span className="block font-mono text-xs font-bold text-slate-900">{order.order_code}</span>
                        <span className="block truncate text-sm">
                          {order.customer_name} · {order.phone}
                        </span>
                        <span className="block text-xs text-slate-500">{new Date(order.created_at).toLocaleString("vi-VN")}</span>
                      </span>
                      <span className="sr-only">{open ? od.hideDetails : od.details}</span>
                    </button>
                    <span className="text-sm font-bold tabular-nums">{formatVnd(order.total_amount)}</span>
                    <span className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${STATUS_BADGE_STYLES[order.status] ?? ""}`}>
                      {statusLabel(order.status, dict)}
                    </span>
                    {order.status === "CHO_THANH_TOAN" && order.transfer_reported_at && (
                      <span className="rounded-md bg-amber-500 px-2.5 py-1 text-xs font-bold text-slate-950">{od.transferReported}</span>
                    )}
                    {step && (
                      <div className="flex w-full gap-2 sm:w-auto">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void move(order.order_code, step.to)}
                          className="min-h-[44px] flex-1 rounded-md bg-amber-500 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-600 disabled:opacity-50"
                        >
                          {step.label}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setCancelCode(order.order_code)}
                          className="min-h-[44px] flex-1 rounded-md border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          {od.btnCancel}
                        </button>
                      </div>
                    )}
                  </div>
                  {open && <OrderDetail order={order} dict={dict} />}
                </li>
              );
            })}
          </ul>
          <Pagination
            page={query.page ?? 1}
            totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
            total={total}
            limit={PAGE_SIZE}
            onPageChange={(page) => setQuery((q) => ({ ...q, page }))}
            labelPrev={dict.pagination.prev}
            labelNext={dict.pagination.next}
          />
        </div>
      )}

      {cancelCode && (
        <CancelDialog
          code={cancelCode}
          dict={dict}
          onClose={() => setCancelCode(null)}
          onSubmit={(reason) => {
            const code = cancelCode;
            setCancelCode(null);
            void move(code, "DA_HUY", reason);
          }}
        />
      )}
    </section>
  );
}
