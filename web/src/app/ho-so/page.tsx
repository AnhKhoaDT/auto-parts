"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { User as UserIcon, ChevronRight } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi, api, UserVehicle, quoteApi, QuoteRequest, sessionFlag } from "@/lib/api";
import { saveActiveCarFilter, clearActiveCarFilter } from "@/lib/carFilter";
import AccountSidebar from "@/features/garage/AccountSidebar";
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
    <Suspense fallback={<div className="min-h-screen bg-canvas flex items-center justify-center text-xs text-slate-500">{dict.auth.loading}</div>}>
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
      <div className="min-h-screen bg-canvas text-slate-900 antialiased flex flex-col justify-center items-center p-6">
        <div className="bg-white p-8 rounded-xl shadow-sm text-center max-w-md w-full space-y-4">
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
      <div className="min-h-screen bg-canvas text-slate-900 antialiased flex flex-col md:pb-12">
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
    <div className="min-h-screen bg-canvas text-slate-900 antialiased flex flex-col md:pb-12">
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

      <main className="flex-1 mx-auto w-full max-w-page px-3 sm:px-5 py-4">
        {/* Breadcrumb Navigation */}
        <div className="crumbs mb-4">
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[190px_minmax(0,1fr)]">
          <AccountSidebar
            dict={dict}
            user={user}
            roleLabel={
              user.role === "ADMIN"
                ? dict.hoSoPage.roleAdmin
                : user.role === "GARAGE" && b2b
                ? dict.hoSoPage.roleGarage
                : dict.hoSoPage.roleCustomer
            }
            active={activeTab}
            showQuotes={fastQuoteEnabled}
          />

          <div className="min-w-0">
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
