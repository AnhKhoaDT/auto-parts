"use client";

import { useEffect, useState } from "react";
import { X, Minus, Plus, ShoppingCart } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";

interface AddToCartModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (quantity: number) => void;
  productName: string;
  initialQuantity: number;
  maxQuantity: number;
  dict: ReturnType<typeof getDictionary>;
  isUpdate: boolean;
}

// AddToCartModal lets the user choose how many units to add before committing to the cart.
export default function AddToCartModal({
  isOpen,
  onClose,
  onConfirm,
  productName,
  initialQuantity,
  maxQuantity,
  dict,
  isUpdate,
}: AddToCartModalProps) {
  const pd = dict.productDetail;
  const [qty, setQty] = useState(initialQuantity);

  // Reset quantity each time the modal opens so users start from the current value.
  useEffect(() => {
    if (isOpen) setQty(initialQuantity);
  }, [isOpen, initialQuantity]);

  // Close modal on Escape key press.
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const decrement = () => setQty((q) => Math.max(1, q - 1));
  const increment = () => setQty((q) => Math.min(maxQuantity, q + 1));

  const handleConfirm = () => {
    onConfirm(qty);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-sky-600 text-white flex items-center justify-center">
              <ShoppingCart className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-black text-slate-900">{pd.selectQuantity}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Product name */}
        <div className="px-5 pt-4 pb-2">
          <p className="text-xs text-slate-500 font-medium line-clamp-2">{productName}</p>
        </div>

        {/* Quantity picker */}
        <div className="px-5 py-4 flex items-center justify-between gap-4">
          <span className="text-sm font-black text-slate-700">{pd.quantityLabel}</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={decrement}
              disabled={qty <= 1}
              className="h-9 w-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-10 text-center text-base font-black text-slate-900 tabular-nums">
              {qty}
            </span>
            <button
              type="button"
              onClick={increment}
              disabled={qty >= maxQuantity}
              className="h-9 w-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Footer buttons */}
        <div className="px-5 pb-5 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition"
          >
            {pd.cancelModal}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-sm"
          >
            {isUpdate ? pd.updateCartQuantity : pd.confirmAddToCart}
          </button>
        </div>
      </div>
    </div>
  );
}
