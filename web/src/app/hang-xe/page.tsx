"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Car, ChevronRight, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi, Vehicle } from "@/lib/api";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import Breadcrumbs from "@/components/common/Breadcrumbs";

interface AutomakerInfo {
  name: string;
  slug: string;
  country: string;
  description: string;
  popularModels: string[];
}

const AUTOMAKERS: AutomakerInfo[] = [
  {
    name: "Toyota",
    slug: "toyota",
    country: "Nhật Bản",
    description: "Hãng xe phổ biến nhất Việt Nam với độ bền bỉ cao, phụ tùng dồi dào, chuẩn mã EPC.",
    popularModels: ["Vios", "Corolla Cross", "Camry", "Fortuner", "Innova", "Hilux", "Yaris Cross"],
  },
  {
    name: "Honda",
    slug: "honda",
    country: "Nhật Bản",
    description: "Động cơ VTEC tiết kiệm nhiên liệu, cảm giác lái thể thao, phụ tùng chuẩn Denso / OEM.",
    popularModels: ["City", "CR-V", "Civic", "HR-V", "BR-V", "Accord"],
  },
  {
    name: "VinFast",
    slug: "vinfast",
    country: "Việt Nam",
    description: "Hãng xe điện & xe xăng thương hiệu Việt, đầy đủ linh kiện gầm, điện áp cao và phụ tùng OEM.",
    popularModels: ["VF 3", "VF 5", "VF e34", "VF 7", "VF 8", "VF 9", "Lux A2.0", "Lux SA2.0", "Fadil"],
  },
  {
    name: "Mazda",
    slug: "mazda",
    country: "Nhật Bản",
    description: "Thiết kế KODO sang trọng, động cơ SkyActiv-G, phụ tùng máy và gầm chất lượng cao.",
    popularModels: ["Mazda 3", "CX-5", "Mazda 2", "CX-8", "Mazda 6", "CX-30"],
  },
  {
    name: "Hyundai",
    slug: "hyundai",
    country: "Hàn Quốc",
    description: "Đa dạng trang bị tiện nghi, máy xăng Smartstream và máy dầu eVGT bền bỉ.",
    popularModels: ["Accent", "Santa Fe", "Tucson", "Creta", "Grand i10", "Elantra", "Custin"],
  },
  {
    name: "Kia",
    slug: "kia",
    country: "Hàn Quốc",
    description: "Thiết kế hiện đại, nhiều công nghệ hỗ trợ lái, phụ tùng Mobis chuẩn hãng.",
    popularModels: ["Seltos", "Sonet", "Carnival", "K3", "Morning", "Sorento", "Carens"],
  },
  {
    name: "Ford",
    slug: "ford",
    country: "Hoa Kỳ",
    description: "Khung gầm cứng vững, động cơ EcoBoost và Bi-Turbo Diesel mạnh mẽ hàng đầu.",
    popularModels: ["Ranger", "Everest", "Territory", "Explorer", "Transit"],
  },
  {
    name: "Mitsubishi",
    slug: "mitsubishi",
    country: "Nhật Bản",
    description: "Thực dụng, tiết kiệm chi phí vận hành với động cơ MIVEC chuẩn Nhật.",
    popularModels: ["Xpander", "Xforce", "Outlander", "Attrage", "Triton", "Pajero Sport"],
  },
  {
    name: "Mercedes-Benz",
    slug: "mercedes-benz",
    country: "Đức",
    description: "Dòng xe sang chuẩn Đức, mã phụ tùng OEM độc quyền, chuẩn xác tuyệt đối.",
    popularModels: ["C-Class", "E-Class", "GLC 200/300", "S-Class", "GLB"],
  },
];

// HangXePage lists major automotive manufacturers with matching vehicle models.
export default function HangXePage() {
  const dict = getDictionary("vi");
  const { user, logout, isLoading } = useAuth();
  const { cartCount } = useCart();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [activeCarFilter, setActiveCarFilter] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("kv_active_car_filter");
    if (saved) setActiveCarFilter(saved);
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
            { label: dict.hangXePage.allMakesBreadcrumb },
          ]}
        />

        {/* Page Header */}
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-white relative overflow-hidden">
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

        {/* Automakers Bento Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {AUTOMAKERS.map((maker) => (
            <div
              key={maker.slug}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-sky-500 hover:shadow-md transition group flex flex-col justify-between"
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
                        {maker.country}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed mb-4 line-clamp-2">
                  {maker.description}
                </p>

                <div className="mb-4">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Dòng xe tiêu biểu:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {maker.popularModels.slice(0, 4).map((mod) => (
                      <Link
                        key={mod}
                        href={`/phu-tung?make=${encodeURIComponent(maker.name)}&model=${encodeURIComponent(mod)}`}
                        className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-sky-100 hover:text-sky-700 text-slate-700 text-[11px] font-semibold transition"
                      >
                        {mod}
                      </Link>
                    ))}
                    {maker.popularModels.length > 4 && (
                      <span className="px-1.5 py-0.5 text-[10px] text-slate-400 font-bold">
                        +{maker.popularModels.length - 4}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <Link
                href={`/hang-xe/${maker.slug}`}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-50 hover:bg-sky-600 text-slate-700 hover:text-white font-bold text-xs border border-slate-200 hover:border-sky-600 transition"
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
          window.location.href = "/ho-so";
        }}
      />
    </div>
  );
}
