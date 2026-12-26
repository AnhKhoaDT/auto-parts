import { authFetch, getApiUrl } from "@/lib/api";

export interface Review {
  id: string;
  rating: number;
  comment: string;
  author: string;
  created_at: string;
  reply?: string;
}

export interface PendingReview {
  order_code: string;
  product_id: string;
  product_name: string;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${getApiUrl()}${path}`, init);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

export const reviewApi = {
  list: (productId: string) => call<{ items: Review[] }>(`/products/${productId}/reviews`),
  pending: () => call<{ items: PendingReview[] | null }>("/reviews/pending"),
  create: (input: { order_code: string; product_id: string; rating: number; comment: string }) =>
    call("/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }),
};
