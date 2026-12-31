"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi, HomeOverview, Product as ApiProduct } from "@/lib/api";
import { readActiveCarFilter, saveActiveCarFilter, clearActiveCarFilter } from "@/lib/carFilter";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import HeroBannerCarousel from "@/components/home/HeroBannerCarousel";
import ValuePillars from "@/components/home/ValuePillars";
import CategoriesGrid from "@/components/home/CategoriesGrid";
import FeaturedProductTabs from "@/components/home/FeaturedProductTabs";
import BrandsGrid from "@/components/home/BrandsGrid";

// HomePage composes the marketplace landing: banners, vehicle filter, categories and product feed.
export default function HomePage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const { user, fetchUser, logout, isLoading } = useAuth();

  // Vehicle selector filter states
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedMake, setSelectedMake] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [selectedEngine, setSelectedEngine] = useState("");
  const [activeCarFilter, setActiveCarFilter] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const { cartCount } = useCart();
  const [overview, setOverview] = useState<HomeOverview | null>(null);
  const [apiProducts, setApiProducts] = useState<ApiProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);

  useEffect(() => {
    fetchUser();

    let savedMake = "";
    let savedModel = "";
    const { filter: savedFilter, meta } = readActiveCarFilter();
    if (savedFilter) {
      setActiveCarFilter(savedFilter);
      if (meta) {
        if (meta.year) setSelectedYear(meta.year);
        if (meta.make) {
          setSelectedMake(meta.make);
          savedMake = meta.make;
        }
        if (meta.model) {
          setSelectedModel(meta.model);
          savedModel = meta.model;
        }
        if (meta.engine) setSelectedEngine(meta.engine);
      }
    }

    // Load unified home overview with ETag caching (single consolidated request)
    catalogApi
      .getHomeOverview()
      .then((data) => {
        if (data) {
          setOverview(data);
          if (!savedMake && data.featuredProducts && data.featuredProducts.length > 0) {
            setApiProducts(data.featuredProducts);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (savedMake) {
          catalogApi
            .getProducts({ make: savedMake, model: savedModel || undefined, limit: 12 })
            .then((res) => setApiProducts(res?.products || []))
            .catch(() => {})
            .finally(() => setProductsLoading(false));
        } else {
          setProductsLoading(false);
        }
      });
  }, [fetchUser]);

  const handleApplyVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedMake && selectedModel) {
      const yearPart = selectedYear ? `(${selectedYear}) ` : "";
      const formatted = `${selectedMake} ${selectedModel} ${yearPart}${selectedEngine}`.trim();
      setActiveCarFilter(formatted);
      saveActiveCarFilter(formatted, {
        year: selectedYear,
        make: selectedMake,
        model: selectedModel,
        engine: selectedEngine,
      });
      setProductsLoading(true);
      catalogApi
        .getProducts({ make: selectedMake, model: selectedModel, limit: 12 })
        .then((res) => setApiProducts(res?.products || []))
        .catch(() => {})
        .finally(() => setProductsLoading(false));
    }
  };

  const handleResetVehicle = () => {
    setSelectedYear("");
    setSelectedMake("");
    setSelectedModel("");
    setSelectedEngine("");
    setActiveCarFilter("");
    clearActiveCarFilter();
    if (overview?.featuredProducts && overview.featuredProducts.length > 0) {
      setApiProducts(overview.featuredProducts);
    } else {
      setProductsLoading(true);
      catalogApi
        .getProducts({ limit: 12 })
        .then((res) => setApiProducts(res?.products || []))
        .catch(() => {})
        .finally(() => setProductsLoading(false));
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-slate-900 antialiased flex flex-col justify-between">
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
        initialCategories={overview?.categories}
        initialSettings={overview?.settings}
        skipInitialFetch={true}
      />

      <main className="mx-auto max-w-page w-full px-3 sm:px-5 py-4 space-y-4 flex-1">
        <HeroBannerCarousel
          dict={dict}
          selectedYear={selectedYear}
          setSelectedYear={setSelectedYear}
          selectedMake={selectedMake}
          setSelectedMake={setSelectedMake}
          selectedModel={selectedModel}
          setSelectedModel={setSelectedModel}
          selectedEngine={selectedEngine}
          setSelectedEngine={setSelectedEngine}
          activeCarFilter={activeCarFilter}
          onApplyVehicle={handleApplyVehicle}
          onResetVehicle={handleResetVehicle}
          initialBanners={overview?.banners}
          initialVehicles={overview?.vehicles}
        />

        <ValuePillars dict={dict} initialSettings={overview?.settings} />

        <CategoriesGrid dict={dict} initialCategories={overview?.categories} />

        <FeaturedProductTabs dict={dict} products={apiProducts} isLoading={productsLoading} />

        <BrandsGrid dict={dict} />
      </main>

      <Footer dict={dict} initialSettings={overview?.settings} skipInitialFetch={true} />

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
