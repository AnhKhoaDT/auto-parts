"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Package,
  RefreshCw,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AISearchProduct, AISearchResponse } from "@/lib/aiSearchApi";
import { useCart } from "@/features/cart/useCart";

interface AISearchResultsPanelProps {
  data: AISearchResponse | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onClose: () => void;
  onNavigate?: () => void;
  dict: ReturnType<typeof getDictionary>;
}

const formatVnd = (amount: number) =>
  new Intl.NumberFormat("vi-VN").format(amount) + "đ";

function getFallbackMessage(
  notice: string | undefined,
  notices: ReturnType<typeof getDictionary>["aiSearch"]["fallbackNotices"]
): string {
  switch (notice) {
    case "ERR_AI_QUOTA_EXCEEDED":
      return notices.ERR_AI_QUOTA_EXCEEDED;
    case "ERR_AI_BUDGET_EXCEEDED":
      return notices.ERR_AI_BUDGET_EXCEEDED;
    case "ERR_AI_DISABLED":
      return notices.ERR_AI_DISABLED;
    case "ERR_AI_UNAVAILABLE":
      return notices.ERR_AI_UNAVAILABLE;
    default:
      return notices.default;
  }
}

// AISearchResultsPanel displays AI summary, notices, and authoritative catalog cards.
export default function AISearchResultsPanel({
  data,
  loading,
  error,
  onRetry,
  onClose,
  onNavigate,
  dict,
}: AISearchResultsPanelProps) {
  const { addToCart } = useCart();
  const adict = dict.aiSearch;

  const handleAdd = (product: AISearchProduct) => {
    addToCart({
      id: product.id,
      slug: product.slug,
      seller_id: product.seller_id,
      oem_number: product.oem_number,
      name: product.name,
      brand_name: product.seller_name,
      image_url: product.image_url || undefined,
      grade: product.grade,
      retail_price: product.retail_price,
      wholesale_price: product.retail_price,
      stock_quantity: product.available_stock,
      warranty_months: 0,
    });
  };

  return (
    <div className="border-t border-slate-200 bg-slate-50/80 max-h-[60vh] overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-3 py-2 bg-slate-100 border-b border-slate-200">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 truncate">
            {adict.panelTitle}
          </span>
          {data && !loading && !error && (
            <span
              className={
                data.mode === "ai"
                  ? "px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800"
                  : "px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800"
              }
            >
              {data.mode === "ai" ? adict.modeAiBadge : adict.modeFallbackBadge}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={adict.closeBtn}
          className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -my-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3 space-y-3">
        {loading && (
          <div className="flex items-center justify-center gap-2.5 py-6 text-xs font-medium text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-sky-700 shrink-0" />
            <span>{adict.loading}</span>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-red-900">{adict.errorTitle}</p>
              <p className="text-[11px] text-red-700 mt-0.5">{adict.errorDesc}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold shrink-0 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{adict.retryBtn}</span>
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <>
            {data.mode === "fallback" && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{getFallbackMessage(data.notice, adict.fallbackNotices)}</span>
              </div>
            )}

            {data.summary && (
              <p className="text-xs leading-relaxed text-slate-800 bg-white border border-slate-200 rounded-lg p-2.5">
                {data.summary}
              </p>
            )}

            {data.need_clarification && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-[11px] text-sky-900">
                <span className="font-bold">{adict.clarificationLabel}: </span>
                <span>{data.need_clarification}</span>
              </div>
            )}

            {data.caveat && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-900">
                <span className="font-bold">{adict.caveatLabel}: </span>
                <span>{data.caveat}</span>
              </div>
            )}

            {data.products.length === 0 ? (
              <div className="py-6 text-center bg-white rounded-lg border border-slate-200 px-4">
                <p className="text-xs font-bold text-slate-800">{adict.emptyTitle}</p>
                <p className="text-[11px] text-slate-500 mt-1">{adict.emptyDesc}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {data.products.map((product) => {
                  const isVerified = product.confidence === "verified";
                  const outOfStock = product.available_stock <= 0;

                  return (
                    <div
                      key={product.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div className="h-10 w-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 overflow-hidden">
                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <Link
                            href={`/phu-tung/${product.slug}`}
                            onClick={onNavigate}
                            className="text-xs font-bold text-slate-900 hover:text-sky-700 line-clamp-2 block"
                          >
                            {product.name}
                          </Link>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-600">
                            <span className="font-mono font-bold text-sky-800 bg-sky-50 px-1.5 py-0.5 rounded">
                              {adict.oemLabel} {product.oem_number}
                            </span>
                            <Link
                              href={`/shop/${product.seller_slug}`}
                              onClick={onNavigate}
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-sky-700 font-medium"
                            >
                              <Store className="h-3 w-3 shrink-0" />
                              <span className="truncate max-w-[160px]">
                                {adict.sellerLabel} {product.seller_name}
                              </span>
                            </Link>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <span
                              className={
                                isVerified
                                  ? "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                              }
                            >
                              {isVerified ? (
                                <CheckCircle2 className="h-3 w-3 shrink-0" />
                              ) : (
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                              )}
                              <span>
                                {isVerified
                                  ? adict.confidenceVerified
                                  : adict.confidenceUnverified}
                              </span>
                            </span>
                            <span
                              className={
                                outOfStock
                                  ? "text-[10px] font-semibold text-red-700"
                                  : "text-[10px] font-medium text-slate-500"
                              }
                            >
                              {outOfStock
                                ? adict.outOfStock
                                : adict.stockCount.replace(
                                    "{count}",
                                    String(product.available_stock)
                                  )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                        <span className="text-sm font-black text-slate-900 tabular-nums">
                          {formatVnd(product.retail_price)}
                        </span>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleAdd(product)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-lg bg-sky-700 hover:bg-sky-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold transition whitespace-nowrap"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          <span>{outOfStock ? adict.outOfStock : adict.addToCart}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
