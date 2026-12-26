"use client";

import { formatDate } from "@/lib/formatDate";
import Link from "next/link";
import { QrCode, ShoppingBag, Truck, CheckCircle2 } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import OrderStatusTracker from "../orders/OrderStatusTracker";

export interface OrderItem {
  id: string;
  name: string;
  oem: string;
  price: number;
  quantity: number;
}

export interface UserOrder {
  orderCode: string;
  createdAt: string;
  paymentMethod: string;
  items: OrderItem[];
  totalAmount: number;
  shippingMethod?: string;
  shippingFee?: number;
  discountAmount?: number;
  customerName?: string;
  phone?: string;
  address?: string;
  paymentExpiresAt?: string;
  transferReportedAt?: string;
  status?: "DANG_XU_LY" | "DANG_GIAO_2H" | "HOAN_THANH" | "CHO_THANH_TOAN" | "DA_HUY";
}

interface OrdersHistoryTabProps {
  dict: ReturnType<typeof getDictionary>;
  orders: UserOrder[];
}

// OrdersHistoryTab renders past order transactions with QR warranty certificate links.
export default function OrdersHistoryTab({ dict, orders }: OrdersHistoryTabProps) {
  const formatVND = (amount: number) => {
    return new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-6">
      <div className="pb-4 border-b border-slate-100">
        <h2 className="text-base sm:text-lg font-black text-slate-900">{dict.hoSoPage.tabOrders}</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {dict.hoSoPage.warrantyQrNote}
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-3">
          <ShoppingBag className="h-9 w-9 text-slate-300 mx-auto" />
          <p className="text-xs font-semibold text-slate-500">{dict.hoSoPage.noOrders}</p>
          <Link
            href="/phu-tung"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition"
          >
            <span>{dict.hoSoPage.shopNow}</span>
          </Link>
        </div>
      ) : (
      <div className="space-y-4">
        {orders.map((ord) => (
          <div key={ord.orderCode} className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-sky-700">#{ord.orderCode}</span>
                <span className="text-xs text-slate-500">•</span>
                <span className="text-xs text-slate-500">
                  {formatDate(ord.createdAt)}
                </span>
              </div>
              {ord.status === "DANG_GIAO_2H" ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                  <Truck className="h-3 w-3 text-amber-600" />
                  <span>{dict.hoSoPage.statusShipping2h}</span>
                </span>
              ) : ord.status === "HOAN_THANH" ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  <span>{dict.hoSoPage.statusDelivered}</span>
                </span>
              ) : ord.status === "DA_HUY" ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                  {dict.hoSoPage.statusCancelled}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                  {ord.paymentMethod === "VIETQR" ? dict.hoSoPage.statusProcessingVietQr : dict.hoSoPage.statusProcessingCod}
                </span>
              )}
            </div>

            <div className="py-3 text-xs text-slate-800 font-medium space-y-1">
              {ord.items?.map((item, idx) => (
                <p key={idx} className="flex justify-between">
                  <span>
                    {item.quantity}x {item.name} ({item.oem})
                  </span>
                  <span className="font-bold">{formatVND(item.price * item.quantity)}</span>
                </p>
              ))}
            </div>

            {ord.status !== "DA_HUY" && (
              <OrderStatusTracker
                status={ord.status || (ord.paymentMethod === "VIETQR" ? "CHO_THANH_TOAN" : "DANG_XU_LY")}
                dict={dict}
                className="my-3"
              />
            )}

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                {dict.hoSoPage.totalPayment} <strong className="text-sky-600 text-sm">{formatVND(ord.totalAmount)}</strong>
              </span>
              {ord.status === "CHO_THANH_TOAN" && ord.paymentMethod === "VIETQR" && !ord.transferReportedAt && (
                <Link
                  href="/don-hang"
                  className="inline-flex items-center min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                >
                  {dict.ordersPage.payNow}
                </Link>
              )}
              {ord.status === "HOAN_THANH" && (
                <Link
                  href={`/bao-hanh?code=${ord.orderCode}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold transition"
                >
                  <QrCode className="h-3.5 w-3.5 text-sky-600" />
                  <span>{dict.hoSoPage.viewWarrantyQr}</span>
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
}
