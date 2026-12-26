"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  Package,
  QrCode,
  ShoppingBag,
  Truck,
  CheckCircle2,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { api } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import OrderStatusTracker from "@/features/orders/OrderStatusTracker";
import AuthRequiredModal from "@/features/auth/AuthRequiredModal";
import type { UserOrder } from "@/features/garage/OrdersHistoryTab";
import PendingReviews from "@/features/review/PendingReviews";
import MultiVendorVietQRPanel, { type SubOrderPayment } from "@/features/orders/MultiVendorVietQRPanel";

type OrderStatusFilter =
  | "ALL"
  | "CHO_THANH_TOAN"
  | "DANG_XU_LY"
  | "DANG_GIAO_2H"
  | "HOAN_THANH"
  | "DA_HUY";

const PAGE_SIZE = 10;
// OrdersPage displays purchase history, status filters, and 4-step delivery tracking.
export default function OrdersPage() {
  const dict = getDictionary("vi");
  const od = dict.ordersPage;
  const router = useRouter();
  const { user, fetchUser, logout, isLoading: authLoading } = useAuth();
  const { cartCount } = useCart();

  const [orders, setOrders] = useState<UserOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [paying, setPaying] = useState<SubOrderPayment | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>("ALL");
  const [activeCarFilter, setActiveCarFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  useEffect(() => {
    fetchUser();
    const savedCar = localStorage.getItem("kv_active_car_filter");
    if (savedCar) setActiveCarFilter(savedCar);
  }, [fetchUser]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoadingOrders(false);
      return;
    }
    setLoadingOrders(true);
    setLoadFailed(false);
    api
      .getMyOrders()
      .then((res) => {
        setOrders((res?.orders as UserOrder[]) || []);
      })
      .catch(() => {
        setOrders([]);
        setLoadFailed(true);
      })
      .finally(() => setLoadingOrders(false));
  }, [user, authLoading, reloadTick]);

  const togglePay = async (code: string) => {
    if (paying?.orderCode === code) return setPaying(null);
    try {
      const res = await api.getOrderByCode(code);
      setPaying(res.order);
    } catch {
      setLoadFailed(true);
    }
  };

  const cancelOrder = async (code: string) => {
    if (confirmCancel !== code) return setConfirmCancel(code);
    setConfirmCancel(null);
    try {
      await api.cancelMyOrder(code);
      setReloadTick((n) => n + 1);
    } catch {
      setLoadFailed(true);
    }
  };

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  const filteredOrders =
    statusFilter === "ALL"
      ? orders
      : orders.filter((o) => (o.status || "DANG_XU_LY") === statusFilter);

  const payLabels: Record<string, string> = {
    VIETQR: od.payVietQR,
    COD: od.payCOD,
    DEBT: od.payDebt,
  };
  const filterTabs: { key: OrderStatusFilter; label: string }[] = [
    { key: "ALL", label: od.filterAll },
    { key: "CHO_THANH_TOAN", label: od.filterPendingPay },
    { key: "DANG_XU_LY", label: od.filterProcessing },
    { key: "DANG_GIAO_2H", label: od.filterShipping },
    { key: "HOAN_THANH", label: od.filterCompleted },
    { key: "DA_HUY", label: od.filterCancelled },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
      <Header
        dict={dict}
        user={user}
        isLoading={authLoading}
        logout={logout}
        activeCarFilter={activeCarFilter}
        onOpenProfile={() => router.push("/ho-so")}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      {!authLoading && !user ? (
        <>
          <main className="flex-1" />
          <AuthRequiredModal
            isOpen={true}
            title={od.loginTitle}
            description={od.loginDesc}
            redirectPath="/don-hang"
            cancelLabel={dict.nav.home}
            onCancel={() => router.push("/")}
            dict={dict}
          />
        </>
      ) : (
        <main className="flex-1 mx-auto max-w-[1560px] w-full px-4 sm:px-8 xl:px-12 py-6 space-y-6">
          {/* Breadcrumb */}
          <div className="crumbs">
            <Link href="/" className="hover:text-sky-600 transition">
              {dict.nav.home}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-slate-900">{od.breadcrumbOrders}</span>
          </div>

          <PendingReviews />

          {/* Page Header */}
          <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="border-l-4 border-sky-600 pl-4 space-y-1">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                <Package className="h-6 w-6 text-sky-600" />
                <span>{od.title}</span>
              </h1>
              <p className="text-xs text-slate-500">{od.subtitle}</p>
            </div>
            <Link
              href="/phu-tung"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 whitespace-nowrap shrink-0 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition self-start sm:self-auto"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{dict.hoSoPage.shopNow}</span>
            </Link>
          </div>

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                  statusFilter === tab.key
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Orders List */}
          {loadingOrders && orders.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-xs text-slate-500">
              {dict.auth.loading}
            </div>
          ) : loadFailed ? (
            <div className="bg-white rounded-xl border border-rose-200 p-10 text-center space-y-3">
              <p className="text-xs font-semibold text-rose-700">{od.loadError}</p>
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {od.retry}
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-200 p-12 text-center space-y-3">
              <ShoppingBag className="h-10 w-10 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-500">{dict.hoSoPage.noOrders}</p>
              <Link
                href="/phu-tung"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 whitespace-nowrap shrink-0 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition"
              >
                <span>{dict.hoSoPage.shopNow}</span>
              </Link>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs font-semibold text-slate-500">
              {od.emptyFiltered}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.slice(0, visibleCount).map((ord) => (
                <div
                  key={ord.orderCode}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-bold text-sm text-sky-700">
                        #{ord.orderCode}
                      </span>
                      <span className="text-xs text-slate-500">
                        • {new Date(ord.createdAt).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                        ord.status === "DANG_GIAO_2H"
                          ? "bg-sky-100 text-sky-700"
                          : ord.status === "HOAN_THANH"
                          ? "bg-emerald-100 text-emerald-700"
                          : ord.status === "DA_HUY"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {ord.status === "DANG_GIAO_2H" ? (
                        <Truck className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {ord.status === "DANG_GIAO_2H"
                        ? dict.hoSoPage.statusShipping2h
                        : ord.status === "HOAN_THANH"
                        ? dict.hoSoPage.statusDelivered
                        : ord.status === "CHO_THANH_TOAN"
                        ? od.filterPendingPay
                        : ord.status === "DA_HUY"
                        ? dict.hoSoPage.statusCancelled
                        : od.filterProcessing}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {ord.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between gap-3 text-slate-700">
                        <span className="min-w-0 break-words">
                          {item.quantity}x {item.name}{" "}
                          <span className="text-slate-500">({item.oem})</span>
                        </span>
                        <span className="font-bold text-slate-900 shrink-0">
                          {formatVnd(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {ord.status !== "DA_HUY" && (
                    <OrderStatusTracker
                      status={ord.status || "DANG_XU_LY"}
                      dict={dict}
                      className="my-2"
                    />
                  )}

                  <div className="text-xs text-slate-600 space-y-0.5 pt-3 border-t border-slate-100">
                    <p className="break-words">
                      <span className="text-slate-500">{od.shipTo}: </span>
                      {ord.customerName} · {ord.phone} · {ord.address}
                    </p>
                    <p>
                      <span className="text-slate-500">{od.payMethodLabel}: </span>
                      {payLabels[ord.paymentMethod] ?? ord.paymentMethod}
                      {typeof ord.shippingFee === "number" && (
                        <span className="text-slate-500">
                          {" · "}
                          {od.shippingFee}: {ord.shippingFee > 0 ? formatVnd(ord.shippingFee) : od.free}
                        </span>
                      )}
                      {ord.discountAmount ? (
                        <span className="text-slate-500">
                          {" · "}
                          {od.discount}: -{formatVnd(ord.discountAmount)}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-slate-500">{dict.checkout.total}: </span>
                      <span className="font-black text-sky-700 text-sm">
                        {formatVnd(ord.totalAmount)}
                      </span>
                    </div>
                    {ord.status === "CHO_THANH_TOAN" && ord.paymentMethod === "VIETQR" && (
                      <div className="flex flex-wrap items-center gap-2">
                        {ord.transferReportedAt && (
                          <span className="text-xs font-bold text-amber-700">{od.awaitingConfirm}</span>
                        )}
                        {!ord.transferReportedAt && (
                          <button
                            type="button"
                            onClick={() => void togglePay(ord.orderCode)}
                            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                          >
                            {paying?.orderCode === ord.orderCode ? od.hidePay : od.payNow}
                          </button>
                        )}
                      </div>
                    )}
                    {(ord.status || "DANG_XU_LY") === "DANG_XU_LY" && ["COD", "DEBT"].includes(ord.paymentMethod) && (
                      <button
                        type="button"
                        onClick={() => void cancelOrder(ord.orderCode)}
                        className="min-h-[44px] px-4 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold"
                      >
                        {confirmCancel === ord.orderCode ? dict.multiVendorCheckout.cancelAsk : dict.multiVendorCheckout.cancelOrder}
                      </button>
                    )}
                    {ord.status === "HOAN_THANH" && (
                    <Link
                      href={`/bao-hanh?order=${ord.orderCode}`}
                      className="text-xs font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>{dict.hoSoPage.viewWarrantyQr}</span>
                    </Link>
                    )}
                  </div>
                  {paying?.orderCode === ord.orderCode && (
                    <MultiVendorVietQRPanel
                      groupCode={paying.orderCode}
                      groupTotalAmount={paying.totalAmount}
                      subOrders={[paying]}
                      onChanged={() => setReloadTick((n) => n + 1)}
                    />
                  )}
                </div>
              ))}
              {filteredOrders.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  {od.showMore} ({filteredOrders.length - visibleCount})
                </button>
              )}
            </div>
          )}
        </main>
      )}

      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        user={user}
        cartCount={cartCount}
        onOpenProfile={() => router.push("/ho-so")}
      />
    </div>
  );
}
