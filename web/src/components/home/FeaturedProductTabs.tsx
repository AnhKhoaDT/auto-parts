"use client";

import { useState } from "react";
import Link from "next/link";
import type { getDictionary } from "@/lib/i18n";
import type { Product } from "@/lib/api";
import CatalogProductCard, { PRODUCT_GRID } from "@/features/catalog/CatalogProductCard";
import { useFeature } from "@/features/settings/useFeature";

interface FeaturedProductTabsProps {
  dict: ReturnType<typeof getDictionary>;
  products: Product[];
  isLoading?: boolean;
}

// FeaturedProductTabs renders the dense home product feed under a tab bar.
export default function FeaturedProductTabs({ dict, products, isLoading = false }: FeaturedProductTabsProps) {
  const b2b = useFeature("b2b_garage");
  const [activeTab, setActiveTab] = useState(0);
  const tabs = [
    dict.featured.tabCompatible,
    dict.featured.tabMaintenance,
    ...(b2b ? [dict.featured.tabWholesale] : []),
  ];
  const visible = activeTab === 0 ? products : products.filter((_, idx) => idx % 3 === activeTab);

  return (
    <section>
      <div className="mb-2.5 flex gap-2 overflow-x-auto border-b-2 [scrollbar-width:none] sm:justify-center border-sky-600 bg-white sm:gap-8">
        {tabs.map((label, idx) => (
          <button
            key={label}
            type="button"
            aria-pressed={activeTab === idx}
            onClick={() => setActiveTab(idx)}
            className={`min-h-[52px] shrink-0 px-3 text-sm sm:text-base ${
              activeTab === idx ? "font-bold text-sky-700" : "text-slate-600 hover:text-sky-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className={PRODUCT_GRID} aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse bg-white" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="bg-white p-10 text-center text-sm text-slate-500">{dict.featured.empty}</div>
      ) : (
        <div className={PRODUCT_GRID}>
          {visible.map((p) => (
            <CatalogProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      <div className="mt-5 text-center">
        <Link
          href="/phu-tung"
          className="inline-flex min-h-[40px] w-full max-w-sm items-center justify-center border border-slate-300 bg-white text-sm text-slate-700 hover:bg-slate-50"
        >
          {dict.featured.viewMore}
        </Link>
      </div>
    </section>
  );
}
