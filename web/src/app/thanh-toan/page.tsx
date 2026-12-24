"use client";

import { useEffect, useState, Suspense } from "react";
import { useModalDismiss } from "@/hooks/useModalDismiss";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  QrCode,
  Truck,
  Building2,
  Copy,
  Check,
  CreditCard,
  Banknote,
  AlertCircle,
  Clock,
  ArrowRight,
  Package,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { api, Coupon, B2BGarage } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import { useCart, CartItem } from "@/features/cart/useCart";
import {
  getBuyNowItem,
  clearBuyNowItem,
  getSelectedCartIds,
  clearSelectedCartIds,
} from "@/lib/checkoutSession";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import OrderStatusTracker from "@/features/orders/OrderStatusTracker";
import MultiVendorVietQRPanel, { SubOrderPayment } from "@/features/orders/MultiVendorVietQRPanel";
import AuthRequiredModal from "@/features/auth/AuthRequiredModal";

// CheckoutPage handles delivery information, dynamic VietQR generation, and order persistence.
export default function CheckoutPage() {
  return (
    <Suspense>
      <CheckoutPageContent />
    </Suspense>
  );
}

function CheckoutPageContent() {
  const dict = getDictionary("vi");
  const cdict = dict.checkout;
  const router = useRouter();
  const searchParams = useSearchParams();
  const isBuyNow = searchParams.get("mode") === "buy-now";

  const { user, fetchUser, logout, isLoading: authLoading } = useAuth();
  const {
    items,
    isLoaded,
    cartCount,
    removeMultipleFromCart,
  } = useCart();

  const [buyNowItem, setBuyNowItemState] = useState<CartItem | null>(null);
  const [buyNowLoaded, setBuyNowLoaded] = useState(false);
  const [selectedCartIds, setSelectedCartIdsState] = useState<string[] | null>(null);
  const [expressFee, setExpressFee] = useState(45000);
  const [standardFee, setStandardFee] = useState(25000);
  const [freeThreshold, setFreeThreshold] = useState(1000000);
  const [bankCode, setBankCode] = useState("ICB");
  const [bankName, setBankName] = useState(cdict.bankNameValue);
  const [bankAccountNo, setBankAccountNo] = useState(cdict.accountNumberValue);
  const [bankAccountName, setBankAccountName] = useState(cdict.accountNameValue);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [activeCarFilter, setActiveCarFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  // Delivery form states
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("HCM");
  const [vinNote, setVinNote] = useState("");
  const [shippingMethod, setShippingMethod] = useState<"EXPRESS" | "STANDARD">("EXPRESS");
  const [paymentMethod, setPaymentMethod] = useState<"VIETQR" | "COD" | "DEBT">("VIETQR");
  const [b2bGarageEnabled, setB2bGarageEnabled] = useState(true);
  const [b2bGarage, setB2bGarage] = useState<B2BGarage | null>(null);

  // VAT invoice states
  const [requestVat, setRequestVat] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [taxCode, setTaxCode] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [vatEmail, setVatEmail] = useState("");
  const [draftLoadedKey, setDraftLoadedKey] = useState<string | null>(null);
  const [prefilledKey, setPrefilledKey] = useState<string | null>(null);

  // Process & modal states
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [paymentExpiresAtMs, setPaymentExpiresAtMs] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(600);
  const [orderCode, setOrderCode] = useState("");
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderCode: string;
    fullName: string;
    phone: string;
    address: string;
    totalAmount: number;
    paymentMethod: "VIETQR" | "COD" | "DEBT";
    groupCode?: string;
    groupTotalAmount?: number;
    subOrders?: SubOrderPayment[];
  } | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    fetchUser();
    const savedCar = localStorage.getItem("kv_active_car_filter");
    if (savedCar) {
      setActiveCarFilter(savedCar);
    }
    setBuyNowItemState(getBuyNowItem());
    setSelectedCartIdsState(getSelectedCartIds());
    setBuyNowLoaded(true);

    api
      .getSettings()
      .then((res) => {
        if (res?.settings) {
          if (typeof res.settings.express_shipping_fee === "number") {
            setExpressFee(res.settings.express_shipping_fee);
          }
          if (typeof res.settings.standard_shipping_fee === "number") {
            setStandardFee(res.settings.standard_shipping_fee);
          }
          if (typeof res.settings.free_ship_threshold === "number") {
            setFreeThreshold(res.settings.free_ship_threshold);
          }
          if (res.settings.bank_code) setBankCode(res.settings.bank_code);
          if (res.settings.bank_name) setBankName(res.settings.bank_name);
          if (res.settings.bank_account_number) setBankAccountNo(res.settings.bank_account_number);
          if (res.settings.feature_flags?.b2b_garage === false) {
            setB2bGarageEnabled(false);
            setPaymentMethod((prev) => (prev === "DEBT" ? "VIETQR" : prev));
          }
          if (res.settings.bank_account_name) setBankAccountName(res.settings.bank_account_name);
        }
      })
      .catch(() => {});
  }, [fetchUser]);

  const draftKey = `kv_checkout_draft_${user?.id || "guest"}`;

  // Restore unsaved checkout draft before applying profile defaults
  useEffect(() => {
    if (authLoading) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.fullName === "string") setFullName(d.fullName);
        if (typeof d.phone === "string") setPhone(d.phone);
        if (typeof d.address === "string") setAddress(d.address);
        if (typeof d.city === "string") setCity(d.city);
        if (typeof d.vinNote === "string") setVinNote(d.vinNote);
        if (d.shippingMethod === "EXPRESS" || d.shippingMethod === "STANDARD") {
          setShippingMethod(d.shippingMethod);
        }
        if (d.paymentMethod === "VIETQR" || d.paymentMethod === "COD" || (d.paymentMethod === "DEBT" && user?.role === "GARAGE")) {
          setPaymentMethod(d.paymentMethod);
        }
        if (typeof d.requestVat === "boolean") setRequestVat(d.requestVat);
        if (typeof d.companyName === "string") setCompanyName(d.companyName);
        if (typeof d.taxCode === "string") setTaxCode(d.taxCode);
        if (typeof d.companyAddress === "string") setCompanyAddress(d.companyAddress);
        if (typeof d.vatEmail === "string") setVatEmail(d.vatEmail);
      }
    } catch {
      // Ignore malformed draft
    }
    setDraftLoadedKey(draftKey);
  }, [authLoading, draftKey, user?.role]);

  // Persist checkout draft on input changes until order is placed
  useEffect(() => {
    if (draftLoadedKey !== draftKey || isSuccess) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          fullName,
          phone,
          address,
          city,
          vinNote,
          shippingMethod,
          paymentMethod,
          requestVat,
          companyName,
          taxCode,
          companyAddress,
          vatEmail,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    draftLoadedKey,
    draftKey,
    isSuccess,
    fullName,
    phone,
    address,
    city,
    vinNote,
    shippingMethod,
    paymentMethod,
    requestVat,
    companyName,
    taxCode,
    companyAddress,
    vatEmail,
  ]);

  // Pre-fill profile data once per draft so clearing a field is not undone.
  useEffect(() => {
    if (!user || draftLoadedKey !== draftKey || prefilledKey === draftKey) return;
    setPrefilledKey(draftKey);
    if (!fullName && user.full_name) setFullName(user.full_name);
    if (!phone && user.phone) setPhone(user.phone);
    if (user.role === "GARAGE") {
      api
        .getMyGarage()
        .then((res) => setB2bGarage(res?.garage ?? null))
        .catch(() => setB2bGarage(null));
    }
  }, [user, draftLoadedKey, draftKey, prefilledKey, fullName, phone]);
  const checkoutItems: CartItem[] = isBuyNow
    ? buyNowItem
      ? [buyNowItem]
      : []
    : selectedCartIds !== null
    ? items.filter((i) => selectedCartIds.includes(i.id))
    : items;
  const checkoutReady = isBuyNow ? buyNowLoaded : isLoaded;
  const checkoutCount = checkoutItems.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalRetail = checkoutItems.reduce((sum, item) => sum + item.retail_price * item.quantity, 0);
  const subtotalWholesale = checkoutItems.reduce((sum, item) => sum + item.wholesale_price * item.quantity, 0);

  const isGarageUser = user?.role === "GARAGE";
  const subtotal = isGarageUser ? subtotalWholesale : subtotalRetail;
  const isFreeShipping = subtotal >= freeThreshold || isGarageUser;
  const selectedMethodFee = shippingMethod === "EXPRESS" ? expressFee : standardFee;
  const shippingFee = isFreeShipping ? 0 : selectedMethodFee;
  const totalAmount = Math.max(0, subtotal - discountAmount) + shippingFee;

  const handleApplyCoupon = async (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!code) return;
    setCheckingCoupon(true);
    setCouponError(null);
    try {
      const res = await api.validateCoupon({
        code,
        subtotal,
        items: checkoutItems.map((i) => ({
          product_id: i.id.length === 36 ? i.id : undefined,
          tier_id: i.tier_id,
          quantity: i.quantity,
        })),
      });
      if (res.valid && res.coupon) {
        setAppliedCoupon(res.coupon);
        setDiscountAmount(res.discount_amount);
        setCouponInput(res.coupon.code);
      } else {
        setAppliedCoupon(null);
        setDiscountAmount(0);
        setCouponError(cdict.couponInvalid);
      }
    } catch {
      setCouponError(cdict.couponInvalid);
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setDiscountAmount(0);
    setCouponInput("");
    setCouponError(null);
  };

  // Drive 10-minute stock reservation countdown while VietQR modal is open.
  useEffect(() => {
    if (!showQrModal || !paymentExpiresAtMs) return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((paymentExpiresAtMs - Date.now()) / 1000));
      setRemainingSeconds(diff);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [showQrModal, paymentExpiresAtMs]);

  const formatCountdown = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const finalizeCheckoutSource = () => {
    if (isBuyNow) {
      clearBuyNowItem();
      return;
    }
    removeMultipleFromCart(checkoutItems.map((i) => i.id));
    clearSelectedCartIds();
  };

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const validateCheckoutForm = (): string | null => {
    if (!/^(0|\+84)\d{9}$/.test(phone.replace(/[\s.-]/g, ""))) return cdict.phoneInvalid;
    if (!requestVat) return null;
    if (!companyName.trim() || !taxCode.trim()) return cdict.vatRequired;
    if (!/^\d{10}(\d{3})?$/.test(taxCode.replace(/-/g, ""))) return cdict.taxCodeInvalid;
    return null;
  };
  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim() || !phone.trim() || !address.trim()) {
      setErrorMsg(cdict.validationError);
      window.scrollTo({ top: 120, behavior: "smooth" });
      return;
    }
    const failure = validateCheckoutForm();
    if (failure) {
      setErrorMsg(failure);
      window.scrollTo({ top: 120, behavior: "smooth" });
      return;
    }

    setIsSubmitting(true);
    const fullAddress = `${address}, ${city === "HCM" ? cdict.cityHcm : city === "HN" ? cdict.cityHn : cdict.cityOther}`;
    const orderItems = checkoutItems.map((i) => ({
      product_id: i.id.length === 36 ? i.id : undefined,
      tier_id: i.tier_id,
      name: i.name,
      oem: i.oem_number,
      quantity: i.quantity,
      price: isGarageUser ? i.wholesale_price : i.retail_price,
    }));

    let newCode = "";
    let expiresMs = new Date().getTime() + 10 * 60 * 1000;
    let groupCode: string | undefined;
    let groupTotalAmount: number | undefined;
    let subOrders: SubOrderPayment[] | undefined;
    try {
      const res = await api.createOrder({
        customerName: fullName,
        phone,
        address: fullAddress,
        vinNote: vinNote || activeCarFilter,
        paymentMethod,
        shippingMethod,
        couponCode: appliedCoupon?.code || undefined,
        totalAmount,
        items: orderItems,
        vatInfo: requestVat ? { companyName, taxCode, companyAddress, vatEmail } : null,
      });
      const createdOrder = res?.order as
        | (typeof res.order & {
            groupCode?: string;
            groupTotalAmount?: number;
            subOrders?: SubOrderPayment[];
          })
        | undefined;
      if (createdOrder?.orderCode) {
        newCode = createdOrder.orderCode;
      }
      if (createdOrder?.groupCode) groupCode = createdOrder.groupCode;
      if (typeof createdOrder?.groupTotalAmount === "number") {
        groupTotalAmount = createdOrder.groupTotalAmount;
      }
      if (Array.isArray(createdOrder?.subOrders)) {
        subOrders = createdOrder.subOrders;
      }
      if (createdOrder?.paymentExpiresAt) {
        const parsed = Date.parse(createdOrder.paymentExpiresAt);
        if (!Number.isNaN(parsed)) expiresMs = parsed;
      }
      const { toast } = await import("@/components/ui/ToastProvider");
      toast.success(`${dict.toast.orderCreated} (#${newCode})`);
    } catch (err: unknown) {
      const apiErr = err as { code?: string };
      const known: Record<string, string> = {
        ERR_GARAGE_NOT_ELIGIBLE: cdict.payDebtUnavailable,
        ERR_CREDIT_LIMIT_EXCEEDED: cdict.errCreditLimitExceeded,
        ERR_OUT_OF_STOCK: cdict.errOutOfStock,
        ERR_INVALID_COUPON: cdict.errInvalidCoupon,
        INVALID_INPUT: cdict.errInvalidInput,
      };
      const knownMsg = apiErr?.code ? known[apiErr.code] : undefined;
      if (knownMsg) {
        setErrorMsg(knownMsg);
        setIsSubmitting(false);
        window.scrollTo({ top: 120, behavior: "smooth" });
        return;
      }
      const { toast } = await import("@/components/ui/ToastProvider");
      toast.warning(dict.toast.orderFailed);
      setErrorMsg(dict.toast.orderFailed);
      setIsSubmitting(false);
      window.scrollTo({ top: 120, behavior: "smooth" });
      return;
    }

    const isMultiVendor = Boolean(subOrders && subOrders.length > 1);
    setOrderCode(newCode);
    setConfirmedOrder({
      orderCode: newCode,
      fullName,
      phone,
      address: fullAddress,
      totalAmount: groupTotalAmount ?? totalAmount,
      paymentMethod,
      groupCode,
      groupTotalAmount,
      subOrders,
    });

    try {
      localStorage.removeItem(draftKey);
    } catch {
      // Ignore storage error
    }

    setIsSubmitting(false);

    if (paymentMethod === "VIETQR" && !isMultiVendor) {
      setPaymentExpiresAtMs(expiresMs);
      setShowQrModal(true);
    } else {
      finalizeCheckoutSource();
      setIsSuccess(true);
    }
  };

  const handleConfirmTransfer = () => {
    setShowQrModal(false);
    finalizeCheckoutSource();
    setIsSuccess(true);
  };
  // Closing the QR popup keeps the created order, so it must not leave the cart open for a duplicate.
  useModalDismiss(showQrModal, handleConfirmTransfer);

  // VietQR standard URL parameters from admin settings
  const vietQrUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(
    bankAccountNo
  )}-compact2.png?amount=${totalAmount}&addInfo=${encodeURIComponent(
    orderCode
  )}&accountName=${encodeURIComponent(bankAccountName)}`;

  // Guard view while verifying authentication session
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 antialiased flex flex-col justify-center items-center p-6">
        <div className="bg-white border border-slate-200 p-8 rounded-xl shadow-sm text-center max-w-md w-full space-y-4">
          <div className="h-12 w-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto">
            <Package className="h-6 w-6 animate-pulse" />
          </div>
          <p className="text-xs text-slate-500 font-medium">{dict.auth.loading}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
        <Header
          dict={dict}
          user={null}
          isLoading={false}
          logout={logout}
          activeCarFilter={activeCarFilter}
          onOpenProfile={() => {}}
          cartCount={cartCount}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchCategory={searchCategory}
          setSearchCategory={setSearchCategory}
        />
        <main className="flex-1" />
        <AuthRequiredModal
          isOpen={true}
          title={dict.auth.authRequiredTitle}
          description={dict.auth.checkoutAuthDesc}
          redirectPath={isBuyNow ? "/thanh-toan?mode=buy-now" : "/thanh-toan"}
          cancelLabel={isBuyNow ? cdict.breadcrumbCatalog : dict.auth.backToCart}
          onCancel={() =>
            router.push(
              isBuyNow
                ? buyNowItem?.slug
                  ? `/phu-tung/${buyNowItem.slug}`
                  : "/phu-tung"
                : "/gio-hang"
            )
          }
          dict={dict}
        />
        <Footer dict={dict} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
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

      <main className="flex-1 mx-auto max-w-[1560px] w-full px-4 sm:px-8 xl:px-12 py-6">
        {/* Breadcrumb */}
        <div className="crumbs mb-6">
          <Link href="/" className="hover:text-sky-600 transition">
            {cdict.breadcrumbHome}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          {isBuyNow ? (
            <>
              <Link href="/phu-tung" className="hover:text-sky-600 transition">
                {cdict.breadcrumbCatalog}
              </Link>
              {buyNowItem && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  <Link
                    href={`/phu-tung/${buyNowItem.slug}`}
                    className="hover:text-sky-600 transition max-w-[220px] truncate"
                  >
                    {buyNowItem.name}
                  </Link>
                </>
              )}
            </>
          ) : (
            <Link href="/gio-hang" className="hover:text-sky-600 transition">
              {cdict.breadcrumbCart}
            </Link>
          )}
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          <span className="font-semibold text-slate-900">{cdict.breadcrumbCheckout}</span>
        </div>

        {/* Success Screen */}
        {isSuccess ? (
          <div
            className={`${
              confirmedOrder?.subOrders && confirmedOrder.subOrders.length > 1
                ? "max-w-4xl"
                : "max-w-xl"
            } mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-10 text-center shadow-xs`}
          >
            <div className="h-16 w-16 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 mb-1">
              {cdict.orderSuccessTitle}
            </h1>
            <p className="text-xs text-slate-500 mb-4">
              {cdict.orderSuccessSubtitle}{" "}
              <span className="font-mono font-bold text-sky-600 text-sm">
                {confirmedOrder?.groupCode ?? confirmedOrder?.orderCode ?? orderCode}
              </span>
            </p>

            {/* Live Order Dispatch Progress Tracker */}
            <OrderStatusTracker
              status={(confirmedOrder?.paymentMethod ?? paymentMethod) === "VIETQR" ? "CHO_THANH_TOAN" : "DANG_XU_LY"}
              dict={dict}
              className="mb-6 text-left"
            />

            {confirmedOrder?.subOrders && confirmedOrder.subOrders.length > 1 && (
              <div className="mb-6">
                <MultiVendorVietQRPanel
                  groupCode={confirmedOrder.groupCode ?? confirmedOrder.orderCode}
                  groupTotalAmount={confirmedOrder.groupTotalAmount ?? confirmedOrder.totalAmount}
                  subOrders={confirmedOrder.subOrders}
                />
              </div>
            )}

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 text-left text-xs space-y-2 mb-6">
              <div className="flex justify-between">
                <span className="text-slate-500">{cdict.customerLabel}</span>
                <span className="font-bold text-slate-900">{confirmedOrder?.fullName ?? fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{cdict.phoneLabel}</span>
                <span className="font-bold text-slate-900">{confirmedOrder?.phone ?? phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{cdict.addressLabel}</span>
                <span className="font-bold text-slate-900 text-right">{confirmedOrder?.address ?? address}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="font-bold text-slate-900">{cdict.total}:</span>
                <span className="font-black text-sky-600 text-sm">
                  {formatVnd(confirmedOrder?.totalAmount ?? totalAmount)}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              {(confirmedOrder?.paymentMethod ?? paymentMethod) === "VIETQR"
                ? cdict.orderSuccessDescPending
                : cdict.orderSuccessDesc}
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/don-hang"
                className="flex-1 min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-sm"
              >
                <span>{cdict.trackOrderBtn}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/"
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center transition"
              >
                <span>{cdict.backToHome}</span>
              </Link>
            </div>
          </div>
        ) : checkoutReady && checkoutItems.length === 0 ? (
          /* Empty Redirection */
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-md mx-auto shadow-xs">
            <h2 className="text-base font-bold text-slate-900 mb-2">{cdict.emptyTitle}</h2>
            <p className="text-xs text-slate-500 mb-4">{cdict.emptyDesc}</p>
            <Link
              href="/phu-tung"
              className="inline-flex px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
            >
              {cdict.emptyBtn}
            </Link>
          </div>
        ) : (
          /* Two-Column Checkout Form */
          <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Input Sections (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-3 text-rose-900 text-xs shadow-xs">
                  <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* 1. Delivery Info */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <Truck className="h-4 w-4 text-sky-600" />
                    <span>{cdict.shippingSection}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{cdict.shippingSubtitle}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {cdict.fullName} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={cdict.fullNamePlaceholder}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {cdict.phone} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={cdict.phonePlaceholder}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {cdict.city}
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden bg-white"
                  >
                    <option value="HCM">{cdict.cityHcm}</option>
                    <option value="HN">{cdict.cityHn}</option>
                    <option value="OTHER">{cdict.cityOther}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {cdict.address} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={cdict.addressPlaceholder}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {cdict.vinNote}
                  </label>
                  <input
                    type="text"
                    value={vinNote}
                    onChange={(e) => setVinNote(e.target.value)}
                    placeholder={cdict.vinNotePlaceholder}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                  />
                  {activeCarFilter && (
                    <span className="text-[11px] text-sky-700 mt-1 block font-medium">
                      {cdict.fitmentNotice.replace("{car}", activeCarFilter)}
                    </span>
                  )}
                </div>

                {/* Shipping speed selection */}
                <div className="pt-2">
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    {cdict.shippingMethod}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                        shippingMethod === "EXPRESS"
                          ? "border-sky-500 bg-sky-50/50 ring-1 ring-sky-500"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="shippingMethod"
                        checked={shippingMethod === "EXPRESS"}
                        onChange={() => setShippingMethod("EXPRESS")}
                        className="mt-0.5 text-sky-600 focus:ring-sky-500"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 block">
                            {cdict.shippingExpress}
                          </span>
                          <span className="text-xs font-black text-sky-700">
                            {isFreeShipping ? cdict.free : formatVnd(expressFee)}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">
                          {cdict.shippingExpressDesc}
                        </span>
                      </div>
                    </label>

                    <label
                      className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                        shippingMethod === "STANDARD"
                          ? "border-sky-500 bg-sky-50/50 ring-1 ring-sky-500"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <input
                        type="radio"
                        name="shippingMethod"
                        checked={shippingMethod === "STANDARD"}
                        onChange={() => setShippingMethod("STANDARD")}
                        className="mt-0.5 text-sky-600 focus:ring-sky-500"
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 block">
                            {cdict.shippingStandard}
                          </span>
                          <span className="text-xs font-black text-slate-700">
                            {isFreeShipping ? cdict.free : formatVnd(standardFee)}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">
                          {cdict.shippingStandardDesc}
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* 2. Payment Method */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-sky-600" />
                    <span>{cdict.paymentSection}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{cdict.paymentSubtitle}</p>
                </div>

                <div className="space-y-3">
                  <label
                    className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
                      paymentMethod === "VIETQR"
                        ? "border-sky-500 bg-sky-50/50 ring-1 ring-sky-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === "VIETQR"}
                      onChange={() => setPaymentMethod("VIETQR")}
                      className="mt-1 text-sky-600 focus:ring-sky-500"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <QrCode className="h-4 w-4 text-sky-600" />
                        <span className="text-xs font-bold text-slate-900">
                          {cdict.payVietQR}
                        </span>
                        <span className="whitespace-nowrap shrink-0 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-sm bg-sky-600 text-white">
                          {cdict.recommendedBadge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {cdict.payVietQRDesc}
                      </p>
                    </div>
                  </label>

                  <label
                    className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
                      paymentMethod === "COD"
                        ? "border-sky-500 bg-sky-50/50 ring-1 ring-sky-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === "COD"}
                      onChange={() => setPaymentMethod("COD")}
                      className="mt-1 text-sky-600 focus:ring-sky-500"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Banknote className="h-4 w-4 text-emerald-600" />
                        <span className="text-xs font-bold text-slate-900">
                          {cdict.payCOD}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                        {cdict.payCODDesc}
                      </p>
                    </div>
                  </label>

                  {b2bGarageEnabled && isGarageUser && (() => {
                    const remainingCredit = b2bGarage
                      ? Math.max(0, b2bGarage.credit_limit - b2bGarage.current_debt)
                      : 0;
                    const isActiveGarage = b2bGarage?.status === "ACTIVE";
                    const canPayDebt = Boolean(isActiveGarage && remainingCredit >= totalAmount);
                    return (
                      <label
                        className={`p-4 rounded-xl border transition flex items-start gap-3 ${
                          !canPayDebt
                            ? "opacity-60 cursor-not-allowed border-slate-200 bg-slate-50"
                            : paymentMethod === "DEBT"
                            ? "cursor-pointer border-sky-500 bg-sky-50/50 ring-1 ring-sky-500"
                            : "cursor-pointer border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          disabled={!canPayDebt}
                          checked={paymentMethod === "DEBT"}
                          onChange={() => setPaymentMethod("DEBT")}
                          className="mt-1 text-sky-600 focus:ring-sky-500"
                        />
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Building2 className="h-4 w-4 text-amber-600" />
                              <span className="text-xs font-bold text-slate-900">
                                {cdict.payDebt}
                              </span>
                            </div>
                            {isActiveGarage && (
                              <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
                                {cdict.payDebtRemaining.replace("{amount}", formatVnd(remainingCredit))}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                            {!isActiveGarage
                              ? cdict.payDebtUnavailable
                              : remainingCredit < totalAmount
                              ? cdict.payDebtExceeded.replace("{amount}", formatVnd(remainingCredit))
                              : cdict.payDebtDesc}
                          </p>
                        </div>
                      </label>
                    );
                  })()}
                </div>
              </div>

              {/* 3. VAT Invoice Option */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-slate-900 select-none">
                  <input
                    type="checkbox"
                    checked={requestVat}
                    onChange={(e) => setRequestVat(e.target.checked)}
                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 h-4 w-4"
                  />
                  <span>{cdict.vatCheckbox}</span>
                </label>

                {requestVat && (
                  <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {cdict.companyName}
                      </label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder={cdict.companyNamePlaceholder}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {cdict.taxCode}
                      </label>
                      <input
                        type="text"
                        value={taxCode}
                        onChange={(e) => setTaxCode(e.target.value)}
                        placeholder={cdict.taxCodePlaceholder}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {cdict.vatEmail}
                      </label>
                      <input
                        type="email"
                        value={vatEmail}
                        onChange={(e) => setVatEmail(e.target.value)}
                        placeholder={cdict.vatEmailPlaceholder}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {cdict.companyAddress}
                      </label>
                      <input
                        type="text"
                        value={companyAddress}
                        onChange={(e) => setCompanyAddress(e.target.value)}
                        placeholder={cdict.companyAddressPlaceholder}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Order Summary (5 cols, Sticky) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs sticky top-28 space-y-5">
                <h3 className="text-base font-black text-slate-900 tracking-tight pb-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span>{cdict.orderSummary}</span>
                    {isBuyNow && (
                      <span className="whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200">
                        {cdict.buyNowBadge}
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    {cdict.itemsCount.replace("{count}", checkoutCount.toString())}
                  </span>
                </h3>

                {/* Items Mini List */}
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto pr-1">
                  {checkoutItems.map((item) => (
                    <div key={item.id} className="py-2.5 flex justify-between gap-3 text-xs">
                      <div>
                        <span className="font-bold text-slate-900 block leading-tight">
                          {item.name}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          OEM: {item.oem_number} • SL: {item.quantity}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 shrink-0">
                        {formatVnd(
                          (isGarageUser ? item.wholesale_price : item.retail_price) * item.quantity
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Coupon Input */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    {cdict.couponSection}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder={cdict.couponPlaceholder}
                      disabled={Boolean(appliedCoupon)}
                      className="flex-1 h-9 px-3 rounded-xl border border-slate-300 text-xs font-mono uppercase focus:ring-2 focus:ring-sky-500 focus:outline-hidden disabled:bg-slate-100"
                    />
                    {appliedCoupon ? (
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="px-3 h-9 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                      >
                        {cdict.removeCoupon}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleApplyCoupon()}
                        disabled={checkingCoupon || !couponInput.trim()}
                        className="px-3.5 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold transition"
                      >
                        {cdict.applyCoupon}
                      </button>
                    )}
                  </div>
                  {couponError && (
                    <p className="text-[11px] font-semibold text-rose-600">{couponError}</p>
                  )}
                </div>

                {/* Pricing Calculation */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>{cdict.subtotal}</span>
                    <span className="font-bold text-slate-900">{formatVnd(subtotal)}</span>
                  </div>
                  {discountAmount > 0 && appliedCoupon && (
                    <div className="flex justify-between text-emerald-700">
                      <span>
                        {cdict.discountLabel} ({appliedCoupon.code})
                      </span>
                      <span className="font-bold">-{formatVnd(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>{cdict.shippingFee}</span>
                    <span className="font-bold text-emerald-600">
                      {isFreeShipping ? cdict.free : formatVnd(shippingFee)}
                    </span>
                  </div>
                </div>

                {/* Total */}
                <div className="pt-3 border-t border-slate-100 flex items-end justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">{cdict.total}</span>
                    <span className="text-[10px] text-slate-500">{cdict.vatIncluded}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-black text-sky-600 tracking-tight">
                      {formatVnd(totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-sm flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>{cdict.processing}</span>
                  ) : (
                    <>
                      <span>{cdict.btnPlaceOrder}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                {/* KV Guarantees */}
                <div className="pt-3 border-t border-slate-100 space-y-2 text-[11px] text-slate-500">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{cdict.guaranteeOem}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-sky-600 shrink-0" />
                    <span>{cdict.guaranteeVin}</span>
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* VietQR Modal */}
        {showQrModal && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && handleConfirmTransfer()}
          >
            <div className="bg-white rounded-xl max-w-lg max-h-[92vh] overflow-y-auto w-full p-6 sm:p-8 shadow-lg border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
              <div className="text-center pb-4 border-b border-slate-100">
                <h3 className="text-lg font-black text-slate-900">
                  {cdict.vietqrModalTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {cdict.vietqrModalSubtitle}
                </p>
                <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{cdict.paymentCountdown}</span>
                  <span className="font-mono font-black">{formatCountdown(remainingSeconds)}</span>
                </div>
              </div>

              {/* QR Image Container */}
              <div className="my-5 p-4 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col items-center justify-center">
                { }
                <img
                  src={vietQrUrl}
                  alt={cdict.vietQrAlt}
                  className="w-56 h-auto rounded-xl shadow-xs"
                />
                <span className="text-[10px] text-slate-500 mt-2">
                  {cdict.vietqrStandard}
                </span>
              </div>

              {/* Transfer Details Card */}
              <div className="space-y-2.5 text-xs bg-slate-50/60 p-4 rounded-xl border border-slate-200/60 mb-5">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">{cdict.bankName}:</span>
                  <span className="font-bold text-slate-900 text-right">{bankName}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">{cdict.accountNumber}:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-sky-700 text-sm">
                      {bankAccountNo}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(bankAccountNo, "account")}
                      className="text-slate-500 hover:text-sky-600 p-1 rounded transition"
                      title={cdict.copy}
                    >
                      {copiedField === "account" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">{cdict.accountName}:</span>
                  <span className="font-bold text-slate-900 text-right">{bankAccountName}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">{cdict.transferAmount}:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-black text-rose-600 text-sm">
                      {formatVnd(totalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(totalAmount.toString(), "amount")}
                      className="text-slate-500 hover:text-sky-600 p-1 rounded transition"
                      title={cdict.copy}
                    >
                      {copiedField === "amount" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-500">{cdict.transferContent}:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-sky-700">{orderCode}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(orderCode, "content")}
                      className="text-slate-500 hover:text-sky-600 p-1 rounded transition"
                      title={cdict.copy}
                    >
                      {copiedField === "content" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Confirmation CTA */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleConfirmTransfer}
                  className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow-sm"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{cdict.confirmTransferred}</span>
                </button>
                <p className="text-[10px] text-center text-slate-500">
                  {cdict.waitingPayment}
                </p>
              </div>
            </div>
          </div>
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
