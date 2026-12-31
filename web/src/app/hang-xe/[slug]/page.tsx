"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Car, Wrench } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi, Product } from "@/lib/api";
import { MakeSummary, groupMakes } from "@/features/catalog/vehicleMakes";
import CatalogProductCard, { PRODUCT_GRID } from "@/features/catalog/CatalogProductCard";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import Breadcrumbs from "@/components/common/Breadcrumbs";

// HangXeDetailPage renders specific automaker vehicle models and compatible components.
export default function HangXeDetailPage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const params = useParams();
  const slug = typeof params?.slug === "string" ? params.slug.toLowerCase() : "";
  const { user, logout, isLoading } = useAuth();
  const { cartCount } = useCart();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [activeCarFilter, setActiveCarFilter] = useState("");
  const [make, setMake] = useState<MakeSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const saved = localStorage.getItem("kv_active_car_filter");
    if (saved) setActiveCarFilter(saved);
    let cancelled = false;
    setStatus("loading");
    catalogApi
      .getVehicles()
      .then(async (res) => {
        const found = groupMakes(res.vehicles || []).find((m) => m.slug === slug) ?? null;
        const pRes = found ? await catalogApi.getProducts({ make: found.name, limit: 8 }) : null;
        if (cancelled) return;
        setMake(found);
        setProducts(pRes?.products || []);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);
  const makeName = make?.name ?? "";
  return (
    <div className="min-h-screen bg-canvas text-slate-900 antialiased flex flex-col md:pb-12">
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

      <main className="mx-auto max-w-page w-full px-3 sm:px-5 py-6 flex-1 space-y-6">
        <Breadcrumbs
          items={[
            { label: dict.hangXePage.allMakesBreadcrumb, href: "/hang-xe" },
            { label: makeName || slug },
          ]}
        />
        {status === "loading" && (
          <p className="text-sm text-slate-500" aria-busy="true">{dict.hangXePage.loading}</p>
        )}
        {status === "error" && (
          <p role="alert" className="text-sm text-rose-700">{dict.hangXePage.loadError}</p>
        )}
        {status === "ready" && !make && (
          <div className="bg-white shadow-sm rounded-xl p-10 text-center space-y-4">
            <p className="text-sm text-slate-700">{dict.hangXePage.notFound}</p>
            <Link
              href="/hang-xe"
              className="inline-block px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-800"
            >
              {dict.hangXePage.backToMakes}
            </Link>
          </div>
        )}
        {make && (
          <>
            <div className="border-b border-slate-200 pb-5">
              <div className="max-w-2xl border-l-4 border-sky-600 pl-4 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 uppercase tracking-wider">
                  <Car className="h-3.5 w-3.5" />
                  <span>{dict.hangXePage.genuineBadge}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 break-words">
                  {dict.hangXePage.partsTitlePrefix}{makeName}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {dict.hangXePage.subtitle}
                </p>
              </div>
            </div>
            <section className="bg-white rounded-xl shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">
                  {dict.hangXePage.modelsList} {makeName}
                </h2>
                <Link
                  href={`/phu-tung?make=${encodeURIComponent(makeName)}`}
                  className="text-xs font-bold text-sky-700 hover:text-sky-800 transition"
                >
                  {dict.hangXePage.viewAllPartsForMake}{makeName} →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {make.models.map((model) => (
                  <Link
                    key={model.name}
                    href={`/phu-tung?make=${encodeURIComponent(makeName)}&model=${encodeURIComponent(model.name)}`}
                    className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:border-slate-400 hover:bg-white transition group block min-w-0"
                  >
                    <span title={model.name} className="block text-xs font-bold text-slate-900 group-hover:text-sky-700 transition line-clamp-2 break-words">
                      {model.name}
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-0.5 tabular-nums">
                      {dict.hangXePage.yearRange
                        .replace("{from}", String(model.yearFrom))
                        .replace("{to}", String(model.yearTo))}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
            <section className="space-y-4">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Wrench className="h-4 w-4 text-sky-600" />
                <span>{dict.hangXePage.compatiblePartsFor} {makeName}</span>
              </h2>
              {products.length === 0 && (
                <p className="text-sm text-slate-500">{dict.hangXePage.noParts}</p>
              )}
              <div className={PRODUCT_GRID}>
                {products.map((p) => (
                  <CatalogProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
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
