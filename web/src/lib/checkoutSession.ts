import type { CartItem } from "@/features/cart/useCart";

const BUY_NOW_KEY = "kv_buy_now_item";
const SELECTED_CART_IDS_KEY = "kv_selected_cart_ids";

// Store buy-now item separately so instant checkout never mutates the user's cart.
export function setBuyNowItem(item: CartItem): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(BUY_NOW_KEY, JSON.stringify(item));
  } catch {
    // Ignore storage quota errors
  }
}

export function getBuyNowItem(): CartItem | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(BUY_NOW_KEY);
    return raw ? (JSON.parse(raw) as CartItem) : null;
  } catch {
    return null;
  }
}

export function clearBuyNowItem(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(BUY_NOW_KEY);
}

export function setSelectedCartIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SELECTED_CART_IDS_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

export function getSelectedCartIds(): string[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SELECTED_CART_IDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSelectedCartIds(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(SELECTED_CART_IDS_KEY);
}
