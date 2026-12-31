"use client";
import Link from "next/link";
import { Package, Star } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import type { Product } from "@/lib/api";
import { normalizeGrade } from "./catalogQuery";

// Shop listings carry no wholesale price.
type CardProduct = Omit<Product, "wholesale_price"> & Partial<Pick<Product, "wholesale_price">>;

interface Props {
  product: CardProduct;
  isGarage?: boolean;
  activeCar?: string;
  fits?: boolean | null;
}

const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + "\u00a0đ";

export const PRODUCT_GRID = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";

// CatalogProductCard is the single product tile used by every storefront listing.
export default function CatalogProductCard({ product: p, isGarage = false, activeCar = "", fits = null }: Props) {
  const dict = getDictionary("vi");
  const cp = dict.catalogPage;
  const grade = normalizeGrade(p.grade);
  const gradeLabel = grade === "OEM" ? dict.featured.oem : grade === "GENUINE" ? dict.featured.genuine : dict.featured.aftermarket;
  const price = (isGarage && p.wholesale_price) || p.retail_price;
  const original = p.original_price ?? 0;
  const discount = original > price ? Math.round((1 - price / original) * 100) : 0;
  const inStock = p.stock_quantity > 0;

  return (
    <Link
      href={`/phu-tung/${p.slug}`}
      className="flex min-w-0 flex-col border border-transparent bg-white shadow-sm transition hover:border-sky-600"
    >
      <div className="relative aspect-square bg-slate-50">
        {p.image_url ? (
          <img src={p.image_url} alt={p.name} loading="lazy" className="h-full w-full object-contain" />
        ) : (
          <span className="flex h-full items-center justify-center text-slate-300">
            <Package className="h-14 w-14" strokeWidth={1} />
          </span>
        )}
        {discount > 0 && (
          <span className="absolute right-0 top-0 bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800">
            -{discount}%
          </span>
        )}
        {!inStock && (
          <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-1 text-center text-xs text-white">
            {dict.featured.outOfStock}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-2">
        <h3 title={p.name} className="line-clamp-2 min-h-[2.5rem] break-words text-sm leading-5 text-slate-900">
          {p.name}
        </h3>
        <div className="mt-1.5 flex flex-wrap gap-1 text-[11px] leading-4">
          <span className="border border-sky-600 px-1 text-sky-700">{gradeLabel}</span>
          {isGarage && <span className="border border-amber-600 px-1 text-amber-700">{cp.wholesalePrice}</span>}
          {fits !== null && (
            <span
              title={(fits ? cp.compatible : cp.incompatible).replace("{car}", activeCar)}
              className={`max-w-full truncate px-1 py-px ${fits ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
            >
              {(fits ? cp.compatible : cp.incompatible).replace("{car}", activeCar)}
            </span>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-1.5 pt-2">
          <span className="whitespace-nowrap text-base font-bold tabular-nums text-sky-700">{formatVnd(price)}</span>
          {discount > 0 && (
            <span className="whitespace-nowrap text-xs tabular-nums text-slate-500 line-through">{formatVnd(original)}</span>
          )}
        </div>
        <div className="mt-1 flex min-h-[1rem] items-center gap-2 text-xs text-slate-500">
          {(p.rating_count ?? 0) > 0 && (
            <span className="flex items-center gap-0.5">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {(p.rating_avg ?? 0).toLocaleString("vi-VN")}
            </span>
          )}
          {(p.sold_count ?? 0) > 0 && <span>{dict.review.sold.replace("{count}", String(p.sold_count))}</span>}
        </div>
        {p.seller_name && <p className="mt-1 truncate text-xs text-slate-500">{p.seller_name}</p>}
      </div>
    </Link>
  );
}
