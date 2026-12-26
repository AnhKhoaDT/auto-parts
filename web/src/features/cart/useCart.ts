"use client";

import { api } from "@/lib/api";
import { useState, useEffect, useCallback } from "react";
import { toast } from "@/components/ui/ToastProvider";
import { getDictionary } from "@/lib/i18n";
import { fitsCar } from "@/lib/carFilter";

export interface CartCompatibility {
  make: string;
  model: string;
  year_from?: number;
  year_to?: number;
  engine?: string;
}

export interface CartItem {
  id: string;
  tier_id?: string;
  seller_id?: string;
  slug: string;
  oem_number: string;
  name: string;
  brand_name: string;
  image_url?: string;
  grade: string;
  retail_price: number;
  wholesale_price: number;
  quantity: number;
  stock_quantity: number;
  warranty_months: number;
  compatibilities?: CartCompatibility[];
}

export type FitmentCheckResult = "COMPATIBLE" | "INCOMPATIBLE" | "UNKNOWN";

const CART_STORAGE_KEY = "kv_cart_items";
const CART_EVENT_NAME = "kv_cart_updated";

// Helper to read items safely from localStorage.
function readCartFromStorage(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Helper to write items and notify all active tabs.
function writeCartToStorage(items: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(CART_EVENT_NAME));
  } catch {
    // Fail-safe if storage quota exceeded
  }
}

// checkFitmentAgainstCar verifies if a cart item matches the active garage vehicle string.
export function checkFitmentAgainstCar(item: CartItem, activeCarFilter: string): FitmentCheckResult {
  if (!activeCarFilter || activeCarFilter.trim() === "") return "UNKNOWN";
  if (!item.compatibilities || item.compatibilities.length === 0) return "UNKNOWN";

  return fitsCar(item.compatibilities, activeCarFilter) ? "COMPATIBLE" : "INCOMPATIBLE";
}

// useCart hook provides reactive cart state management and persistence.
export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const syncState = useCallback(() => {
    setItems(readCartFromStorage());
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    syncState();

    const handleUpdate = () => syncState();
    window.addEventListener(CART_EVENT_NAME, handleUpdate);
    window.addEventListener("storage", handleUpdate);

    return () => {
      window.removeEventListener(CART_EVENT_NAME, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [syncState]);

  useEffect(() => {
    const missing = readCartFromStorage().filter((i) => !i.seller_id);
    if (missing.length === 0) return;
    Promise.all(missing.map((i) => api.getProductBySlug(i.slug).then((r) => [i.id, r.product.seller_id] as const).catch(() => null)))
      .then((found) => {
        const sellers = new Map(found.filter((f): f is readonly [string, string | undefined] => f !== null));
        const updated = readCartFromStorage().map((i) => ({ ...i, seller_id: i.seller_id ?? sellers.get(i.id) }));
        writeCartToStorage(updated);
        setItems(updated);
      });
  }, []);

  const addToCart = (
    newItem: Omit<CartItem, "quantity">,
    quantity = 1,
    options?: { silentToast?: boolean }
  ) => {
    const current = readCartFromStorage();
    const existingIndex = current.findIndex((i) => i.id === newItem.id);

    let updated: CartItem[];
    if (existingIndex >= 0) {
      updated = [...current];
      const existing = updated[existingIndex];
      const newQty = Math.min(existing.quantity + quantity, existing.stock_quantity || 999);
      updated[existingIndex] = { ...existing, quantity: newQty };
    } else {
      updated = [...current, { ...newItem, quantity }];
    }

    writeCartToStorage(updated);
    setItems(updated);
    if (!options?.silentToast) {
      toast.success(`${getDictionary("vi").toast.addedToCart}: ${newItem.name}`);
    }
  };

  const updateQuantity = (id: string, quantity: number) => {
    const current = readCartFromStorage();
    if (quantity <= 0) {
      removeFromCart(id);
      return;
    }

    const updated = current.map((item) => {
      if (item.id === id) {
        const capped = Math.min(quantity, item.stock_quantity || 999);
        return { ...item, quantity: capped };
      }
      return item;
    });

    writeCartToStorage(updated);
    setItems(updated);
  };

  const removeFromCart = (id: string) => {
    const current = readCartFromStorage();
    const updated = current.filter((i) => i.id !== id);
    writeCartToStorage(updated);
    setItems(updated);
    toast.info(getDictionary("vi").toast.removedFromCart);
  };

  // Remove checked-out or batch-deleted items in one write without spamming per-item toasts.
  const removeMultipleFromCart = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const current = readCartFromStorage();
    const updated = current.filter((i) => !idSet.has(i.id));
    writeCartToStorage(updated);
    setItems(updated);
  };

  const clearCart = () => {
    writeCartToStorage([]);
    setItems([]);
  };

  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalRetail = items.reduce((sum, item) => sum + item.retail_price * item.quantity, 0);
  const subtotalWholesale = items.reduce((sum, item) => sum + item.wholesale_price * item.quantity, 0);

  return {
    items,
    isLoaded,
    cartCount,
    subtotalRetail,
    subtotalWholesale,
    addToCart,
    updateQuantity,
    removeFromCart,
    removeMultipleFromCart,
    clearCart,
    checkFitment: checkFitmentAgainstCar,
  };
}

