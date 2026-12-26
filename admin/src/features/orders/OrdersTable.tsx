"use client";
import { formatDate } from "@/lib/formatDate";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, Download, Plus } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AdminOrder } from "./PackingSlipModal";
import OrderDetailModal from "./OrderDetailModal";
import CreateOrderModal from "./CreateOrderModal";
import { exportToCsv } from "@/lib/exportCsv";
import { adminOrdersApi } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import Pagination from "@/components/ui/Pagination";
import DateRangeFilter, { DateRangeValue, DEFAULT_DATE_RANGE } from "@/components/ui/DateRangeFilter";
import { formatVnd } from "./formatVnd";
import { useAdminOrders, ORDERS_PAGE_SIZE } from "./useAdminOrders";
import { useB2B } from "@/features/settings/useB2B";

interface OrdersTableProps {
  dict: ReturnType<typeof getDictionary>;
  orders?: AdminOrder[];
  isLoading?: boolean;
  page?: number;
  totalPages?: number;
  total?: number;
  onPageChange?: (nextPage: number) => void;
  onUpdateStatus?: (orderCode: string, status: AdminOrder["status"]) => void;
  onPrintSlip: (order: AdminOrder) => void;
  onOrderCreated?: (order: AdminOrder) => void;
  onOrderUpdated?: (order: AdminOrder) => void;
  onOrderDeleted?: (orderCode: string) => void;
}

const STATUS_STYLE: Record<AdminOrder["status"], string> = {
  CHO_THANH_TOAN: "bg-sky-50 text-sky-800 border-sky-200",
  DANG_XU_LY: "bg-slate-100 text-slate-800 border-slate-200",
  DANG_GIAO_2H: "bg-amber-50 text-amber-800 border-amber-200",
  HOAN_THANH: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DA_HUY: "bg-rose-50 text-rose-800 border-rose-200",
};

// OrdersTable lists orders with server-side status/search paging and per-row workflow actions.
export default function OrdersTable({
  dict,
  onPrintSlip,
  onOrderCreated,
  onOrderUpdated,
  onOrderDeleted,
}: OrdersTableProps) {
  const b2b = useB2B();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStatus = searchParams.get("status") || "ALL";
  const [orderFilter, setOrderFilter] = useState<string>(urlStatus);
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [searchInput, setSearchInput] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmCancelCode, setConfirmCancelCode] = useState<string | null>(null);
  const od = dict.orders;
  const { rows, total, totalPages, loading, error, reload } = useAdminOrders({
    status: orderFilter,
    search,
    payment: paymentFilter,
    dateRange,
    page,
  });

  useEffect(() => {
    setOrderFilter(urlStatus);
    setPage(1);
  }, [urlStatus]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const statusLabel = (s: AdminOrder["status"]) =>
    ({
      CHO_THANH_TOAN: od.pendingPayment,
      DANG_XU_LY: od.processing,
      DANG_GIAO_2H: od.dispatching,
      HOAN_THANH: od.completed,
      DA_HUY: od.cancelled,
    })[s];
  const paymentLabel = (m: AdminOrder["paymentMethod"]) =>
    ({ VIETQR: od.payVietqr, COD: od.payCod, DEBT: od.payDebt })[m] ?? m;

  const handleFilterChange = (newStatus: string) => {
    setOrderFilter(newStatus);
    setPage(1);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", "orders");
    if (newStatus === "ALL") sp.delete("status");
    else sp.set("status", newStatus);
    router.push(`/?${sp.toString()}`);
  };

  const changeStatus = async (ord: AdminOrder, status: AdminOrder["status"]) => {
    setConfirmCancelCode(null);
    try {
      await adminOrdersApi.updateOrderStatus(ord.orderCode, status);
      toast.success(`${dict.toast.orderStatusUpdated} (#${ord.orderCode})`);
      onOrderUpdated?.({ ...ord, status });
      reload();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : dict.toast.orderStatusFailed);
    }
  };

  const handleExportOrders = () => {
    const headers = [
      od.csvOrderCode,
      od.csvCreatedAt,
      od.csvCustomer,
      od.csvPhone,
      od.csvAddress,
      od.csvVin,
      od.csvTotal,
      od.csvPayment,
      od.csvStatus,
    ];
    const csvRows = rows.map((o) => [
      o.orderCode,
      new Date(o.createdAt).toLocaleString("vi-VN"),
      o.customerName,
      o.phone,
      o.address,
      o.vinNote || "",
      o.totalAmount,
      paymentLabel(o.paymentMethod),
      statusLabel(o.status),
    ]);
    exportToCsv(`KV-Orders-${new Date().toISOString().split("T")[0]}`, headers, csvRows);
  };

  const statusTabs = [
    { key: "ALL", label: od.allFilter },
    { key: "CHO_THANH_TOAN", label: od.pendingPayment },
    { key: "DANG_XU_LY", label: od.processing },
    { key: "DANG_GIAO_2H", label: od.dispatching },
    { key: "HOAN_THANH", label: od.completed },
    { key: "DA_HUY", label: od.cancelled },
  ];

  const actionBtn =
    "min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold transition cursor-pointer";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">{od.title}</h1>
          <p className="text-xs text-slate-500 mt-0.5">{od.subtitle}</p>
        </div>
        <select
          aria-label={od.allFilter}
          value={orderFilter}
          onChange={(e) => handleFilterChange(e.target.value)}
          className="sm:hidden w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
        >
          {statusTabs.map((st) => (
            <option key={st.key} value={st.key}>
              {st.label}
            </option>
          ))}
        </select>
        <div className="hidden sm:flex flex-wrap items-center gap-x-4 border-b border-slate-200">
          {statusTabs.map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => handleFilterChange(st.key)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap px-1 py-2 text-xs font-bold border-b-2 -mb-px transition cursor-pointer ${
                orderFilter === st.key
                  ? "border-sky-600 text-sky-700"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="bg-white p-2 px-3 rounded-lg border border-slate-300 focus-within:border-sky-600 flex items-center gap-2 max-w-sm w-full transition">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchInput}
                maxLength={100}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={od.searchPlaceholder}
                aria-label={od.searchPlaceholder}
                className="w-full text-xs border-0 outline-none focus:outline-none focus:ring-0 bg-transparent text-slate-900 placeholder-slate-400"
              />
            </div>
            <select
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value);
                setPage(1);
              }}
              aria-label={od.payment}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="ALL">{dict.filters.allPayments}</option>
              <option value="VIETQR">{od.payVietqr}</option>
              <option value="COD">{od.payCod}</option>
              {b2b && <option value="DEBT">{od.payDebt}</option>}
            </select>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{od.createOrderBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleExportOrders}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>{od.exportExcel}</span>
            </button>
          </div>
        </div>
        <DateRangeFilter
          value={dateRange}
          onChange={(v) => {
            setDateRange(v);
            setPage(1);
          }}
          labels={dict.filters}
        />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{od.orderCode}</th>
                <th className="py-3 px-4">{od.customer}</th>
                <th className="py-3 px-4">{od.items}</th>
                <th className="py-3 px-4">{od.total}</th>
                <th className="py-3 px-4">{od.payment}</th>
                <th className="py-3 px-4">{od.status}</th>
                <th className="py-3 px-4 text-right">{od.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                      <span>{dict.auth.loading}</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-rose-700">
                    <span>{od.loadError}</span>{" "}
                    <button type="button" onClick={reload} className="font-bold underline cursor-pointer">
                      {od.retry}
                    </button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    {od.empty}
                  </td>
                </tr>
              ) : (
                rows.map((ord) => (
                  <tr key={ord.orderCode} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-sky-700 block whitespace-nowrap">#{ord.orderCode}</span>
                      <span className="text-[10px] text-slate-400">
                        {formatDate(ord.createdAt)}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-[220px]">
                      <span className="font-bold text-slate-900 block break-words" title={ord.customerName}>
                        {ord.customerName}
                      </span>
                      <span className="text-[10px] text-slate-500 block">{ord.phone}</span>
                      <span
                        className="text-[10px] text-sky-700 font-medium block break-words"
                        title={ord.vinNote || ""}
                      >
                        {od.vehiclePrefix}: {ord.vinNote || od.noVin}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-[260px]">
                      <div className="space-y-0.5">
                        {ord.items.map((item, idx) => (
                          <div key={idx} className="break-words text-[11px]" title={item.name}>
                            <span className="font-bold text-slate-900">{item.quantity}x</span>{" "}
                            <span>{item.name}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-black text-slate-900 text-sm tabular-nums">
                        {formatVnd(ord.totalAmount)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {paymentLabel(ord.paymentMethod)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${STATUS_STYLE[ord.status]}`}
                      >
                        {statusLabel(ord.status)}
                      </span>
                      {ord.status === "CHO_THANH_TOAN" && ord.transferReportedAt && (
                        <span className="mt-1 block text-[10px] font-bold text-amber-700">{od.transferReported}</span>
                      )}
                      {ord.platformSubsidy ? (
                        <span className="mt-1 block text-[10px] text-slate-500">
                          {dict.sellerPortal.orders.subsidy}: {new Intl.NumberFormat("vi-VN").format(ord.platformSubsidy)}đ
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {confirmCancelCode === ord.orderCode && (
                          <button
                            type="button"
                            onClick={() => changeStatus(ord, "DA_HUY")}
                            onBlur={() => setConfirmCancelCode(null)}
                            autoFocus
                            className={`${actionBtn} bg-rose-600 hover:bg-rose-500 text-white`}
                          >
                            {od.confirmCancel}
                          </button>
                        )}
                        <RowActionMenu
                          actions={[
                            { key: "confirm", label: od.confirmVietQr, hidden: ord.status !== "CHO_THANH_TOAN", onClick: () => changeStatus(ord, "DANG_XU_LY") },
                            { key: "approve", label: od.approve2H, hidden: ord.status !== "DANG_XU_LY", onClick: () => changeStatus(ord, "DANG_GIAO_2H") },
                            { key: "paid", label: od.confirmPaid, hidden: ord.status !== "DANG_GIAO_2H", onClick: () => changeStatus(ord, "HOAN_THANH") },
                            { key: "view", label: od.viewDetail, onClick: () => setSelectedOrder(ord) },
                            { key: "print", label: od.printSlip, onClick: () => onPrintSlip(ord) },
                            {
                              key: "cancel",
                              label: od.cancelOrder,
                              danger: true,
                              hidden: ord.status !== "CHO_THANH_TOAN" && ord.status !== "DANG_XU_LY",
                              onClick: () => setConfirmCancelCode(ord.orderCode),
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          limit={ORDERS_PAGE_SIZE}
          onPageChange={setPage}
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>

      <OrderDetailModal
        dict={dict}
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
        onUpdated={(updated) => {
          setSelectedOrder(updated);
          onOrderUpdated?.(updated);
          reload();
        }}
        onDeleted={(code) => {
          onOrderDeleted?.(code);
          reload();
        }}
        onPrintSlip={onPrintSlip}
      />
      <CreateOrderModal
        dict={dict}
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          onOrderCreated?.(created);
          reload();
        }}
      />
    </div>
  );
}
