"use client";

import { Award, ShoppingCart } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { Product, ProductTier } from "@/lib/api";

interface PartTierComparisonProps {
  product: Product & { tiers?: ProductTier[] };
  dict: ReturnType<typeof getDictionary>;
  onAddToCart: (p: Product) => void;
  isGarageUser: boolean;
  selectedTierId?: string | null;
  onSelectTier?: (tier: ProductTier) => void;
}

// PartTierComparison allows customers and garages to compare Genuine vs OEM vs Aftermarket tiers for the same OEM.
export default function PartTierComparison({
  product,
  dict,
  onAddToCart,
  isGarageUser,
  selectedTierId,
  onSelectTier,
}: PartTierComparisonProps) {
  const pdict = dict.productDetail;

  const tiers: ProductTier[] = product.tiers ?? [];
  if (tiers.length === 0) return null;
  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-5 border-b border-slate-100">
        <div>
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Award className="h-5 w-5 text-sky-600" />
            <span>{pdict.tierTitle}</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">{pdict.tierSubtitle}</p>
        </div>
        <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 self-start sm:self-auto border border-slate-200">
          OEM: {product.oem_number}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
        {tiers.map((tier) => {
          const effectivePrice = isGarageUser ? tier.wholesale_price : tier.retail_price;
          const isSelected = selectedTierId ? selectedTierId === tier.id : tier.is_recommended;

          return (
            <div
              key={tier.id}
              className={`rounded-xl p-4 sm:p-5 flex flex-col justify-between transition border ${
                isSelected
                  ? "border-sky-500 bg-sky-50/30 ring-1 ring-sky-500/20 shadow-xs"
                  : "border-slate-200 bg-slate-50/50 hover:bg-slate-50"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className={`whitespace-nowrap text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      tier.is_recommended
                        ? "bg-sky-600 text-white"
                        : tier.tier_key === "GENUINE"
                        ? "bg-rose-100 text-rose-800 border border-rose-200"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {tier.badge}
                  </span>
                  {isSelected && (
                    <span className="whitespace-nowrap text-[10px] font-bold text-sky-700 bg-sky-100 px-2 py-0.5 rounded-full">
                      {pdict.tierCurrent}
                    </span>
                  )}
                </div>

                <h4 className="font-black text-sm text-slate-900">{tier.name}</h4>
                <p className="text-xs text-slate-600 font-semibold mt-0.5">{tier.brand_name}</p>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">{tier.description}</p>

                <div className="mt-4 pt-3 border-t border-slate-200/80 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>{pdict.tierDurability}:</span>
                    <strong className="text-slate-900">{tier.durability}</strong>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{pdict.warrantyMonths}:</span>
                    <strong className="text-slate-900">{tier.warranty_months} tháng</strong>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-200">
                <div className="mb-3">
                  <span className="text-[11px] text-slate-500 block">
                    {isGarageUser ? pdict.wholesalePrice : pdict.retailPrice}
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-base font-black text-sky-700">
                      {formatVnd(effectivePrice)}
                    </span>
                    {tier.original_price > effectivePrice && (
                      <span className="text-xs text-slate-500 line-through">
                        {formatVnd(tier.original_price)}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (onSelectTier) {
                      onSelectTier(tier);
                    } else {
                      onAddToCart({
                        ...product,
                        retail_price: tier.retail_price,
                        wholesale_price: tier.wholesale_price,
                        name: `${product.name} [${tier.name}]`,
                        grade: tier.tier_key,
                      });
                    }
                  }}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs ${
                    isSelected
                      ? "bg-sky-600 hover:bg-sky-500 text-white"
                      : "bg-white hover:bg-slate-100 text-slate-800 border border-slate-300"
                  }`}
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  <span>{isSelected ? pdict.tierCurrent : pdict.tierSelect}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
