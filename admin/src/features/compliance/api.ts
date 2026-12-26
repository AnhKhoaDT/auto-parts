import { authFetch, getApiUrl } from "@/lib/api";

export interface Verification {
  legal_type: "INDIVIDUAL" | "HOUSEHOLD" | "COMPANY" | "";
  legal_name: string;
  id_number: string;
  tax_code: string;
  address: string;
  status: "UNSUBMITTED" | "PENDING" | "VERIFIED" | "REJECTED";
  reason: string;
  required: boolean;
}

export interface FeeState {
  seller_id: string;
  shop_name: string;
  current_rate: number;
  pending_rate?: number;
  effective_at?: string;
}

export interface ModerationItem {
  id: string;
  name: string;
  sku: string;
  shop_name: string;
  image_url: string;
  video_url: string;
  description: string;
  updated_at: string;
}

export async function complianceRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await authFetch(`${getApiUrl()}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

export const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));
