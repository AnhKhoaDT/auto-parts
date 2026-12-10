"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ClipboardCheck,
  Search,
  Truck,
  Check,
  Printer,
  Download,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AdminOrder } from "./PackingSlipModal";
import { exportToCsv } from "@/lib/exportCsv";
import Pagination from "@/components/ui/Pagination";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  matchesDateRange,
} from "@/components/ui/DateRangeFilter";

interface OrdersTableProps {
  dict: ReturnType<typeof getDictionary>;
  orders: AdminOrder[];
  isLoading?: boolean;
  page?: number;
  totalPages?: number;
  total?: number;
  onPageChange?: (nextPage: number) => void;
  onUpdateStatus: (orderCode: string, status: AdminOrder["status"]) => void;
  onPrintSlip: (order: AdminOrder) => void;
}

// OrdersTable renders order processing controls, status toggling, and VIN verification.
export default function OrdersTable({
  dict,
  orders,
  isLoading = false,
  page = 1,
  totalPages = 1,
  total = orders.length,
  onPageChange,
  onUpdateStatus,
  onPrintSlip,
}: OrdersTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStatus = searchParams.get("status") || "ALL";

  const [orderFilter, setOrderFilter] = useState<string>(urlStatus);
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [orderSearch, setOrderSearch] = useState<string>("");

  useEffect(() => {
    setOrderFilter(urlStatus);
  }, [urlStatus]);

  const handleFilterChange = (newStatus: string) => {
    setOrderFilter(newStatus);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", "orders");
    if (newStatus === "ALL") {
      sp.delete("status");
    } else {
      sp.set("status", newStatus);
    }
    router.push(`/?${sp.toString()}`);
  };

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + " đ";

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== "ALL" && o.status !== orderFilter) return false;
    if (paymentFilter !== "ALL" && o.paymentMethod !== paymentFilter) return false;
    if (!matchesDateRange(o.createdAt, dateRange)) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase().trim();
      const matchCode = o.orderCode.toLowerCase().includes(q);
      const matchName = o.customerName.toLowerCase().includes(q);
      const matchPhone = o.phone.toLowerCase().includes(q);
      const matchVin = o.vinNote?.toLowerCase().includes(q);
      if (!matchCode && !matchName && !matchPhone && !matchVin) return false;
    }
    return true;
  });

  const handleExportOrders = () => {
    const headers = [
      "Mã Đơn Hàng",
      "Thời Gian Đặt",
      "Khách Hàng / Gara",
      "Số Điện Thoại",
      "Địa Chỉ Nhận Hàng",
      "Ghi Chú Xe / VIN",
      "Tổng Tiền (VNĐ)",
      "Hình Thức Thanh Toán",
      "Trạng Thái Đơn",
    ];
    const rows = filteredOrders.map((o) => [
      o.orderCode,
      new Date(o.createdAt).toLocaleString("vi-VN"),
      o.customerName,
      o.phone,
      o.address,
      o.vinNote || "",
      o.totalAmount,
      o.paymentMethod,
      o.status,
    ]);
    const dateStr = new Date().toISOString().split("T")[0];
    exportToCsv(`KV-Bao-Cao-Don-Hang-${dateStr}`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-sky-600" />
            <span>{dict.orders.title}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{dict.orders.subtitle}</p>
        </div>

        {/* Status Filter Underline Tabs */}
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-200">
          {[
            { key: "ALL", label: dict.orders.allFilter },
            { key: "CHO_THANH_TOAN", label: dict.orders.pendingPayment },
            { key: "DANG_XU_LY", label: dict.orders.processing },
            { key: "DANG_GIAO_2H", label: dict.orders.dispatching },
            { key: "HOAN_THANH", label: dict.orders.completed },
          ].map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => handleFilterChange(st.key)}
              className={`min-h-[40px] px-1 py-2 text-xs font-bold border-b-2 -mb-px transition cursor-pointer ${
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

      {/* Search, Payment, Date Filter and Export Action */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="bg-white p-2 px-3 rounded-lg border border-slate-300 focus-within:border-sky-600 flex items-center gap-2 max-w-sm w-full transition">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={dict.orders.searchPlaceholder}
                className="w-full text-xs border-0 outline-none focus:outline-none focus:ring-0 bg-transparent text-slate-900 placeholder-slate-400"
              />
            </div>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="ALL">{dict.filters.allPayments}</option>
              <option value="VIETQR">VIETQR</option>
              <option value="COD">COD</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportOrders}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-500 text-slate-700 hover:text-emerald-800 text-xs font-bold transition shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            <span>{dict.orders.exportExcel}</span>
          </button>
        </div>

        <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} />
      </div>

      {/* Orders Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{dict.orders.orderCode}</th>
                <th className="py-3 px-4">{dict.orders.customer}</th>
                <th className="py-3 px-4">{dict.orders.items}</th>
                <th className="py-3 px-4">{dict.orders.total}</th>
                <th className="py-3 px-4">{dict.orders.payment}</th>
                <th className="py-3 px-4">{dict.orders.status}</th>
                <th className="py-3 px-4 text-right">{dict.orders.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                      <span>{dict.auth.loading}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    {dict.orders.empty}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => (
                  <tr key={ord.orderCode} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-sky-700 block">
                        #{ord.orderCode}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(ord.createdAt).toLocaleDateString("vi-VN")}
                      </span>
                    </td>

                    <td className="py-3 px-4 max-w-[200px]">
                      <span className="font-bold text-slate-900 block truncate">
                        {ord.customerName}
                      </span>
                      <span className="text-[10px] text-slate-500 block">{ord.phone}</span>
                      <span className="text-[10px] text-sky-700 font-medium block truncate">
                        Xe: {ord.vinNote || "Chưa nhập số khung"}
                      </span>
                    </td>

                    <td className="py-3 px-4 max-w-[250px]">
                      <div className="space-y-0.5">
                        {ord.items.map((item, idx) => (
                          <div key={idx} className="truncate text-[11px]">
                            <span className="font-bold text-slate-900">{item.quantity}x</span>{" "}
                            <span>{item.name}</span>
                          </div>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-black text-slate-900 text-sm block">
                        {formatVnd(ord.totalAmount)}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          ord.paymentMethod === "VIETQR"
                            ? "bg-sky-50 text-sky-700 border border-sky-200"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {ord.paymentMethod}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          ord.status === "DANG_GIAO_2H"
                            ? "bg-amber-100 text-amber-800 border border-amber-200"
                            : ord.status === "HOAN_THANH"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            : ord.status === "CHO_THANH_TOAN"
                            ? "bg-sky-100 text-sky-800 border border-sky-200"
                            : ord.status === "DA_HUY"
                            ? "bg-rose-100 text-rose-800 border border-rose-200"
                            : "bg-slate-100 text-slate-800 border border-slate-200"
                        }`}
                      >
                        {ord.status === "DANG_GIAO_2H" && <Truck className="h-3 w-3" />}
                        {ord.status === "HOAN_THANH" && <Check className="h-3 w-3" />}
                        {ord.status === "DANG_GIAO_2H"
                          ? dict.orders.dispatching
                          : ord.status === "HOAN_THANH"
                          ? dict.orders.completed
                          : ord.status === "CHO_THANH_TOAN"
                          ? dict.orders.pendingPayment
                          : ord.status === "DA_HUY"
                          ? dict.orders.cancelled
                          : dict.orders.processing}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {ord.status === "CHO_THANH_TOAN" && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(ord.orderCode, "DANG_XU_LY")}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold transition shadow-xs"
                          >
                            {dict.orders.confirmVietQr}
                          </button>
                        )}
                        {ord.status === "DANG_XU_LY" && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(ord.orderCode, "DANG_GIAO_2H")}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold transition shadow-xs"
                          >
                            {dict.orders.approve2H}
                          </button>
                        )}
                        {ord.status === "DANG_GIAO_2H" && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(ord.orderCode, "HOAN_THANH")}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition shadow-xs"
                          >
                            {dict.orders.confirmPaid}
                          </button>
                        )}
                        {(ord.status === "CHO_THANH_TOAN" || ord.status === "DANG_XU_LY") && (
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(ord.orderCode, "DA_HUY")}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-600 hover:text-rose-700 text-[11px] font-bold transition"
                          >
                            {dict.orders.cancelOrder}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onPrintSlip(ord)}
                          title={dict.orders.printSlip}
                          className="p-1 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 transition"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {onPageChange && (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={50}
            onPageChange={onPageChange}
            labelShowing={dict.pagination.showing}
            labelPrev={dict.pagination.prev}
            labelNext={dict.pagination.next}
          />
        )}
      </div>
    </div>
  );
}
