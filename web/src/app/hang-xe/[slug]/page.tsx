"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Car, ChevronRight, ShieldCheck, Wrench, Filter } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi, Product, Vehicle } from "@/lib/api";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import Breadcrumbs from "@/components/common/Breadcrumbs";

// HangXeDetailPage renders specific automaker vehicle models and compatible components.
export default function HangXeDetailPage() {
  const dict = getDictionary("vi");
  const params = useParams();
  const slug = typeof params?.slug === "string" ? params.slug : "toyota";
  const makeName = slug.charAt(0).toUpperCase() + slug.slice(1).replace("-", " ");

  const { user, logout, isLoading } = useAuth();
  const { cartCount, addToCart } = useCart();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [activeCarFilter, setActiveCarFilter] = useState("");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem("kv_active_car_filter");
    if (saved) setActiveCarFilter(saved);

    catalogApi
      .getVehicles(makeName)
      .then((res) => {
        if (res.vehicles && res.vehicles.length > 0) {
          setVehicles(res.vehicles);
        }
      })
      .catch(() => {});

    catalogApi
      .getProducts({ limit: 8 })
      .then((res) => {
        if (res.products && res.products.length > 0) {
          setProducts(res.products);
        }
      })
      .catch(() => {});
  }, [makeName]);

  const uniqueModels = Array.from(new Set(vehicles.map((v) => v.model)));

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
            { label: dict.hangXePage.allMakesBreadcrumb, href: "/hang-xe" },
            { label: makeName },
          ]}
        />

        {/* Header Hero */}
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-white relative overflow-hidden">
          <div className="max-w-2xl relative z-10">
            <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 border border-sky-400/40 px-3 py-0.5 text-xs font-semibold text-sky-300">
              <Car className="h-3.5 w-3.5 text-sky-400" />
              <span>{dict.hangXePage.genuineBadge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mb-2">
              Phụ Tùng Xe {makeName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {dict.hangXePage.subtitle}
            </p>
          </div>
        </div>

        {/* Vehicle Models for this Make */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Car className="h-4 w-4 text-sky-600" />
              <span>{dict.hangXePage.modelsList} {makeName}</span>
            </h2>
            <Link
              href={`/phu-tung?q=${encodeURIComponent(makeName)}`}
              className="text-xs font-bold text-sky-600 hover:text-sky-700 transition"
            >
              Xem tất cả phụ tùng {makeName} →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {(uniqueModels.length > 0 ? uniqueModels : ["Vios", "Corolla Cross", "Camry", "Fortuner", "Innova", "Hilux"]).map(
              (model) => (
                <Link
                  key={model}
                  href={`/phu-tung?q=${encodeURIComponent(`${makeName} ${model}`)}`}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-sky-500 hover:bg-sky-50/40 transition text-center group block"
                >
                  <span className="block text-xs font-bold text-slate-900 group-hover:text-sky-600 transition">
                    {model}
                  </span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">
                    Linh kiện OEM
                  </span>
                </Link>
              )
            )}
          </div>
        </section>

        {/* Featured parts for this make */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-sky-600" />
              <span>{dict.hangXePage.compatiblePartsFor} {makeName}</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {products.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-sky-500 hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-mono font-bold text-slate-400 block mb-1">
                    OEM: {p.oem_number}
                  </span>
                  <h3 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-2 mb-2">
                    {p.name}
                  </h3>
                  <div className="text-xs font-black text-sky-700 mb-3">
                    {new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(p.retail_price)}
                  </div>
                </div>

                <Link
                  href={`/phu-tung/${p.slug}`}
                  className="w-full text-center py-2 rounded-xl bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 text-xs font-bold transition"
                >
                  Chi tiết phụ tùng
                </Link>
              </div>
            ))}
          </div>
        </section>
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
