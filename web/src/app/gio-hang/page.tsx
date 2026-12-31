"use client";

import { useFeature } from "@/features/settings/useFeature";
import { shippingTotal } from "@/lib/shipping.mjs";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  ShoppingBag,
  Plus,
  Minus,
  AlertTriangle,
  Car,
  Package,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { api } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { getSelectedCartIds, setSelectedCartIds } from "@/lib/checkoutSession";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";

const CHECKBOX = "h-4 w-4 shrink-0 cursor-pointer accent-sky-600";
const ROW =
  "grid-cols-[16px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 md:grid-cols-[16px_minmax(0,1fr)_130px_130px_130px_70px]";

// CartPage renders shopping cart with real-time vehicle fitment warnings.
export default function CartPage() {
  const dict = getDictionary("vi");
  const cdict = dict.cart;
  const router = useRouter();
  const { user, fetchUser, logout, isLoading: authLoading } = useAuth();
  const {
    items,
    isLoaded,
    cartCount,
    updateQuantity,
    removeFromCart,
    removeMultipleFromCart,
    clearCart,
    checkFitment,
  } = useCart();

  const [activeCarFilter, setActiveCarFilter] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionReady, setSelectionReady] = useState(false);
  const [expressFee, setExpressFee] = useState(45000);
  const [freeThreshold, setFreeThreshold] = useState(1000000);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  const b2b = useFeature("b2b_garage");

  useEffect(() => {
    fetchUser();
    const savedCar = localStorage.getItem("kv_active_car_filter");
    if (savedCar) {
      setActiveCarFilter(savedCar);
    }
    api
      .getSettings()
      .then((res) => {
        const st = res?.settings;
        if (typeof st?.express_shipping_fee === "number") setExpressFee(st.express_shipping_fee);
        if (typeof st?.free_ship_threshold === "number") setFreeThreshold(st.free_ship_threshold);
      })
      .catch(() => {});
  }, [fetchUser]);

  // Keep selected item IDs valid and default to all items on initial load.
  useEffect(() => {
    if (!isLoaded) return;
    const validIds = new Set(items.map((i) => i.id));
    if (!selectionReady) {
      const saved = getSelectedCartIds();
      const initial = saved ? saved.filter((id) => validIds.has(id)) : items.map((i) => i.id);
      setSelectedIds(initial);
      setSelectionReady(true);
      return;
    }
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [isLoaded, items, selectionReady]);

  const toggleSelectAll = () => {
    const next = selectedIds.length === items.length ? [] : items.map((i) => i.id);
    setSelectedIds(next);
    setSelectedCartIds(next);
  };

  const toggleSelectItem = (id: string) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((itemId) => itemId !== id)
      : [...selectedIds, id];
    setSelectedIds(next);
    setSelectedCartIds(next);
  };

  const handleRemoveSelected = () => {
    if (selectedIds.length === 0) return;
    removeMultipleFromCart(selectedIds);
    setSelectedIds([]);
    setSelectedCartIds([]);
  };

  const handleProceedToCheckout = () => {
    if (selectedIds.length === 0) return;
    setSelectedCartIds(selectedIds);
    router.push(user ? "/thanh-toan" : "/dang-nhap?redirect=/thanh-toan");
  };

  const selectedItems = items.filter((i) => selectedIds.includes(i.id));
  const selectedCount = selectedItems.reduce((sum, i) => sum + i.quantity, 0);
  const selectedRetail = selectedItems.reduce((sum, i) => sum + i.retail_price * i.quantity, 0);
  const selectedWholesale = selectedItems.reduce((sum, i) => sum + i.wholesale_price * i.quantity, 0);

  const isGarageUser = user?.role === "GARAGE" && b2b;
  const subtotal = isGarageUser ? selectedWholesale : selectedRetail;
  const wholesaleSavings = selectedRetail - selectedWholesale;

  // Same fee rules as checkout, which reads them from site settings.
  const shippingFee = isGarageUser ? 0 : shippingTotal(selectedItems, freeThreshold, expressFee);
  const isFreeShipping = selectedItems.length > 0 && shippingFee === 0;
  const totalAmount = subtotal + shippingFee;

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  const allSelected = items.length > 0 && selectedIds.length === items.length;
  const gradeLabel = (grade: string) =>
    grade === "OEM_GENUINE" ? cdict.gradeOEM : grade === "GENUINE" ? cdict.gradeGenuine : cdict.gradeAftermarket;

  // Count items incompatible with active garage car
  const incompatibleItems = items.filter(
    (item) => checkFitment(item, activeCarFilter) === "INCOMPATIBLE"
  );

  return (
    <div className="min-h-screen bg-canvas flex flex-col text-slate-900">
      <Header
        dict={dict}
        user={user}
        isLoading={authLoading}
        logout={logout}
        activeCarFilter={activeCarFilter}
        onOpenProfile={() => {
          router.push("/ho-so");
        }}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      <main className="flex-1 mx-auto max-w-page w-full px-3 sm:px-5 py-4">
        <div className="crumbs mb-4">
          <Link href="/" className="hover:text-sky-600 transition">
            {cdict.breadcrumbHome}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-slate-900">{cdict.breadcrumbCart}</span>
        </div>
        <h1 className="sr-only">{cdict.title}</h1>

        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-slate-800">
          <Car className="h-5 w-5 shrink-0 text-amber-700" />
          <span className="min-w-0 flex-1 basis-56">
            {activeCarFilter ? `${cdict.activeCarBanner}: ${activeCarFilter}` : cdict.noActiveCar}
          </span>
          <Link href="/ho-so" className="flex items-center text-sky-700 hover:underline">
            {activeCarFilter ? cdict.changeCar : cdict.selectCarNow}
          </Link>
        </div>

        {isLoaded && items.length === 0 ? (
          <div className="bg-white shadow-sm rounded-xl p-10 sm:p-16 text-center ">
            <div className="h-20 w-20 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-5">
              <ShoppingBag className="h-10 w-10" />
            </div>
            <h2 className="text-lg font-black text-slate-900 mb-2">
              {cdict.emptyTitle}
            </h2>
            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              {cdict.emptyDesc}
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 whitespace-nowrap rounded-xl bg-sky-600 hover:bg-sky-800 text-white text-xs font-black transition shadow-sm"
            >
              <span>{cdict.emptyAction}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            {activeCarFilter && incompatibleItems.length > 0 && (
              <div role="alert" className="mb-3 flex items-start gap-3 border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <p className="font-bold">{cdict.incompatibleAlertTitle}</p>
                  <p>
                    {cdict.incompatibleAlertDesc
                      .replace("{count}", incompatibleItems.length.toString())
                      .replace("{car}", activeCarFilter)}
                  </p>
                </div>
              </div>
            )}

            <div className={`${ROW} mb-3 hidden bg-white py-4 text-sm text-slate-500 shadow-sm md:grid`}>
              <input
                type="checkbox"
                aria-label={cdict.selectAll.replace("{count}", String(items.length))}
                checked={allSelected}
                onChange={toggleSelectAll}
                className={CHECKBOX}
              />
              <span className="text-slate-900">{cdict.colProduct}</span>
              <span className="text-center">{cdict.colUnitPrice}</span>
              <span className="text-center">{cdict.quantity}</span>
              <span className="text-center">{cdict.colAmount}</span>
              <span className="text-center">{cdict.colActions}</span>
            </div>

            <div className="divide-y divide-slate-100 bg-white shadow-sm">
              {items.map((item) => {
                const fitStatus = checkFitment(item, activeCarFilter);
                const itemPrice = isGarageUser ? item.wholesale_price : item.retail_price;
                return (
                  <div key={item.id} className={`${ROW} grid py-4 text-sm`}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      onChange={() => toggleSelectItem(item.id)}
                      aria-label={item.name}
                      className={CHECKBOX}
                    />
                    <div className="flex min-w-0 gap-3">
                      <Link
                        href={`/phu-tung/${item.slug}`}
                        aria-label={item.name}
                        className="flex h-20 w-20 shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-300"
                      >
                        {item.image_url ? (
                          <img src={item.image_url} alt="" className="h-full w-full object-contain" />
                        ) : (
                          <Package className="h-8 w-8" strokeWidth={1} />
                        )}
                      </Link>
                      <div className="min-w-0">
                        <Link href={`/phu-tung/${item.slug}`} className="line-clamp-2 break-words text-slate-900 hover:text-sky-700">
                          {item.name}
                        </Link>
                        <p className="mt-1 text-xs text-slate-500">
                          {gradeLabel(item.grade)} · {item.oem_number} · {cdict.warranty.replace("{months}", item.warranty_months.toString())}
                        </p>
                        {fitStatus === "COMPATIBLE" ? (
                          <p className="mt-1 text-xs text-emerald-700">{cdict.compatibleBadge}</p>
                        ) : fitStatus === "INCOMPATIBLE" ? (
                          <p title={cdict.incompatibleDetail} className="mt-1 text-xs text-rose-700">
                            {cdict.incompatibleBadge.replace("{car}", activeCarFilter)}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-slate-500">{cdict.unknownBadge}</p>
                        )}
                      </div>
                    </div>
                    <div className="col-start-2 tabular-nums md:col-start-auto md:text-center">
                      {formatVnd(itemPrice)}
                      {isGarageUser && <span className="block text-xs text-amber-700">{cdict.wholesaleBadge}</span>}
                    </div>
                    <div className="col-start-2 md:col-start-auto md:justify-self-center">
                      <div className="inline-flex items-center border border-slate-300 bg-white">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-100"
                          title={cdict.decrease}
                          aria-label={cdict.decrease}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-12 border-x border-slate-300 py-1.5 text-center tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                          title={cdict.increase}
                          aria-label={cdict.increase}
                          disabled={item.quantity >= (item.stock_quantity || 999)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="col-start-2 font-bold tabular-nums text-sky-700 md:col-start-auto md:text-center">
                      {formatVnd(itemPrice * item.quantity)}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id)}
                      className="col-start-2 justify-self-start text-slate-700 hover:text-rose-600 md:col-start-auto md:justify-self-center"
                    >
                      {cdict.remove}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="sticky bottom-[calc(57px+env(safe-area-inset-bottom))] z-30 mt-3 bg-white shadow-[0_-3px_10px_rgb(0_0_0/0.08)] md:bottom-0">
              <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-b border-dashed border-slate-200 px-4 py-2.5 text-xs text-slate-600 sm:text-sm">
                <span>
                  {cdict.subtotal}: <span className="tabular-nums text-slate-900">{formatVnd(subtotal)}</span>
                </span>
                {isGarageUser && wholesaleSavings > 0 && (
                  <span className="text-amber-700">
                    {cdict.wholesaleBadge}: -{formatVnd(wholesaleSavings)}
                  </span>
                )}
                <span title={cdict.shippingNote}>
                  {cdict.shippingFee}:{" "}
                  <span className="text-slate-900">{isFreeShipping ? cdict.shippingFree : formatVnd(shippingFee)}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm">
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className={CHECKBOX} />
                  {cdict.selectAll.replace("{count}", String(items.length))}
                </label>
                {selectedIds.length > 0 && (
                  <button type="button" onClick={handleRemoveSelected} className="hidden hover:text-rose-600 md:block">
                    {cdict.removeSelected}
                  </button>
                )}
                <button type="button" onClick={clearCart} className="hidden hover:text-rose-600 md:block">
                  {cdict.clearCart}
                </button>
                <div className="ml-auto text-right">
                  <span>
                    {cdict.total} ({selectedCount} {cdict.itemUnitSuffix}):{" "}
                  </span>
                  <span className="text-xl font-bold tabular-nums text-sky-700">{formatVnd(totalAmount)}</span>
                  <span className="block text-xs text-slate-500">{cdict.vatIncluded}</span>
                </div>
                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  disabled={selectedItems.length === 0}
                  className="min-h-[44px] w-full bg-sky-600 px-8 text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 sm:w-auto"
                >
                  {selectedItems.length === 0 ? cdict.selectAtLeastOne : user ? cdict.checkoutBtn : cdict.loginToCheckout}
                </button>
              </div>
            </div>

            <ul className="mt-4 grid gap-x-6 gap-y-2 bg-white px-4 py-4 text-xs text-slate-600 shadow-sm sm:grid-cols-2">
              {[cdict.guarantee1, cdict.guarantee2, cdict.guarantee3, cdict.guarantee4].map((text) => (
                <li key={text} className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-sky-600" />
                  {text}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>

      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        user={user}
        cartCount={cartCount}
        onOpenProfile={() => {
          router.push("/ho-so");
        }}
      />
    </div>
  );
}
