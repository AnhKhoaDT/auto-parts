"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, PackageCheck, Zap } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { Product as ApiProduct } from "@/lib/api";
import type { CartItem } from "@/features/cart/useCart";
import ProductStats from "@/features/review/ProductStats";
import ShopName from "@/features/catalog/ShopName";
import { useFeature } from "@/features/settings/useFeature";

export interface DisplayProduct {
  id: string;
  slug: string;
  oem: string;
  name: string;
  brand: string;
  grade: string;
  price: number;
  originalPrice: number;
  warrantyMonths: number;
  compatible: string;
  tab: string;
  raw?: ApiProduct;
}

interface FeaturedProductTabsProps {
  dict: ReturnType<typeof getDictionary>;
  onAddToCart: (product: DisplayProduct, sourceEl?: HTMLElement | null) => void;
  onBuyNow?: (product: DisplayProduct) => void;
  apiProducts?: ApiProduct[];
  cartItems?: CartItem[];
  isLoading?: boolean;
}

// FeaturedProductTabs renders tabbed API products in a crisp light e-commerce layout.
export default function FeaturedProductTabs({
  dict,
  onAddToCart,
  onBuyNow,
  apiProducts,
  cartItems,
  isLoading = false,
}: FeaturedProductTabsProps) {
  const b2b = useFeature("b2b_garage");
  const [activeTab, setActiveTab] = useState<"COMPATIBLE" | "MAINTENANCE" | "WHOLESALE">("COMPATIBLE");

  const displayList: DisplayProduct[] = (apiProducts ?? []).map((p, idx) => ({
    id: p.id,
    slug: p.slug,
    oem: p.oem_number,
    name: p.name,
    brand: p.brand_name || "OEM Parts",
    grade: p.grade === "OEM_GENUINE" ? "OEM" : p.grade === "AFTERMARKET_PREMIUM" ? "AFTERMARKET" : "GENUINE",
    price: p.retail_price,
    originalPrice: p.original_price && p.original_price > p.retail_price ? p.original_price : 0,
    warrantyMonths: p.warranty_months,
    compatible: p.category_name || dict.featured.defaultCompatible,
    tab: idx % 3 === 0 ? "COMPATIBLE" : idx % 3 === 1 ? "MAINTENANCE" : "WHOLESALE",
    raw: p,
  }));

  const formatVnd = (amount: number) => {
    return new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";
  };

  const filtered = displayList.filter((p) => {
    if (activeTab === "COMPATIBLE") return true;
    return p.tab === activeTab;
  });

  return (
    <section>
      <div className="mb-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            {dict.featured.title}
          </h2>
          <p className="text-xs text-slate-500">
            {dict.featured.subtitle}
          </p>
        </div>

        {/* Product Filter Underline Tabs */}
        <div className="flex flex-wrap gap-5 border-b border-slate-200 max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab("COMPATIBLE")}
            className={`min-h-[44px] shrink-0 px-1 py-2 text-xs font-bold border-b-2 transition ${
              activeTab === "COMPATIBLE"
                ? "border-sky-600 text-sky-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            {dict.featured.tabCompatible}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("MAINTENANCE")}
            className={`min-h-[44px] shrink-0 px-1 py-2 text-xs font-bold border-b-2 transition ${
              activeTab === "MAINTENANCE"
                ? "border-sky-600 text-sky-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            }`}
          >
            {dict.featured.tabMaintenance}
          </button>
          {b2b && (
            <button
              type="button"
              onClick={() => setActiveTab("WHOLESALE")}
              className={`min-h-[44px] shrink-0 px-1 py-2 text-xs font-bold border-b-2 transition ${
                activeTab === "WHOLESALE"
                  ? "border-sky-600 text-sky-700"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {dict.featured.tabWholesale}
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-64 rounded-lg bg-white border border-slate-200 animate-pulse p-4" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
          {dict.featured.empty}
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between hover:border-slate-400 transition"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span
                  className={`whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    p.grade === "GENUINE"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : p.grade === "OEM"
                      ? "bg-sky-50 text-sky-700 border border-sky-200"
                      : "bg-slate-100 text-slate-700 border border-slate-200"
                  }`}
                >
                  {p.grade === "GENUINE"
                    ? dict.featured.genuine
                    : p.grade === "OEM"
                    ? dict.featured.oem
                    : dict.featured.aftermarket}
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  OEM: {p.oem}
                </span>
              </div>

              {p.raw?.image_url && (
                <Link
                  href={`/phu-tung/${p.slug}`}
                  className="block mb-3 aspect-[4/3] rounded-lg overflow-hidden bg-slate-50 border border-slate-100"
                >
                  <img
                    src={p.raw.image_url}
                    alt={p.name}
                    className="w-full h-full object-contain"
                  />
                </Link>
              )}

              <Link href={`/phu-tung/${p.slug}`}>
                <h3 className="font-bold text-slate-900 text-sm mb-1 leading-snug line-clamp-2 hover:text-sky-600 transition">
                  {p.name}
                </h3>
              </Link>

              <span className="text-xs text-slate-500 block mb-2 font-medium">
                {p.brand}
              </span>
              <div className="mb-2">
                <ProductStats rating={p.raw?.rating_avg} count={p.raw?.rating_count} sold={p.raw?.sold_count} />
              </div>
              <ShopName name={p.raw?.seller_name} slug={p.raw?.seller_slug} />

              <div className="text-[11px] text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mb-3 space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">
                    {dict.featured.compatible.replace("{vehicles}", p.compatible)}
                  </span>
                </div>
                <div className="text-slate-500 text-[10px] flex items-center justify-between gap-2">
                  <span>{dict.featured.warranty.replace("{months}", p.warrantyMonths.toString())}</span>
                  <span
                    className={`font-bold ${
                      (p.raw?.stock_quantity ?? 0) > 0 ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {(p.raw?.stock_quantity ?? 0) > 0
                      ? dict.featured.stockLeft.replace("{qty}", String(p.raw?.stock_quantity ?? 0))
                      : dict.featured.outOfStock}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-baseline gap-2 mb-3">
                <span className="text-base font-black text-sky-700">
                  {formatVnd(p.price)}
                </span>
                {p.originalPrice > p.price && (
                  <span className="text-xs text-slate-500 line-through">
                    {formatVnd(p.originalPrice)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(() => {
                  const targetId = p.raw?.id ?? p.id;
                  const inCartItem = cartItems?.find((i) => i.id === targetId);
                  return (
                    <button
                      type="button"
                      disabled={(p.raw?.stock_quantity ?? 1) <= 0}
                      onClick={(e) => onAddToCart(p, e.currentTarget)}
                      className={`min-h-[44px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${
                        inCartItem
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "bg-slate-900 hover:bg-slate-800 text-white"
                      }`}
                    >
                      {inCartItem ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {dict.catalogPage.added} ({inCartItem.quantity})
                          </span>
                        </>
                      ) : (
                        <>
                          <PackageCheck className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{dict.featured.addToCart}</span>
                        </>
                      )}
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => (onBuyNow ? onBuyNow(p) : onAddToCart(p))}
                  className="min-h-[44px] px-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs active:scale-[0.98]"
                >
                  <Zap className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{dict.featured.buyNow}</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
    </section>
  );
}
