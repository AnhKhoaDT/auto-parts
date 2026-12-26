import { getApiUrl, authFetch } from "@/lib/api";

export interface AISearchProduct {
  id: string;
  name: string;
  slug: string;
  oem_number: string;
  grade: string;
  retail_price: number;
  available_stock: number;
  image_url: string;
  seller_id: string;
  seller_name: string;
  seller_slug: string;
  confidence: "verified" | "seller_declared" | "unknown";
}

export interface AISearchResponse {
  mode: "ai" | "fallback";
  summary: string;
  need_clarification?: string;
  caveat?: string;
  notice?: string;
  products: AISearchProduct[];
}

export async function searchPartsWithAI(
  query: string,
  vehicle?: string
): Promise<AISearchResponse> {
  const res = await authFetch(`${getApiUrl()}/search/ai`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      query,
      ...(vehicle ? { vehicle } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`AI search failed (${res.status})`);
  }
  return res.json() as Promise<AISearchResponse>;
}
