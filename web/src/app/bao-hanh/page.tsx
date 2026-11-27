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
  Car,
  Search,
  Camera,
  AlertTriangle,
  Building2,
  FileCheck2,
  Sparkles,
  Phone,
  RotateCcw,
  Gauge,
  Calendar,
  Check,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";

interface WarrantyRecord {
  code: string;
  orderCode: string;
  partName: string;
  oemNumber: string;
  sku: string;
  brand: string;
  grade: "OEM_GENUINE" | "GENUINE" | "AFTERMARKET_PREMIUM";
  status: "ACTIVE" | "PENDING" | "EXPIRED";
  purchaseDate: string;
  warrantyMonths: number;
  activationDate?: string;
  expirationDate?: string;
  vehicleMakeModel?: string;
  licensePlate?: string;
  vin?: string;
  odometer?: string;
  installedGarage?: string;
}

const INITIAL_WARRANTY_DB: WarrantyRecord[] = [
  {
    code: "KV-WAR-2026-04465",
    orderCode: "ORD-2026-9812",
    partName: "Bộ Má Phanh Trước Denso Japan Chuẩn OEM",
    oemNumber: "04465-0D150",
    sku: "BRK-DEN-04465",
    brand: "Denso Japan (Nhật Bản)",
    grade: "OEM_GENUINE",
    status: "ACTIVE",
    purchaseDate: "14/11/2026",
    warrantyMonths: 12,
    activationDate: "14/11/2026",
    expirationDate: "14/11/2027",
    vehicleMakeModel: "Toyota Vios 1.5L (2021)",
    licensePlate: "51K-982.15",
    vin: "RL4BA12E0J1234567",
    odometer: "42.500 km",
    installedGarage: "Gara AutoCare Tân Bình (Đối tác KV)",
  },
  {
    code: "KV-WAR-2026-SC20HR11",
    orderCode: "ORD-2026-9812",
    partName: "Bugi Iridium Chân Dài Denso SC20HR11",
    oemNumber: "90919-01253",
    sku: "ENG-DEN-SC20HR11",
    brand: "Denso Japan (Nhật Bản)",
    grade: "OEM_GENUINE",
    status: "ACTIVE",
    purchaseDate: "14/11/2026",
    warrantyMonths: 24,
    activationDate: "14/11/2026",
    expirationDate: "14/11/2028",
    vehicleMakeModel: "Toyota Vios 1.5L (2021)",
    licensePlate: "51K-982.15",
    vin: "RL4BA12E0J1234567",
    odometer: "42.500 km",
    installedGarage: "Gara AutoCare Tân Bình (Đối tác KV)",
  },
  {
    code: "KV-WAR-2026-NEW",
    orderCode: "KV-2026-8899",
    partName: "Lốc Lạnh Máy Nén Điều Hòa Denso 10S11C Chuẩn Hãng",
    oemNumber: "88310-0D330",
    sku: "ELE-DEN-10S11C",
    brand: "Denso Japan (Nhật Bản)",
    grade: "OEM_GENUINE",
    status: "PENDING",
    purchaseDate: "15/11/2026",
    warrantyMonths: 18,
  },
];

function WarrantyContent() {
  const dict = getDictionary("vi");
  const wp = dict.warranty;
  const router = useRouter();
  const searchParams = useSearchParams();

  const { user, fetchUser, logout, isLoading: authLoading } = useAuth();
  const { cartCount } = useCart();

  const initialCode = searchParams.get("code") || searchParams.get("order") || "KV-WAR-2026-04465";

  const [searchInput, setSearchInput] = useState(initialCode);
  const [activeRecord, setActiveRecord] = useState<WarrantyRecord | null>(null);
  const [hasSearched, setHasSearched] = useState(true);
  const [records, setRecords] = useState<WarrantyRecord[]>(INITIAL_WARRANTY_DB);

  // Form states for activating warranty
  const [actLicensePlate, setActLicensePlate] = useState("");
  const [actOdometer, setActOdometer] = useState("");
  const [actGarage, setActGarage] = useState("");
  const [isActivating, setIsActivating] = useState(false);
  const [activateSuccess, setActivateSuccess] = useState(false);

  // Header states
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [activeCarFilter, setActiveCarFilter] = useState<string>("");

  useEffect(() => {
    fetchUser();
    const saved = localStorage.getItem("kv_active_car_filter");
    if (saved) setActiveCarFilter(saved);

    // Initial search
    performSearch(initialCode);
  }, [fetchUser, initialCode]);

  const performSearch = (codeToSearch: string) => {
    const term = codeToSearch.trim().toLowerCase();
    if (!term) return;

    const found = records.find(
      (r) =>
        r.code.toLowerCase() === term ||
        r.orderCode.toLowerCase() === term ||
        r.oemNumber.toLowerCase() === term ||
        (r.licensePlate && r.licensePlate.toLowerCase() === term)
    );

    setActiveRecord(found || null);
    setHasSearched(true);
    setActivateSuccess(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performSearch(searchInput);
  };

  const handleActivateWarranty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord) return;

    setIsActivating(true);
    setTimeout(() => {
      const now = new Date();
      const activationStr = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`;
      const expDate = new Date(now);
      expDate.setMonth(expDate.getMonth() + activeRecord.warrantyMonths);
      const expirationStr = `${expDate.getDate()}/${expDate.getMonth() + 1}/${expDate.getFullYear()}`;

      const updatedRecord: WarrantyRecord = {
        ...activeRecord,
        status: "ACTIVE",
        activationDate: activationStr,
        expirationDate: expirationStr,
        licensePlate: actLicensePlate.trim() || "Chưa nhập biển số",
        odometer: actOdometer.trim() || "0 km",
        installedGarage: actGarage.trim() || "Gara đối tác KV",
        vehicleMakeModel: activeCarFilter || "Xe thành viên KV",
      };

      const updatedList = records.map((r) =>
        r.code === activeRecord.code ? updatedRecord : r
      );
      setRecords(updatedList);
      setActiveRecord(updatedRecord);
      setIsActivating(false);
      setActivateSuccess(true);
    }, 600);
  };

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

      <main className="flex-1 mx-auto max-w-[1560px] w-full px-4 sm:px-8 xl:px-12 py-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-slate-500 mb-4">
          <Link href="/" className="hover:text-sky-600 transition">
            {wp.breadcrumbHome}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-semibold text-slate-900">{wp.breadcrumbWarranty}</span>
        </div>

        {/* Editorial Header & Compact Search */}
        <div className="mb-6 border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="max-w-2xl border-l-4 border-sky-600 pl-4 space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <QrCode className="h-5 w-5 text-sky-600 shrink-0" />
              <span>{wp.title}</span>
            </h1>
            <p className="text-xs text-slate-600">{wp.subtitle}</p>
          </div>

          <form onSubmit={handleSearchSubmit} className="w-full lg:max-w-md space-y-2">
            <div className="flex gap-2">
              <div className="flex items-center gap-2 flex-1 bg-white border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 h-11 transition">
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={wp.inputPlaceholder}
                  className="w-full text-xs font-mono font-bold text-slate-900 bg-transparent border-0 outline-none focus:outline-none focus:ring-0"
                />
              </div>
              <button
                type="submit"
                className="px-4 h-11 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition shrink-0"
              >
                {wp.btnSearch}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span className="font-semibold">{wp.sampleCodes}</span>
              <button
                type="button"
                onClick={() => {
                  setSearchInput("KV-WAR-2026-04465");
                  performSearch("KV-WAR-2026-04465");
                }}
                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-sky-50 hover:text-sky-700 font-mono transition"
              >
                KV-WAR-2026-04465
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchInput("KV-WAR-2026-NEW");
                  performSearch("KV-WAR-2026-NEW");
                }}
                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-sky-50 hover:text-sky-700 font-mono transition"
              >
                KV-WAR-2026-NEW
              </button>
            </div>
          </form>
        </div>

        {/* Content Section: Warranty Certificate & Policies */}
        {hasSearched && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {activeRecord ? (
              <>
                {/* Left Column: Clean Electronic Warranty Certificate (7 cols) */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sky-600 p-5 sm:p-6">
                    {/* Top: Brand & Status */}
                    <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                      <div>
                        <span className="font-black text-sky-700 text-xs tracking-wider uppercase block">
                          {wp.cardCompany}
                        </span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          {wp.cardTitle}
                        </span>
                      </div>

                      {activeRecord.status === "ACTIVE" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{wp.statusActive}</span>
                        </span>
                      ) : activeRecord.status === "PENDING" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{wp.statusPending}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{wp.statusExpired}</span>
                        </span>
                      )}
                    </div>

                    {/* Part Info & Technical Specs */}
                    <div className="my-5 space-y-4">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                          {wp.partName}
                        </span>
                        <h2 className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                          {activeRecord.partName}
                        </h2>
                      </div>

                      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-3.5 border-y border-slate-100 text-xs">
                        <div>
                          <dt className="text-[10px] text-slate-500 font-semibold">{wp.oemNumber}</dt>
                          <dd className="font-mono font-bold text-sky-700 mt-0.5">
                            {activeRecord.oemNumber}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-slate-500 font-semibold">{wp.brand}</dt>
                          <dd className="font-bold text-slate-900 mt-0.5">{activeRecord.brand}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-slate-500 font-semibold">{wp.warrantyPeriod}</dt>
                          <dd className="font-bold text-emerald-700 mt-0.5">
                            {activeRecord.warrantyMonths} Tháng
                          </dd>
                        </div>
                      </dl>

                      {activeRecord.status === "ACTIVE" && (
                        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                          <div>
                            <dt className="text-[10px] text-slate-500 font-semibold">
                              {wp.licensePlate}
                            </dt>
                            <dd className="font-bold text-slate-900 mt-0.5">
                              {activeRecord.licensePlate || "N/A"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[10px] text-slate-500 font-semibold">{wp.odometer}</dt>
                            <dd className="font-bold text-slate-900 mt-0.5">
                              {activeRecord.odometer || "N/A"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[10px] text-slate-500 font-semibold">
                              Hạn bảo hành đến
                            </dt>
                            <dd className="font-bold text-amber-700 mt-0.5">
                              {activeRecord.expirationDate || "N/A"}
                            </dd>
                          </div>
                        </dl>
                      )}
                    </div>

                    {/* Footer: Serial & QR */}
                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Mã tem bảo hành (Serial)
                        </span>
                        <span className="font-mono font-black text-sky-700 text-xs sm:text-sm">
                          {activeRecord.code}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 rounded border border-slate-200 bg-slate-50 text-slate-900">
                          <QrCode className="h-6 w-6" />
                        </div>
                        <span className="text-[10px] text-slate-500 max-w-[140px] leading-tight hidden sm:block">
                          {wp.cardSecurityNote}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Form to Activate Warranty if PENDING */}
                  {activeRecord.status === "PENDING" && (
                    <div className="bg-white border border-amber-300 border-l-4 border-l-amber-500 rounded-xl p-5 space-y-4">
                      {activateSuccess ? (
                        <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-200 text-center space-y-1.5">
                          <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto" />
                          <h4 className="text-sm font-black text-emerald-900">
                            {wp.activateSuccessTitle}
                          </h4>
                          <p className="text-xs text-emerald-700 leading-relaxed">
                            {wp.activateSuccessDesc}
                          </p>
                        </div>
                      ) : (
                        <form onSubmit={handleActivateWarranty} className="space-y-4">
                          <div>
                            <h3 className="text-sm font-black text-slate-900">
                              {wp.activateSectionTitle}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {wp.activateSubtitle}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                {wp.inputLicensePlate} <span className="text-rose-500">*</span>
                              </label>
                              <input
                                type="text"
                                required
                                value={actLicensePlate}
                                onChange={(e) => setActLicensePlate(e.target.value)}
                                placeholder={wp.inputLicensePlatePlaceholder}
                                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs font-bold focus:border-sky-600 outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                {wp.inputOdometer}
                              </label>
                              <input
                                type="text"
                                value={actOdometer}
                                onChange={(e) => setActOdometer(e.target.value)}
                                placeholder={wp.inputOdometerPlaceholder}
                                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs focus:border-sky-600 outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              {wp.inputGarage}
                            </label>
                            <input
                              type="text"
                              value={actGarage}
                              onChange={(e) => setActGarage(e.target.value)}
                              placeholder={wp.inputGaragePlaceholder}
                              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs focus:border-sky-600 outline-none"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={isActivating}
                            className="w-full min-h-[44px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
                          >
                            {isActivating ? (
                              <span>{wp.activating}</span>
                            ) : (
                              <>
                                <Check className="h-4 w-4" />
                                <span>{wp.btnActivate}</span>
                              </>
                            )}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Column: Clean Warranty Policies (5 cols) */}
                <div className="lg:col-span-5">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-black text-slate-900 pb-3 border-b border-slate-100 flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      <span>{wp.policyTitle}</span>
                    </h3>

                    <ul className="divide-y divide-slate-100 text-xs text-slate-700">
                      <li className="py-2.5 leading-relaxed">{wp.policy1}</li>
                      <li className="py-2.5 leading-relaxed">{wp.policy2}</li>
                      <li className="py-2.5 leading-relaxed">{wp.policy3}</li>
                      <li className="py-2.5 leading-relaxed">{wp.policy4}</li>
                    </ul>

                    <a
                      href="tel:0973333217"
                      className="w-full min-h-[44px] rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold text-xs flex items-center justify-center gap-2 transition"
                    >
                      <Phone className="h-4 w-4" />
                      <span>{wp.supportHotline}</span>
                    </a>
                  </div>
                </div>
              </>
            ) : (
              /* Not Found Notice */
              <div className="lg:col-span-12 bg-white border border-slate-200 border-l-4 border-l-rose-500 rounded-xl p-6 max-w-xl">
                <h3 className="text-sm font-black text-slate-900 mb-1 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <span>{wp.notFoundTitle}</span>
                </h3>
                <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                  {wp.notFoundDesc}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("KV-WAR-2026-04465");
                      performSearch("KV-WAR-2026-04465");
                    }}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition"
                  >
                    KV-WAR-2026-04465
                  </button>
                  <a
                    href="tel:0973333217"
                    className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs transition"
                  >
                    {wp.supportHotline}
                  </a>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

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

export default function WarrantyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8">
          <div className="h-10 w-10 rounded-full border-4 border-sky-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <WarrantyContent />
    </Suspense>
  );
}
