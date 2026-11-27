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

const SLUG_TO_MAKE: Record<string, string> = {
  toyota: "Toyota",
  honda: "Honda",
  vinfast: "VinFast",
  mazda: "Mazda",
  hyundai: "Hyundai",
  kia: "Kia",
  ford: "Ford",
  mitsubishi: "Mitsubishi",
  "mercedes-benz": "Mercedes-Benz",
};

const FALLBACK_MODELS_BY_MAKE: Record<string, string[]> = {
  Toyota: ["Vios", "Corolla Cross", "Camry", "Fortuner", "Innova", "Hilux"],
  Honda: ["City", "CR-V", "Civic", "HR-V", "BR-V", "Accord"],
  VinFast: ["VF 3", "VF 5", "VF e34", "VF 7", "VF 8", "VF 9", "Lux A2.0", "Fadil"],
  Mazda: ["Mazda 3", "CX-5", "Mazda 2", "CX-8", "Mazda 6", "CX-30"],
  Hyundai: ["Accent", "Santa Fe", "Tucson", "Creta", "Grand i10", "Elantra"],
  Kia: ["Seltos", "Sonet", "Carnival", "K3", "Morning", "Sorento"],
  Ford: ["Ranger", "Everest", "Territory", "Explorer", "Transit"],
  Mitsubishi: ["Xpander", "Xforce", "Outlander", "Attrage", "Triton"],
  "Mercedes-Benz": ["C-Class", "E-Class", "GLC 200/300", "S-Class", "GLB"],
};

// HangXeDetailPage renders specific automaker vehicle models and compatible components.
export default function HangXeDetailPage() {
  const dict = getDictionary("vi");
  const params = useParams();
  const slug = typeof params?.slug === "string" ? params.slug : "toyota";
  const makeName =
    SLUG_TO_MAKE[slug.toLowerCase()] ||
    slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, " ");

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

    Promise.all([
      catalogApi.getVehicles(makeName),
      catalogApi.getProducts({ make: makeName, limit: 8 }),
    ])
      .then(([vRes, pRes]) => {
        if (vRes.vehicles && vRes.vehicles.length > 0) {
          setVehicles(vRes.vehicles);
        }
        if (pRes.products) {
          setProducts(pRes.products);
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

        {/* Editorial Header */}
        <div className="border-b border-slate-200 pb-5">
          <div className="max-w-2xl border-l-4 border-sky-600 pl-4 space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 uppercase tracking-wider">
              <Car className="h-3.5 w-3.5" />
              <span>{dict.hangXePage.genuineBadge}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
              {dict.hangXePage.partsTitlePrefix}{makeName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {dict.hangXePage.subtitle}
            </p>
          </div>
        </div>

        {/* Vehicle Models for this Make */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Car className="h-4 w-4 text-sky-600" />
              <span>{dict.hangXePage.modelsList} {makeName}</span>
            </h2>
            <Link
              href={`/phu-tung?make=${encodeURIComponent(makeName)}`}
              className="text-xs font-bold text-sky-600 hover:text-sky-700 transition"
            >
              {dict.hangXePage.viewAllPartsForMake}{makeName} →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {(uniqueModels.length > 0
              ? uniqueModels
              : FALLBACK_MODELS_BY_MAKE[makeName] || []
            ).map((model) => (
              <Link
                key={model}
                href={`/phu-tung?make=${encodeURIComponent(makeName)}&model=${encodeURIComponent(model)}`}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:border-slate-400 hover:bg-white transition group block"
              >
                  <span className="block text-xs font-bold text-slate-900 group-hover:text-sky-700 transition">
                    {model}
                  </span>
                  <span className="block text-[10px] text-slate-500 mt-0.5">
                    {dict.hangXePage.oemParts}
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
                className="rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400 transition flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-mono font-bold text-slate-400 block mb-1">
                    OEM: {p.oem_number}
                  </span>
                  <h3 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-2 mb-2">
                    {p.name}
                  </h3>
                  <div className="text-xs font-black text-sky-700 mb-3">
                    {new Intl.NumberFormat("vi-VN").format(p.retail_price)} đ
                  </div>
                </div>

                <Link
                  href={`/phu-tung/${p.slug}`}
                  className="w-full text-center py-2.5 rounded-lg bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 text-xs font-bold transition"
                >
                  {dict.hangXePage.viewPartDetail}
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
