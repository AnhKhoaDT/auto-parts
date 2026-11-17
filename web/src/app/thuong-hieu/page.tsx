"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, ChevronRight, Globe, Award, Sparkles } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { Brand, catalogApi } from "@/lib/api";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import Breadcrumbs from "@/components/common/Breadcrumbs";

// Fallback OEM brands if API is temporarily unreachable
const DEFAULT_BRANDS: Brand[] = [
  { id: "b1", name: "Denso Japan", slug: "denso", country: "Nhật Bản", is_oem: true, created_at: "" },
  { id: "b2", name: "Bosch Germany", slug: "bosch", country: "Đức", is_oem: true, created_at: "" },
  { id: "b3", name: "Brembo Italy", slug: "brembo", country: "Ý", is_oem: true, created_at: "" },
  { id: "b4", name: "Aisin Seiki", slug: "aisin", country: "Nhật Bản", is_oem: true, created_at: "" },
  { id: "b5", name: "Mobis Korea", slug: "mobis", country: "Hàn Quốc", is_oem: true, created_at: "" },
  { id: "b6", name: "KYB Corporation", slug: "kyb", country: "Nhật Bản", is_oem: true, created_at: "" },
  { id: "b7", name: "NGK Spark Plugs", slug: "ngk", country: "Nhật Bản", is_oem: true, created_at: "" },
  { id: "b8", name: "Motul France", slug: "motul", country: "Pháp", is_oem: false, created_at: "" },
];

// ThuongHieuPage lists certified automotive spare parts manufacturers and OEM suppliers.
export default function ThuongHieuPage() {
  const dict = getDictionary("vi");
  const { user, logout, isLoading } = useAuth();
  const { cartCount } = useCart();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [activeCarFilter, setActiveCarFilter] = useState("");
  const [brands, setBrands] = useState<Brand[]>(DEFAULT_BRANDS);

  useEffect(() => {
    const saved = localStorage.getItem("kv_active_car_filter");
    if (saved) setActiveCarFilter(saved);

    catalogApi
      .getBrands()
      .then((res) => {
        if (res.brands && res.brands.length > 0) {
          setBrands(res.brands);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased flex flex-col pb-20 md:pb-12">
      <Header
        dict={dict}
        user={user}
        isLoading={isLoading}
        logout={logout}
        activeCarFilter={activeCarFilter}
        onOpenProfile={() => {
          window.location.href = "/ho-so";
        }}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      <main className="mx-auto max-w-[1560px] w-full px-4 sm:px-8 xl:px-12 py-6 flex-1 space-y-6">
        <Breadcrumbs
          items={[
            { label: dict.thuongHieuPage.allBrandsBreadcrumb },
          ]}
        />

        {/* Page Header */}
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-white relative overflow-hidden">
          <div className="max-w-2xl relative z-10">
            <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 border border-sky-400/40 px-3 py-0.5 text-xs font-semibold text-sky-300">
              <Award className="h-3.5 w-3.5 text-sky-400" />
              <span>{dict.thuongHieuPage.oemBadge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mb-2">
              {dict.thuongHieuPage.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {dict.thuongHieuPage.subtitle}
            </p>
          </div>
        </div>

        {/* Brands Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {brands.map((b) => (
            <div
              key={b.id || b.slug}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-sky-500 hover:shadow-md transition group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white font-black text-sm group-hover:bg-sky-600 transition">
                    {b.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      b.is_oem
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {b.is_oem ? dict.thuongHieuPage.oemBadge : dict.thuongHieuPage.aftermarketBadge}
                  </span>
                </div>

                <h3 className="text-base font-black text-slate-900 group-hover:text-sky-600 transition mb-1">
                  {b.name}
                </h3>

                <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-4">
                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                  <span>{b.country || "Quốc tế"}</span>
                </div>
              </div>

              <Link
                href={`/phu-tung?brand=${b.slug}`}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-50 hover:bg-sky-600 text-slate-700 hover:text-white font-bold text-xs border border-slate-200 hover:border-sky-600 transition"
              >
                <span>{dict.thuongHieuPage.viewParts}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </main>

      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        user={user}
        cartCount={cartCount}
        onOpenProfile={() => {
          window.location.href = "/ho-so";
        }}
      />
    </div>
  );
}
