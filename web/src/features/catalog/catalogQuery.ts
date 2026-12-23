import type { Product } from "@/lib/api";

export type SortKey = "NEWEST" | "PRICE_ASC" | "PRICE_DESC";
export const PAGE_SIZE = 12;

export interface CatalogFilters {
  category: string;
  brand: string;
  make: string;
  model: string;
  grade: string;
  price: string;
  sort: SortKey;
  q: string;
  page: number;
}

const SORT_KEYS: SortKey[] = ["NEWEST", "PRICE_ASC", "PRICE_DESC"];
const PRICE_BUCKETS: Record<string, [number, number]> = {
  UNDER_500K: [0, 500000],
  "500K_2M": [500000, 2000000],
  "2M_5M": [2000000, 5000000],
  OVER_5M: [5000000, Infinity],
};

// Defaults stay out of the URL so shared links remain short.
export function parseFilters(sp: URLSearchParams): CatalogFilters {
  const sort = sp.get("sort") as SortKey;
  const page = parseInt(sp.get("page") || "1", 10);
  return {
    category: sp.get("category") || "ALL",
    brand: sp.get("brand") || "ALL",
    make: sp.get("make") || "ALL",
    model: sp.get("model") || "ALL",
    grade: sp.get("grade") || "ALL",
    price: sp.get("price") || "ALL",
    sort: SORT_KEYS.includes(sort) ? sort : "NEWEST",
    q: sp.get("q") || "",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function buildQuery(f: CatalogFilters): string {
  const sp = new URLSearchParams();
  (["category", "brand", "make", "model", "grade", "price"] as const).forEach((k) => {
    if (f[k] !== "ALL") sp.set(k, f[k]);
  });
  if (f.sort !== "NEWEST") sp.set("sort", f.sort);
  if (f.q.trim()) sp.set("q", f.q.trim());
  if (f.page > 1) sp.set("page", String(f.page));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function normalizeGrade(grade: string): "OEM" | "GENUINE" | "AFTERMARKET" {
  if (grade === "OEM" || grade === "OEM_GENUINE") return "OEM";
  if (grade === "GENUINE") return "GENUINE";
  return "AFTERMARKET";
}

export function unitPrice(p: Product, isGarage: boolean): number {
  return isGarage ? p.wholesale_price : p.retail_price;
}

export function applyClientFilters(
  products: Product[],
  f: CatalogFilters,
  isGarage: boolean,
  fitIds: Set<string> | null
): Product[] {
  const bucket = PRICE_BUCKETS[f.price];
  return products
    .filter((p) => {
      if (f.grade !== "ALL" && normalizeGrade(p.grade) !== f.grade) return false;
      const price = unitPrice(p, isGarage);
      if (bucket && (price < bucket[0] || price >= bucket[1])) return false;
      if (fitIds && !fitIds.has(p.id)) return false;
      return true;
    })
    .sort((a, b) => {
      if (f.sort === "PRICE_ASC") return unitPrice(a, isGarage) - unitPrice(b, isGarage);
      if (f.sort === "PRICE_DESC") return unitPrice(b, isGarage) - unitPrice(a, isGarage);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
}
