"use client";
import { useEffect, useState } from "react";
import { Search, Trash2 } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminInventoryApi, AdminProduct } from "@/lib/api";
import { formatVnd } from "./formatVnd";

interface OrderItemRowProps {
  dict: ReturnType<typeof getDictionary>;
  product: AdminProduct | null;
  quantity: number;
  canRemove: boolean;
  onPick: (product: AdminProduct | null) => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

// OrderItemRow picks a catalog product by search so the server prices the line.
export default function OrderItemRow({
  dict,
  product,
  quantity,
  canRemove,
  onPick,
  onQuantity,
  onRemove,
}: OrderItemRowProps) {
  const od = dict.orders;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AdminProduct[]>([]);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (product || q.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      adminInventoryApi
        .getProducts({ search: q, limit: 6 })
        .then((res) => {
          if (cancelled) return;
          setResults(res.products ?? []);
          setSearched(true);
        })
        .catch(() => {
          if (!cancelled) {
            setResults([]);
            setSearched(true);
          }
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, product]);

  const pick = (p: AdminProduct | null) => {
    setQuery("");
    onPick(p);
  };

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center gap-2">
        {product ? (
          <div className="flex-1 min-w-0 flex items-center justify-between gap-3 min-h-[40px] px-3 rounded-lg border border-slate-200 bg-slate-50">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 break-words" title={product.name}>
                {product.name}
              </p>
              <p className="text-[11px] font-mono text-slate-500 break-all">
                {product.oem_number} · {od.stockLabel.replace("{n}", String(product.stock_quantity))}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono font-bold text-slate-800">{formatVnd(product.retail_price)}</span>
              <button
                type="button"
                onClick={() => pick(null)}
                className="text-sky-700 hover:underline font-semibold cursor-pointer"
              >
                {od.changeProduct}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex items-center gap-2 min-h-[40px] px-3 rounded-lg border border-slate-300 focus-within:border-sky-600 bg-white">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              maxLength={100}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={od.productSearchPlaceholder}
              aria-label={od.productSearchPlaceholder}
              className="w-full bg-transparent outline-none"
            />
          </div>
        )}
        <input
          type="number"
          min={1}
          max={product ? Math.max(1, product.stock_quantity) : undefined}
          value={quantity}
          onChange={(e) => onQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
          aria-label={od.qtyLabel}
          className="w-16 min-h-[40px] px-1.5 rounded-lg border border-slate-300 text-center outline-none focus:border-sky-600"
        />
        <button
          type="button"
          disabled={!canRemove}
          onClick={onRemove}
          aria-label={od.cancelOrder}
          className="h-[40px] w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 transition cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      {!product && searched && (
        <ul className="rounded-lg border border-slate-200 divide-y divide-slate-100 bg-white">
          {results.length === 0 ? (
            <li className="px-3 py-2 text-slate-400">{od.noProductFound}</li>
          ) : (
            results.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={p.stock_quantity <= 0}
                  onClick={() => pick(p)}
                  className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900 break-words">{p.name}</span>
                    <span className="block text-[11px] font-mono text-slate-500 break-all">
                      {p.oem_number} · {p.sku}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-mono font-bold">{formatVnd(p.retail_price)}</span>
                    <span className="block text-[11px] text-slate-500">
                      {p.stock_quantity > 0
                        ? od.stockLabel.replace("{n}", String(p.stock_quantity))
                        : od.outOfStock}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
