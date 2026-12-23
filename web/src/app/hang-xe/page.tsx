"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Car, ChevronRight } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi } from "@/lib/api";
import { MakeSummary, groupMakes } from "@/features/catalog/vehicleMakes";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import Breadcrumbs from "@/components/common/Breadcrumbs";

// HangXePage lists major automotive manufacturers with matching vehicle models.
export default function HangXePage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const { user, logout, isLoading } = useAuth();
  const { cartCount } = useCart();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [activeCarFilter, setActiveCarFilter] = useState("");

  const [makes, setMakes] = useState<MakeSummary[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const saved = localStorage.getItem("kv_active_car_filter");
    if (saved) setActiveCarFilter(saved);
    catalogApi
      .getVehicles()
      .then((res) => {
        setMakes(groupMakes(res.vehicles || []));
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased flex flex-col md:pb-12">
      <Header
        dict={dict}
        user={user}
        isLoading={isLoading}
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

      <main className="mx-auto max-w-[1560px] w-full px-4 sm:px-8 xl:px-12 py-6 flex-1 space-y-6">
        <Breadcrumbs
          items={[
            { label: dict.hangXePage.allMakesBreadcrumb },
          ]}
        />

        {/* Page Header */}
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-white relative overflow-hidden">
          <div className="max-w-2xl relative z-10">
            <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 border border-sky-400/40 px-3 py-0.5 text-xs font-semibold text-sky-300">
              <Car className="h-3.5 w-3.5 text-sky-400" />
              <span>{dict.hangXePage.genuineBadge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mb-2">
              {dict.hangXePage.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {dict.hangXePage.subtitle}
            </p>
          </div>
        </div>

        {status === "loading" && (
          <p className="text-sm text-slate-500" aria-busy="true">{dict.hangXePage.loading}</p>
        )}
        {status === "error" && (
          <p role="alert" className="text-sm text-rose-700">{dict.hangXePage.loadError}</p>
        )}
        {status === "ready" && makes.length === 0 && (
          <p className="text-sm text-slate-500">{dict.hangXePage.empty}</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {makes.map((maker) => (
            <div
              key={maker.slug}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-sky-500 hover:shadow-md transition group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white font-black text-sm group-hover:bg-sky-600 transition">
                      {maker.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <h3 className="text-base font-black text-slate-900 group-hover:text-sky-600 transition">
                        {maker.name}
                      </h3>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {dict.hangXePage.modelCount.replace("{count}", String(maker.models.length))}
                      </span>
                    </div>
                  </div>
                </div>


                <div className="mb-4">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {dict.hangXePage.popularModels}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {maker.models.slice(0, 4).map((mod) => (
                      <Link
                        key={mod.name}
                        href={`/phu-tung?make=${encodeURIComponent(maker.name)}&model=${encodeURIComponent(mod.name)}`}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-sky-100 hover:text-sky-700 text-slate-700 text-[11px] font-semibold transition"
                      >
                        {mod.name}
                      </Link>
                    ))}
                    {maker.models.length > 4 && (
                      <span className="px-1.5 py-0.5 text-[10px] text-slate-500 font-bold">
                        +{maker.models.length - 4}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <Link
                href={`/hang-xe/${maker.slug}`}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 whitespace-nowrap rounded-xl bg-slate-50 hover:bg-sky-600 text-slate-700 hover:text-white font-bold text-xs border border-slate-200 hover:border-sky-600 transition"
              >
                <span>{dict.hangXePage.viewModels}</span>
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
          router.push("/ho-so");
        }}
      />
    </div>
  );
}
