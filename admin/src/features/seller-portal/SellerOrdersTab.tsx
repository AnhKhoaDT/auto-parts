"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Download, Package, RefreshCw, Search, ShoppingBag } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import Pagination from "@/components/ui/Pagination";
import { exportToCsv } from "@/lib/exportCsv";
import { formatVnd, sellerPortalApi, type SellerOrder, type SellerOrderQuery } from "./sellerPortalApi";

type Dict = ReturnType<typeof getDictionary>;

const PAGE_SIZE = 20;
const STATUS_FILTERS = ["ALL", "CHO_THANH_TOAN", "DANG_XU_LY", "DANG_GIAO_2H", "HOAN_THANH", "DA_HUY"] as const;

const STATUS_TEXT: Record<string, string> = {
  CHO_THANH_TOAN: "text-amber-700",
  DANG_XU_LY: "text-sky-700",
  DANG_GIAO_2H: "text-slate-900",
  HOAN_THANH: "text-emerald-700",
  DA_HUY: "text-rose-700",
};
const GRID = "md:grid md:grid-cols-[minmax(0,1fr)_150px_150px_170px] md:gap-4";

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

function OrderCard({
  order,
  busy,
  dict,
  onMove,
  onCancel,
}: {
  order: SellerOrder;
  busy: boolean;
  dict: Dict;
  onMove: (status: string) => void;
  onCancel: () => void;
}) {
  const od = dict.sellerPortal.orders;
  const step = nextStep(order.status, dict);
  const money = [
    [od.shippingFee, order.shipping_fee],
    [od.discount, order.discount_amount],
    [od.subsidy, order.platform_subsidy],
    [od.colCommission, order.commission_amount],
  ] as const;
  return (
    <li className="border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
        <span className="min-w-0 break-words">
          {order.customer_name} · {order.phone}
        </span>
        <span className="text-xs text-slate-600">
          {od.colCode} <span className="text-sm text-slate-900">{order.order_code}</span> · {new Date(order.created_at).toLocaleString("vi-VN")}
        </span>
      </div>
      <div className={`space-y-3 p-4 text-sm md:space-y-0 ${GRID}`}>
        <div className="min-w-0 space-y-3">
          <ul className="space-y-2">
            {order.items.map((line, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-300">
                  <Package className="h-6 w-6" strokeWidth={1} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-slate-900">{line.name}</span>
                  <span className="block text-xs text-slate-500">{line.oem}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  {formatVnd(line.price)}
                  <span className="block text-xs text-slate-500">x{line.quantity}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="break-words text-xs text-slate-600">
            {od.address}: {order.address}
            {order.vin_note && ` · ${od.note}: ${order.vin_note}`}
          </p>
        </div>
        <div>
          <p className="font-bold tabular-nums text-sky-700">{formatVnd(order.total_amount)}</p>
          {money.map(([label, value]) =>
            value > 0 ? (
              <p key={label} className="text-xs text-slate-500">
                {label}: <span className="tabular-nums">{formatVnd(value)}</span>
              </p>
            ) : null
          )}
        </div>
        <div className={STATUS_TEXT[order.status] ?? ""}>
          {statusLabel(order.status, dict)}
          {order.status === "CHO_THANH_TOAN" && order.transfer_reported_at && (
            <span className="block text-xs text-amber-700">{od.transferReported}</span>
          )}
        </div>
        {step && (
          <div className="flex gap-2 md:flex-col">
            <button
              type="button"
              disabled={busy}
              onClick={() => onMove(step.to)}
              className="min-h-[44px] flex-1 bg-sky-600 px-3 text-sm text-white hover:bg-sky-800 disabled:opacity-50 md:min-h-[36px] md:flex-none"
            >
              {step.label}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="min-h-[44px] flex-1 border border-slate-300 px-3 text-sm text-slate-700 hover:border-rose-600 hover:text-rose-700 disabled:opacity-50 md:min-h-[36px] md:flex-none"
            >
              {od.btnCancel}
            </button>
          </div>
        )}
      </div>
    </li>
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
        className="w-full max-w-md space-y-3 rounded-lg shadow-sm bg-white p-5"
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
  const linkedStatus = useSearchParams().get("status") ?? "";
  const [query, setQuery] = useState<SellerOrderQuery>({
    status: (STATUS_FILTERS as readonly string[]).includes(linkedStatus) ? linkedStatus : "ALL",
    page: 1,
    limit: PAGE_SIZE,
  });
  const [searchText, setSearchText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);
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
    <section className="space-y-4 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">{od.title}</h2>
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

      <div className="flex overflow-x-auto border-b border-slate-200">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={query.status === status}
            onClick={() => filter({ status })}
            className={`min-h-[48px] shrink-0 border-b-2 px-4 text-sm ${
              query.status === status ? "border-sky-600 text-sky-700" : "border-transparent text-slate-800 hover:text-sky-700"
            }`}
          >
            {statusLabel(status, dict)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <form onSubmit={search} className="flex w-full min-w-0 gap-2 sm:w-auto sm:flex-1">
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
          <label key={key} className="flex-1 text-xs sm:flex-none font-semibold text-slate-600">
            {od[key]}
            <input type="date" value={query[key] ?? ""} onChange={(e) => filter({ [key]: e.target.value })} className={`${field} block w-full font-normal`} />
          </label>
        ))}
      </div>

      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-rose-200 bg-white px-6 py-10 text-center">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm font-medium text-slate-800">{error}</p>
          <button type="button" onClick={() => void load()} className="min-h-[44px] rounded-md bg-sky-600 px-4 text-xs font-semibold text-white">
            {sp.retry}
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 py-16 text-slate-500">
          {loading ? <RefreshCw className="h-5 w-5 animate-spin" /> : <ShoppingBag className="h-6 w-6" />}
          <p className="text-sm font-medium">{loading ? sp.loading : od.empty}</p>
        </div>
      ) : (
        <div>
          <div className={`mb-3 hidden bg-slate-100 px-4 py-2.5 text-xs text-slate-600 ${GRID}`}>
            <span>{od.items}</span>
            <span>{od.colTotal}</span>
            <span>{od.colStatus}</span>
            <span>{od.colActions}</span>
          </div>
          <ul className="space-y-3">
            {orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                dict={dict}
                busy={updatingCode === order.order_code}
                onMove={(status) => void move(order.order_code, status)}
                onCancel={() => setCancelCode(order.order_code)}
              />
            ))}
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
