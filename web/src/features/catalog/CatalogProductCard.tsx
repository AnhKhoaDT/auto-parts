"use client";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Minus, Plus, ShoppingBag } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { Product } from "@/lib/api";
import { normalizeGrade, unitPrice } from "./catalogQuery";
import ProductStats from "@/features/review/ProductStats";
import ShopName from "./ShopName";

interface Props {
  dict: ReturnType<typeof getDictionary>;
  product: Product;
  isGarage: boolean;
  activeCar: string;
  fits: boolean | null;
  inCartQty: number;
  onAdd: (p: Product, el: HTMLElement) => void;
  onChangeQty: (p: Product, qty: number) => void;
  onBuyNow: (p: Product) => void;
}

const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + "\u00a0đ";

export default function CatalogProductCard({
  dict,
  product: p,
  isGarage,
  activeCar,
  fits,
  inCartQty,
  onAdd,
  onChangeQty,
  onBuyNow,
}: Props) {
  const cp = dict.catalogPage;
  const grade = normalizeGrade(p.grade);
  const gradeLabel = grade === "OEM" ? cp.gradeOEM : grade === "GENUINE" ? cp.gradeGenuine : cp.gradeAftermarket;
  const price = unitPrice(p, isGarage);
  const inStock = p.stock_quantity > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between hover:border-slate-400 transition group min-w-0">
      <div className="min-w-0">
        {p.image_url && (
          <Link
            href={`/phu-tung/${p.slug}`}
            className="block mb-3 aspect-[4/3] rounded-lg overflow-hidden bg-slate-50 border border-slate-100"
          >
            { }
            <img src={p.image_url} alt={p.name} className="w-full h-full object-contain" />
          </Link>
        )}
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
            {gradeLabel}
          </span>
          <span className="text-[10px] font-mono text-slate-500 truncate">
            {cp.oem}: {p.oem_number}
          </span>
        </div>
        <Link href={`/phu-tung/${p.slug}`}>
          <h3 className="font-bold text-slate-900 text-sm mb-1 leading-snug line-clamp-2 break-words group-hover:text-sky-700 transition">
            {p.name}
          </h3>
        </Link>
        <span className="text-xs text-slate-500 block mb-2 font-medium truncate">{p.brand_name}</span>
        <div className="mb-2">
          <ProductStats rating={p.rating_avg} count={p.rating_count} sold={p.sold_count} />
        </div>
        <ShopName name={p.seller_name} slug={p.seller_slug} />
        <div className="mb-3">
          {fits === true ? (
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 max-w-full">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span className="truncate">{cp.compatible.replace("{car}", activeCar)}</span>
            </div>
          ) : fits === false ? (
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 max-w-full">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span className="truncate">{cp.incompatible.replace("{car}", activeCar)}</span>
            </div>
          ) : (
            <span className="text-[10px] text-slate-500">{cp.unverified}</span>
          )}
        </div>
        <div className="text-[10px] text-slate-500 mb-3">
          {cp.warranty.replace("{months}", String(p.warranty_months))}
        </div>
      </div>
      <div className="pt-3 border-t border-slate-100 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-base font-black text-slate-900 whitespace-nowrap tabular-nums">
              {formatVnd(price)}
            </span>
            {(p.original_price ?? 0) > price && (
              <span className="text-[11px] text-slate-500 line-through whitespace-nowrap tabular-nums">
                {formatVnd(p.original_price!)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-[11px] font-bold whitespace-nowrap ${inStock ? "text-emerald-700" : "text-rose-600"}`}>
              {inStock ? dict.featured.stockLeft.replace("{qty}", String(p.stock_quantity)) : dict.featured.outOfStock}
            </span>
            {isGarage && (
              <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1 py-0.5 rounded border border-amber-200 whitespace-nowrap">
                {cp.wholesalePrice}
              </span>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {inCartQty > 0 ? (
            <div className="min-h-[40px] rounded-lg bg-emerald-600 text-white flex items-center justify-between px-1">
              <button
                type="button"
                aria-label={cp.decreaseQty}
                onClick={() => onChangeQty(p, inCartQty - 1)}
                className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-emerald-700"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-bold tabular-nums" aria-live="polite">{inCartQty}</span>
              <button
                type="button"
                aria-label={cp.increaseQty}
                disabled={inCartQty >= p.stock_quantity}
                onClick={() => onChangeQty(p, inCartQty + 1)}
                className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!inStock}
              onClick={(e) => onAdd(p, e.currentTarget)}
              className="min-h-[40px] px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed text-white bg-slate-900 hover:bg-slate-800"
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{cp.addToCart}</span>
            </button>
          )}
          <button
            type="button"
            disabled={!inStock}
            onClick={() => onBuyNow(p)}
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-bold bg-sky-700 hover:bg-sky-600 text-white transition flex items-center justify-center whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {cp.buyNow}
          </button>
        </div>
      </div>
    </div>
  );
}
