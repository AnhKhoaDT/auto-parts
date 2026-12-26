"use client";
import { useCallback, useEffect, useState } from "react";
import { catalogApi, Brand, Category, Product, Vehicle } from "@/lib/api";
import type { CatalogFilters } from "./catalogQuery";

const FETCH_LIMIT = 100;

type ProductParams = NonNullable<Parameters<typeof catalogApi.getProducts>[0]>;

// The API caps a page at 100 rows, so walk offsets until a short page arrives.
async function fetchAllProducts(params: ProductParams): Promise<Product[]> {
  const all: Product[] = [];
  for (let offset = 0; offset < 2000; offset += FETCH_LIMIT) {
    const res = await catalogApi.getProducts({ ...params, limit: FETCH_LIMIT, offset });
    const page = res.products || [];
    all.push(...page);
    if (page.length < FETCH_LIMIT) break;
  }
  return all;
}

interface CatalogRefs {
  categories: Category[];
  brands: Brand[];
  vehicles: Vehicle[];
}

export function useCatalogRefs(): CatalogRefs {
  const [refs, setRefs] = useState<CatalogRefs>({ categories: [], brands: [], vehicles: [] });
  useEffect(() => {
    Promise.allSettled([
      catalogApi.getCategories(),
      catalogApi.getBrands(),
      catalogApi.getVehicles(),
    ]).then(([c, b, v]) =>
      setRefs({
        categories: c.status === "fulfilled" ? c.value.categories || [] : [],
        brands: b.status === "fulfilled" ? b.value.brands || [] : [],
        vehicles: v.status === "fulfilled" ? v.value.vehicles || [] : [],
      })
    );
  }, []);
  return refs;
}

// Server-side filters: category, brand, vehicle and keyword. Grade, price and sort are client-side.
export function useCatalogProducts(f: CatalogFilters) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { category, brand, make, model, q } = f;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setFailed(false);
      fetchAllProducts({
          category: category !== "ALL" ? category : undefined,
          brand: brand !== "ALL" ? brand : undefined,
          make: make !== "ALL" ? make : undefined,
          model: make !== "ALL" && model !== "ALL" ? model : undefined,
          search: q.trim() || undefined,
        })
        .then((list) => {
          if (!cancelled) setProducts(list);
        })
        .catch(() => {
          if (!cancelled) {
            setProducts([]);
            setFailed(true);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [category, brand, make, model, q, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { products, loading, failed, retry };
}

// Ids of products that fit the saved garage car; null when no car is saved.
export function useFitmentIds(activeCar: string, vehicles: Vehicle[]): Set<string> | null {
  const [ids, setIds] = useState<Set<string> | null>(null);
  const lower = activeCar.toLowerCase();
  const match = lower
    ? vehicles.find((v) => lower.includes(v.make.toLowerCase()) && lower.includes(v.model.toLowerCase()))
    : undefined;
  const make = match?.make;
  const model = match?.model;
  const year = Number(lower.match(/\((\d{4})\)/)?.[1]) || undefined;
  useEffect(() => {
    if (!make || !model) return;
    let cancelled = false;
    fetchAllProducts({ make, model, year })
      .then((list) => {
        if (!cancelled) setIds(new Set(list.map((p) => p.id)));
      })
      .catch(() => {
        if (!cancelled) setIds(null);
      });
    return () => {
      cancelled = true;
    };
  }, [make, model, year]);
  return make && model ? ids : null;
}
