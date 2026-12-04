"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ChevronRight,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Search,
  AlertTriangle,
  Phone,
  Loader2,
  Package,
  Car,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { warrantyApi, WarrantyRecord } from "@/lib/api";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";

function WarrantyContent() {
  const dict = getDictionary("vi");
  const wp = dict.warranty;
  const router = useRouter();
  const searchParams = useSearchParams();

  const { user, fetchUser, logout, isLoading: authLoading } = useAuth();
  const { cartCount } = useCart();

  const initialCode = searchParams.get("code") || searchParams.get("order") || "";

  const [searchInput, setSearchInput] = useState(initialCode);
  const [matchedList, setMatchedList] = useState<WarrantyRecord[]>([]);
  const [myWarranties, setMyWarranties] = useState<WarrantyRecord[]>([]);
  const [activeRecord, setActiveRecord] = useState<WarrantyRecord | null>(null);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [loadingMy, setLoadingMy] = useState(false);
  const [hasSearched, setHasSearched] = useState(Boolean(initialCode));

  // Activation form states
  const [vehicleModel, setVehicleModel] = useState("");
  const [licensePlate, setLicensePlate] = useState("");
  const [vin, setVin] = useState("");
  const [odometer, setOdometer] = useState("");
  const [installedGarage, setInstalledGarage] = useState("");
  const [isActivating, setIsActivating] = useState(false);
  const [activateError, setActivateError] = useState<string | null>(null);
  const [activateSuccess, setActivateSuccess] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  const formatDate = (iso?: string) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("vi-VN");
  };

  const selectRecord = (rec: WarrantyRecord | null) => {
    setActiveRecord(rec);
    setActivateError(null);
    setActivateSuccess(false);
    if (rec) {
      setVehicleModel(rec.vehicle_model || "");
      setLicensePlate(rec.license_plate || "");
      setVin(rec.vin || "");
      setOdometer(rec.odometer_km || "");
      setInstalledGarage(rec.installed_garage || "");
    }
  };

  const performSearch = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setLoadingLookup(true);
    setHasSearched(true);
    try {
      const res = await warrantyApi.lookup(clean);
      const list = res.warranties || [];
      setMatchedList(list);
      selectRecord(list[0] || null);
    } catch {
      setMatchedList([]);
      selectRecord(null);
    } finally {
      setLoadingLookup(false);
    }
  };

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    if (initialCode) {
      performSearch(initialCode);
    }
  }, [initialCode]);

  useEffect(() => {
    if (!user) {
      setMyWarranties([]);
      return;
    }
    setLoadingMy(true);
    warrantyApi
      .getMy()
      .then((res) => {
        const list = res.warranties || [];
        setMyWarranties(list);
        if (!initialCode && !activeRecord && list.length > 0) {
          selectRecord(list[0]);
        }
      })
      .catch(() => setMyWarranties([]))
      .finally(() => setLoadingMy(false));
  }, [user?.id]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performSearch(searchInput);
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || !licensePlate.trim() || isActivating) return;
    setIsActivating(true);
    setActivateError(null);
    try {
      const res = await warrantyApi.activate(activeRecord.warranty_code, {
        vehicle_model: vehicleModel.trim(),
        license_plate: licensePlate.trim(),
        vin: vin.trim(),
        odometer_km: odometer.trim(),
        installed_garage: installedGarage.trim(),
      });
      const updated = res.warranty;
      setActiveRecord(updated);
      setMatchedList((prev) =>
        prev.map((w) => (w.warranty_code === updated.warranty_code ? updated : w))
      );
      setMyWarranties((prev) =>
        prev.map((w) => (w.warranty_code === updated.warranty_code ? updated : w))
      );
      setActivateSuccess(true);
    } catch {
      setActivateError(wp.activateError);
    } finally {
      setIsActivating(false);
    }
  };

  const renderStatusBadge = (status: WarrantyRecord["status"]) => {
    if (status === "ACTIVE") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-slot)] bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          <span>{wp.statusActive}</span>
        </span>
      );
    }
    if (status === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-slot)] bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
          <Clock className="h-3.5 w-3.5 text-amber-600" />
          <span>{wp.statusPending}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-slot)] bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold">
        <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
        <span>{wp.statusExpired}</span>
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] antialiased flex flex-col">
      <Header
        dict={dict}
        user={user}
        isLoading={authLoading}
        logout={logout}
        activeCarFilter=""
        onOpenProfile={() => router.push(user ? "/ho-so" : "/dang-nhap")}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      <main className="flex-1 mx-auto max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-8 pb-24 lg:pb-14 space-y-8">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-xs text-slate-500">
          <Link href="/" className="hover:text-sky-700 transition">
            {wp.breadcrumbHome}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-semibold text-[var(--foreground)]">
            {wp.breadcrumbWarranty}
          </span>
        </nav>

        {/* Page Header & Search Bar — Flat & Crisp */}
        <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700">
              <QrCode className="h-4 w-4" />
              <span>{wp.breadcrumbWarranty}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--foreground)]">
              {wp.title}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{wp.subtitle}</p>
          </div>

          <form onSubmit={handleSearchSubmit} className="w-full lg:w-[460px] flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={wp.inputPlaceholder}
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm font-mono text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
              />
            </div>
            <button
              type="submit"
              disabled={loadingLookup || !searchInput.trim()}
              className="min-h-[44px] px-5 rounded-[var(--radius-field)] bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer shrink-0 inline-flex items-center justify-center gap-2"
            >
              {loadingLookup ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span>{wp.btnSearch}</span>
            </button>
          </form>
        </section>

        {/* Matched Order Items Switcher (when order code returns multiple parts) */}
        {matchedList.length > 1 && (
          <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-4 space-y-3">
            <p className="text-xs font-semibold text-slate-600">
              {wp.matchedCount.replace("{count}", String(matchedList.length))}
            </p>
            <div className="flex flex-wrap gap-2">
              {matchedList.map((item) => {
                const isSelected = activeRecord?.warranty_code === item.warranty_code;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectRecord(item)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-[var(--radius-field)] border text-left transition cursor-pointer ${
                      isSelected
                        ? "border-sky-700 bg-sky-50 text-sky-900"
                        : "border-[var(--border)] bg-[var(--surface)] hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span className="block text-xs font-semibold">{item.part_name}</span>
                    <span className="block text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {item.warranty_code}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Main 2-Column Content */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Warranty Certificate & Activation (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            {loadingLookup ? (
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-12 text-center space-y-3">
                <Loader2 className="h-7 w-7 animate-spin text-sky-700 mx-auto" />
                <p className="text-sm text-slate-600">{wp.loadingLookup}</p>
              </div>
            ) : activeRecord ? (
              <>
                {/* Flat, Crisp E-Warranty Certificate Card (No colored top bars or gradients) */}
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] divide-y divide-[var(--border)]">
                  {/* Card Header */}
                  <div className="p-6 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-500">{wp.serialLabel}</p>
                      <p className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[var(--foreground)] tabular-nums">
                        {activeRecord.warranty_code}
                      </p>
                    </div>
                    {renderStatusBadge(activeRecord.status)}
                  </div>

                  {/* Part & Order Metadata */}
                  <div className="p-6 space-y-5">
                    <div>
                      <p className="text-xs font-medium text-slate-500">{wp.partName}</p>
                      <h2 className="text-lg sm:text-xl font-semibold text-[var(--foreground)] mt-1">
                        {activeRecord.part_name}
                      </h2>
                    </div>

                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
                      <div>
                        <dt className="text-xs text-slate-500">{wp.oemNumber}</dt>
                        <dd className="font-mono font-semibold text-sky-700 tabular-nums mt-0.5">
                          {activeRecord.oem_number || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">{wp.brand}</dt>
                        <dd className="font-semibold text-[var(--foreground)] mt-0.5">
                          {activeRecord.brand_name || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">{wp.warrantyPeriod}</dt>
                        <dd className="font-display text-xl font-bold text-[var(--foreground)] tabular-nums mt-0.5">
                          {activeRecord.warranty_months} {wp.monthsSuffix}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">{wp.orderCode}</dt>
                        <dd className="font-mono font-semibold text-[var(--foreground)] tabular-nums mt-0.5">
                          #{activeRecord.order_code}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">{wp.purchaseDate}</dt>
                        <dd className="font-semibold text-[var(--foreground)] tabular-nums mt-0.5">
                          {formatDate(activeRecord.created_at)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">{wp.expirationDateLabel}</dt>
                        <dd className="font-semibold text-[var(--foreground)] tabular-nums mt-0.5">
                          {activeRecord.expires_at ? formatDate(activeRecord.expires_at) : wp.statusPending}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Installed Vehicle Details (when ACTIVE or EXPIRED) */}
                  {activeRecord.status !== "PENDING" && (
                    <div className="p-6 bg-slate-50/50 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <Car className="h-4 w-4 text-sky-700" />
                        <span>{wp.vehicleInstalled}</span>
                      </div>
                      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                        <div>
                          <dt className="text-xs text-slate-500">{wp.licensePlate}</dt>
                          <dd className="font-mono font-semibold text-[var(--foreground)] tabular-nums mt-0.5">
                            {activeRecord.license_plate || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">{wp.vehicleModelLabel}</dt>
                          <dd className="font-semibold text-[var(--foreground)] mt-0.5">
                            {activeRecord.vehicle_model || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">{wp.odometer}</dt>
                          <dd className="font-semibold text-[var(--foreground)] tabular-nums mt-0.5">
                            {activeRecord.odometer_km || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">{wp.installedGarage}</dt>
                          <dd className="font-semibold text-[var(--foreground)] mt-0.5">
                            {activeRecord.installed_garage || "—"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </div>

                {/* Activation Form when PENDING */}
                {activeRecord.status === "PENDING" && (
                  <form
                    onSubmit={handleActivate}
                    className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-6 space-y-4"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-[var(--foreground)]">
                        {wp.activateSectionTitle}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">{wp.activateSubtitle}</p>
                    </div>

                    {activateError && (
                      <div className="p-3 rounded-[var(--radius-field)] border border-rose-200 bg-rose-50 text-xs font-medium text-rose-700">
                        {activateError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {wp.inputLicensePlate} *
                        </label>
                        <input
                          type="text"
                          required
                          value={licensePlate}
                          onChange={(e) => setLicensePlate(e.target.value)}
                          placeholder={wp.inputLicensePlatePlaceholder}
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {wp.vehicleModelLabel}
                        </label>
                        <input
                          type="text"
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          placeholder={wp.vehicleModelPlaceholder}
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {wp.vin}
                        </label>
                        <input
                          type="text"
                          value={vin}
                          onChange={(e) => setVin(e.target.value)}
                          placeholder={wp.vinPlaceholder}
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {wp.inputOdometer}
                        </label>
                        <input
                          type="text"
                          value={odometer}
                          onChange={(e) => setOdometer(e.target.value)}
                          placeholder={wp.inputOdometerPlaceholder}
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {wp.inputGarage}
                        </label>
                        <input
                          type="text"
                          value={installedGarage}
                          onChange={(e) => setInstalledGarage(e.target.value)}
                          placeholder={wp.inputGaragePlaceholder}
                          className="w-full min-h-[44px] px-3.5 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isActivating || !licensePlate.trim()}
                      className="min-h-[44px] px-6 rounded-[var(--radius-field)] bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                    >
                      {isActivating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{wp.activating}</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>{wp.btnActivate}</span>
                        </>
                      )}
                    </button>
                  </form>
                )}

                {activateSuccess && (
                  <div className="p-4 rounded-[var(--radius-card)] border border-emerald-200 bg-emerald-50 text-emerald-900 space-y-1">
                    <p className="text-sm font-semibold flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>{wp.activateSuccessTitle}</span>
                    </p>
                    <p className="text-xs text-emerald-800">{wp.activateSuccessDesc}</p>
                  </div>
                )}
              </>
            ) : hasSearched ? (
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-10 text-center space-y-2.5">
                <AlertTriangle className="h-8 w-8 text-amber-600 mx-auto" />
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  {wp.notFoundTitle}
                </h2>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  {wp.notFoundDesc}
                </p>
              </div>
            ) : (
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-10 text-center space-y-2.5">
                <Package className="h-8 w-8 text-sky-700 mx-auto" />
                <h2 className="text-base font-semibold text-[var(--foreground)]">
                  {wp.searchPromptTitle}
                </h2>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  {wp.searchPromptDesc}
                </p>
              </div>
            )}

            {/* Authenticated User's Order Warranties List */}
            {user && (
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden">
                <div className="p-5 border-b border-[var(--border)]">
                  <h3 className="text-base font-semibold text-[var(--foreground)]">
                    {wp.myWarrantiesTitle}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{wp.myWarrantiesSubtitle}</p>
                </div>

                {loadingMy ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin text-sky-700 mx-auto mb-2" />
                    <span>{dict.auth.loading}</span>
                  </div>
                ) : myWarranties.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    {wp.myWarrantiesEmpty}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 border-b border-[var(--border)] text-xs text-slate-500">
                        <tr>
                          <th className="py-3 px-4 font-semibold">{wp.colPart}</th>
                          <th className="py-3 px-4 font-semibold">{wp.colOrder}</th>
                          <th className="py-3 px-4 font-semibold">{wp.colPeriod}</th>
                          <th className="py-3 px-4 font-semibold text-right">{wp.colStatus}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {myWarranties.map((w) => {
                          const isCurrent = activeRecord?.warranty_code === w.warranty_code;
                          return (
                            <tr
                              key={w.id}
                              onClick={() => selectRecord(w)}
                              className={`cursor-pointer transition ${
                                isCurrent ? "bg-sky-50/70" : "hover:bg-slate-50"
                              }`}
                            >
                              <td className="py-3.5 px-4">
                                <span className="font-semibold text-[var(--foreground)] block">
                                  {w.part_name}
                                </span>
                                <span className="text-xs font-mono tabular-nums text-slate-500">
                                  {w.warranty_code} {w.oem_number ? `• ${w.oem_number}` : ""}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-700">
                                #{w.order_code}
                              </td>
                              <td className="py-3.5 px-4 font-display text-base font-bold tabular-nums text-[var(--foreground)]">
                                {w.warranty_months} {wp.monthsSuffix}
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                {renderStatusBadge(w.status)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Policy & Support Panel (4 cols) */}
          <aside className="lg:col-span-4 bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] divide-y divide-[var(--border)]">
            <div className="p-5 flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-sky-700 shrink-0" />
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                {wp.policyTitle}
              </h3>
            </div>
            <ul className="divide-y divide-[var(--border)] text-xs text-slate-600 leading-relaxed">
              <li className="p-4">{wp.policy1}</li>
              <li className="p-4">{wp.policy2}</li>
              <li className="p-4">{wp.policy3}</li>
              <li className="p-4">{wp.policy4}</li>
            </ul>
            <div className="p-5">
              <a
                href="tel:0973333217"
                className="min-h-[44px] w-full px-4 rounded-[var(--radius-field)] border border-[var(--border)] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[var(--foreground)] flex items-center justify-center gap-2 transition"
              >
                <Phone className="h-4 w-4 text-sky-700" />
                <span className="tabular-nums">{wp.supportHotline}</span>
              </a>
            </div>
          </aside>
        </section>
      </main>

      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        cartCount={cartCount}
        user={user}
        onOpenProfile={() => router.push(user ? "/ho-so" : "/dang-nhap")}
      />
    </div>
  );
}

export default function WarrantyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--background)]" />}>
      <WarrantyContent />
    </Suspense>
  );
}
