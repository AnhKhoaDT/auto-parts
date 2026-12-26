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
import FeaturedProductTabs, { DisplayProduct } from "@/components/home/FeaturedProductTabs";
import BrandsGrid from "@/components/home/BrandsGrid";
import AddToCartModal from "@/components/product/AddToCartModal";
import { triggerFlyToCart } from "@/lib/flyToCart";
import { toast } from "@/components/ui/ToastProvider";

// HomePage composes decoupled architectural components in a balanced Sky Blue, White, and Black theme.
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
  const { items, cartCount, addToCart, updateQuantity } = useCart();
  const [overview, setOverview] = useState<HomeOverview | null>(null);
  const [apiProducts, setApiProducts] = useState<ApiProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [modalProduct, setModalProduct] = useState<{
    product: DisplayProduct;
    sourceEl: HTMLElement | null;
  } | null>(null);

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
    <div className="min-h-screen bg-slate-100/70 text-slate-900 antialiased flex flex-col justify-between">
      {/* Decoupled Header Bar */}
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

      {/* Main Body with Balanced Margins and Zero Empty Voids */}
      <main className="mx-auto max-w-[1560px] w-full px-4 sm:px-8 xl:px-12 py-6 space-y-8 flex-1">
        {/* Full-width Hero Banner Carousel & Cascading Vehicle Fitment */}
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

        {/* 4 Technical Service Value Pillars */}
        <ValuePillars dict={dict} initialSettings={overview?.settings} />

        {/* Categories Bento Grid */}
        <CategoriesGrid dict={dict} initialCategories={overview?.categories} />

        {/* Featured Products with Tabs */}
        <FeaturedProductTabs
          dict={dict}
          onAddToCart={(p: DisplayProduct, sourceEl?: HTMLElement | null) => {
            setModalProduct({ product: p, sourceEl: sourceEl ?? null });
          }}
          onBuyNow={(p: DisplayProduct) => {
            router.push(`/phu-tung/${p.slug}`);
          }}
          apiProducts={apiProducts}
          cartItems={items}
          isLoading={productsLoading}
        />

        {/* Global Partner Brands */}
        <BrandsGrid dict={dict} />
      </main>

      {/* Decoupled Footer */}
      <Footer dict={dict} initialSettings={overview?.settings} skipInitialFetch={true} />

      {/* Mobile Sticky Bottom Navigation */}
      <MobileBottomNav
        dict={dict}
        user={user}
        cartCount={cartCount}
        onOpenProfile={() => {
          router.push("/ho-so");
        }}
      />

      {modalProduct && (() => {
        const p = modalProduct.product;
        const src = p.raw;
        const targetId = src?.id ?? p.id;
        const existing = items.find((i) => i.id === targetId);
        return (
          <AddToCartModal
            isOpen={true}
            onClose={() => setModalProduct(null)}
            productName={src?.name ?? p.name}
            initialQuantity={existing ? existing.quantity : 1}
            maxQuantity={src?.stock_quantity ?? 50}
            dict={dict}
            isUpdate={Boolean(existing)}
            onConfirm={(qty) => {
              const displayName = src?.name ?? p.name;
              if (existing) {
                updateQuantity(targetId, qty);
              } else {
                addToCart(
                  {
                    id: targetId,
                    slug: src?.slug ?? p.slug,
                    seller_id: src?.seller_id,
                    oem_number: src?.oem_number ?? p.oem,
                    name: displayName,
                    brand_name: src?.brand_name ?? p.brand,
                    grade: src?.grade ?? p.grade,
                    retail_price: src?.retail_price ?? p.price,
                    wholesale_price: src?.wholesale_price ?? p.price,
                    stock_quantity: src?.stock_quantity ?? 10,
                    warranty_months: src?.warranty_months ?? p.warrantyMonths,
                    image_url: src?.image_url,
                  },
                  qty,
                  { silentToast: true }
                );
              }
              setModalProduct(null);
              triggerFlyToCart(modalProduct.sourceEl, () => {
                toast.success(`${dict.toast.addedToCart}: ${displayName}`);
              });
            }}
          />
        );
      })()}
    </div>
  );
}
