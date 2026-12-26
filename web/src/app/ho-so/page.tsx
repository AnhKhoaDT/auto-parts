"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Car,
  User as UserIcon,
  ShoppingBag,
  Wrench,
  ChevronRight,
  MessageSquare,
  History,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi, api, UserVehicle, quoteApi, QuoteRequest, sessionFlag } from "@/lib/api";
import { saveActiveCarFilter, clearActiveCarFilter } from "@/lib/carFilter";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import GarageVehicleTab from "@/features/garage/GarageVehicleTab";
import UserProfileTab from "@/features/garage/UserProfileTab";
import OrdersHistoryTab, { UserOrder } from "@/features/garage/OrdersHistoryTab";
import MaintenanceBookTab from "@/features/garage/MaintenanceBookTab";
import QuoteHistoryTab from "@/features/garage/QuoteHistoryTab";
import ActivityTab from "@/features/garage/ActivityTab";
import AuthRequiredModal from "@/features/auth/AuthRequiredModal";
import { useFeature } from "@/features/settings/useFeature";

type TabKey = "garage" | "profile" | "orders" | "maintenance" | "quotes" | "activity";

// HoSoPage renders member profile and composes decoupled garage and operations tabs.
export default function HoSoPage() {
  const dict = getDictionary("vi");
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs text-slate-500">{dict.auth.loading}</div>}>
      <HoSoContent />
    </Suspense>
  );
}

function HoSoContent() {
  const b2b = useFeature("b2b_garage");
  const dict = getDictionary("vi");
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get("tab") as TabKey | null;

  const { user, fetchUser, logout, isLoading } = useAuth();
  const { cartCount } = useCart();

  const [activeTab, setActiveTab] = useState<TabKey>(urlTab || "garage");
  const [vehicles, setVehicles] = useState<UserVehicle[]>([]);
  const [activeCarFilter, setActiveCarFilter] = useState<string>("");
  const [userOrders, setUserOrders] = useState<UserOrder[]>([]);
  const [userQuotes, setUserQuotes] = useState<QuoteRequest[]>([]);
  const [fastQuoteEnabled, setFastQuoteEnabled] = useState(true);

  useEffect(() => {
    catalogApi
      .getSettings()
      .then((res) => {
        if (res?.settings?.feature_flags?.b2b_garage !== true || res.settings.feature_flags.b2b_fast_quote === false) {
          setFastQuoteEnabled(false);
          setActiveTab((prev) => (prev === "quotes" ? "garage" : prev));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (urlTab && urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);

  const handleTabChange = (newTab: TabKey) => {
    setActiveTab(newTab);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", newTab);
    router.replace(`/ho-so?${sp.toString()}`);
  };

  // Search states for header
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  useEffect(() => {
    fetchUser();
    // eslint-disable-next-line react-hooks/immutability
    loadGarageVehicles();
    if (!sessionFlag.get()) return;
    api
      .getMyOrders()
      .then((res) => {
        setUserOrders((res?.orders as UserOrder[]) || []);
      })
      .catch(() => {
        setUserOrders([]);
      });
    quoteApi
      .getMyQuotes()
      .then((res) => setUserQuotes(res?.quotes ?? []))
      .catch(() => setUserQuotes([]));
  }, [fetchUser]);

  // loadGarageVehicles pulls cars from backend when authenticated or falls back to localStorage.
  const loadGarageVehicles = async () => {
    try {
      if (!sessionFlag.get()) throw new Error("guest");
      const res = await catalogApi.getUserVehicles();
      if (res?.vehicles && res.vehicles.length > 0) {
        setVehicles(res.vehicles);
        const savedFilter = localStorage.getItem("kv_active_car_filter");
        if (savedFilter) {
          setActiveCarFilter(savedFilter);
        } else {
          const def = res.vehicles.find((v) => v.is_default) || res.vehicles[0];
          const defStr = `${def.make} ${def.model} (${def.year}) ${def.engine}`;
          setActiveCarFilter(defStr);
          saveActiveCarFilter(defStr, {
            year: String(def.year),
            make: def.make,
            model: def.model,
            engine: def.engine,
          });
        }
        return;
      }
    } catch {
      // Fallback to local storage for guests or offline mode
    }

    const saved = localStorage.getItem("kv_garage_vehicles");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setVehicles(parsed);
        const savedFilter = localStorage.getItem("kv_active_car_filter");
        if (savedFilter) {
          setActiveCarFilter(savedFilter);
        } else if (parsed.length > 0) {
          const def = parsed.find((v: UserVehicle) => v.is_default) || parsed[0];
          const defStr = `${def.make} ${def.model} (${def.year}) ${def.engine}`;
          setActiveCarFilter(defStr);
        } else {
          setActiveCarFilter("");
        }
      } catch {
        // Ignore JSON error
      }
    }
  };

  const handleAddCar = async (newCar: {
    make: string;
    model: string;
    year: number;
    engine: string;
    license_plate?: string;
    vin?: string;
    nickname?: string;
  }) => {
    const payload = {
      ...newCar,
      is_default: vehicles.length === 0,
    };

    if (user) {
      const res = await catalogApi.addUserVehicle(payload);
      setVehicles((prev) => [res.vehicle, ...prev]);
    } else {
      const carRecord: UserVehicle = {
        id: `local-${Date.now()}`,
        user_id: "guest",
        ...payload,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const updated = [carRecord, ...vehicles];
      setVehicles(updated);
      localStorage.setItem("kv_garage_vehicles", JSON.stringify(updated));
    }
  };

  const handleDeleteCar = async (id: string) => {
    try {
      if (user && !id.startsWith("local-")) {
        await catalogApi.deleteUserVehicle(id);
      }
      const updated = vehicles.filter((v) => v.id !== id);
      setVehicles(updated);
      localStorage.setItem("kv_garage_vehicles", JSON.stringify(updated));
      if (updated.length === 0) {
        setActiveCarFilter("");
        clearActiveCarFilter();
      }
    } catch {
      // Ignore deletion failure
    }
  };

  const handleApplyCar = async (carString: string) => {
    setActiveCarFilter(carString);
    const matched = vehicles.find(
      (v) => `${v.make} ${v.model} (${v.year}) ${v.engine}`.trim() === carString.trim()
    );
    saveActiveCarFilter(
      carString,
      matched
        ? {
            year: String(matched.year),
            make: matched.make,
            model: matched.model,
            engine: matched.engine,
          }
        : undefined
    );
  };

  // Guard view while verifying authentication session
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 antialiased flex flex-col justify-center items-center p-6">
        <div className="bg-white border border-slate-200 p-8 rounded-xl shadow-sm text-center max-w-md w-full space-y-4">
          <div className="h-12 w-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mx-auto">
            <UserIcon className="h-6 w-6 animate-pulse" />
          </div>
          <p className="text-xs text-slate-500 font-medium">{dict.auth.loading}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 antialiased flex flex-col md:pb-12">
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
          description={dict.auth.hoSoAuthDesc}
          redirectPath="/ho-so"
          cancelLabel={dict.auth.cancelOrLater}
          onCancel={() => router.push("/")}
          dict={dict}
        />
        <Footer dict={dict} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased flex flex-col md:pb-12">
      <Header
        dict={dict}
        user={user}
        isLoading={isLoading}
        logout={logout}
        activeCarFilter={activeCarFilter}
        onOpenProfile={() => handleTabChange("profile")}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      <main className="flex-1 mx-auto w-full max-w-[1560px] px-4 sm:px-8 xl:px-12 py-6">
        {/* Breadcrumb Navigation */}
        <div className="crumbs mb-6">
          <Link href="/" className="hover:text-sky-600 transition">
            {dict.nav.home}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          {activeTab === "quotes" ? (
            <>
              <Link href="/bao-gia-si" className="hover:text-sky-600 transition">
                {dict.fastQuote.breadcrumbQuote}
              </Link>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="font-semibold text-slate-900">{dict.fastQuote.breadcrumbHistory}</span>
            </>
          ) : (
            <span className="font-semibold text-slate-900">{dict.hoSoPage.title}</span>
          )}
        </div>

        {/* Member Header Card */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 mb-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-xl bg-sky-600 text-white font-black text-xl flex items-center justify-center shrink-0 shadow-sm">
                {user ? user.full_name.slice(0, 2).toUpperCase() : "KV"}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 break-words min-w-0">
                    {user ? user.full_name : dict.hoSoPage.guestUserName}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border whitespace-nowrap ${
                      user?.role === "ADMIN"
                        ? "bg-slate-900 text-white border-slate-700"
                        : user?.role === "GARAGE" && b2b
                        ? "bg-amber-100 text-amber-900 border-amber-200"
                        : "bg-sky-100 text-sky-800 border-sky-200"
                    }`}
                  >
                    {user?.role === "ADMIN"
                      ? dict.hoSoPage.roleAdmin
                      : user?.role === "GARAGE" && b2b
                      ? dict.hoSoPage.roleGarage
                      : dict.hoSoPage.roleCustomer}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {user ? user.email : dict.hoSoPage.guestUserDesc}
                </p>
              </div>
            </div>

            {user?.role === "CUSTOMER" ? (
              <Link
                href="/ban-hang/dang-ky"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
              >
                {dict.storefrontSeller.becomeSeller}
              </Link>
            ) : null}

            {!user && (
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href="/dang-nhap"
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 hover:border-sky-600 text-slate-800 transition"
                >
                  {dict.nav.login}
                </Link>
                <Link
                  href="/dang-ky"
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-sky-600 hover:bg-sky-500 text-white transition shadow-sm"
                >
                  {dict.nav.register}
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Layout with Bento Tabs Sidebar and Content Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Navigation Tab Buttons */}
          <div className="lg:col-span-1 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 h-fit">
            <button
              type="button"
              onClick={() => handleTabChange("garage")}
              className={`w-full min-h-[44px] flex items-center justify-between px-4 py-3 text-xs font-bold transition text-left border-l-4 ${
                activeTab === "garage"
                  ? "border-l-sky-600 bg-sky-50/70 text-sky-900"
                  : "border-l-transparent text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Car className="h-4 w-4" />
                <span>{dict.hoSoPage.tabGarage}</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                  activeTab === "garage" ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {vehicles.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("profile")}
              className={`w-full min-h-[44px] flex items-center gap-2.5 px-4 py-3 text-xs font-bold transition text-left border-l-4 ${
                activeTab === "profile"
                  ? "border-l-sky-600 bg-sky-50/70 text-sky-900"
                  : "border-l-transparent text-slate-600 hover:bg-slate-50"
              }`}
            >
              <UserIcon className="h-4 w-4" />
              <span>{dict.hoSoPage.tabProfile}</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("orders")}
              className={`w-full min-h-[44px] flex items-center gap-2.5 px-4 py-3 text-xs font-bold transition text-left border-l-4 ${
                activeTab === "orders"
                  ? "border-l-sky-600 bg-sky-50/70 text-sky-900"
                  : "border-l-transparent text-slate-600 hover:bg-slate-50"
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{dict.hoSoPage.tabOrders}</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("maintenance")}
              className={`w-full min-h-[44px] flex items-center gap-2.5 px-4 py-3 text-xs font-bold transition text-left border-l-4 ${
                activeTab === "maintenance"
                  ? "border-l-sky-600 bg-sky-50/70 text-sky-900"
                  : "border-l-transparent text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Wrench className="h-4 w-4" />
              <span>{dict.hoSoPage.tabMaintenance}</span>
            </button>

            {fastQuoteEnabled && (
              <button
                type="button"
                onClick={() => handleTabChange("quotes")}
                className={`w-full min-h-[44px] flex items-center gap-2.5 px-4 py-3 text-xs font-bold transition text-left border-l-4 ${
                  activeTab === "quotes"
                    ? "border-l-sky-600 bg-sky-50/70 text-sky-900"
                    : "border-l-transparent text-slate-600 hover:bg-slate-50"
                }`}
              >
                <MessageSquare className="h-4 w-4" />
                <span>{dict.hoSoPage.tabQuotes}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleTabChange("activity")}
              className={`w-full min-h-[44px] flex items-center gap-2.5 px-4 py-3 text-xs font-bold transition text-left border-l-4 ${
                activeTab === "activity"
                  ? "border-l-sky-600 bg-sky-50/70 text-sky-900"
                  : "border-l-transparent text-slate-600 hover:bg-slate-50"
              }`}
            >
              <History className="h-4 w-4" />
              <span>{dict.activity.tab}</span>
            </button>
          </div>

          {/* Active Tab Content Panel */}
          <div className="lg:col-span-3">
            {activeTab === "garage" && (
              <GarageVehicleTab
                dict={dict}
                vehicles={vehicles}
                activeCarFilter={activeCarFilter}
                onApplyCar={handleApplyCar}
                onDeleteCar={handleDeleteCar}
                onAddCar={handleAddCar}
              />
            )}

            {activeTab === "profile" && <UserProfileTab dict={dict} user={user} />}

            {activeTab === "orders" && <OrdersHistoryTab dict={dict} orders={userOrders} />}

            {activeTab === "maintenance" && (
              <MaintenanceBookTab
                dict={dict}
                vehicles={vehicles}
                activeCarFilter={activeCarFilter}
                user={user}
              />
            )}

            {fastQuoteEnabled && activeTab === "quotes" && (
              <QuoteHistoryTab dict={dict} quotes={userQuotes} />
            )}

            {activeTab === "activity" && <ActivityTab dict={dict} />}
          </div>
        </div>
      </main>

      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        user={user}
        cartCount={cartCount}
        onOpenProfile={() => setActiveTab("profile")}
      />
    </div>
  );
}
