import { getApiUrl } from "@/lib/api";

export type SellerApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type SellerProductGrade = "GENUINE" | "OEM" | "AFTERMARKET_PREMIUM";
export type SellerOrderStatus =
  | "CHO_THANH_TOAN"
  | "DANG_XU_LY"
  | "DANG_GIAO"
  | "HOAN_THANH"
  | "DA_HUY";

export interface Seller {
  id: string;
  user_id?: string;
  code: string;
  shop_name: string;
  slug: string;
  phone: string;
  address: string;
  province: string;
  logo_url: string;
  description: string;
  bank_code: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  supports_cod: boolean;
  approval_status: SellerApprovalStatus;
  is_platform_owned: boolean;
  commission_rate: number;
  created_at: string;
  updated_at: string;
}

export interface PublicSeller {
  id: string;
  code: string;
  shop_name: string;
  slug: string;
  province: string;
  logo_url: string;
  description: string;
  supports_cod: boolean;
  is_platform_owned: boolean;
  created_at: string;
}

export interface ApplySellerPayload {
  shop_name: string;
  phone: string;
  address: string;
  province: string;
  logo_url?: string;
  description: string;
  bank_code: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  supports_cod: boolean;
}

export interface SellerProduct {
  id: string;
  seller_id: string;
  oem_number: string;
  sku: string;
  name: string;
  slug: string;
  brand_id: string;
  category_id: string;
  grade: SellerProductGrade;
  retail_price: number;
  stock_quantity: number;
  warranty_months: number;
  image_url: string;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UpsertSellerProductPayload {
  oem_number: string;
  sku: string;
  name: string;
  brand_id: string;
  category_id: string;
  grade: SellerProductGrade;
  retail_price: number;
  stock_quantity: number;
  warranty_months: number;
  image_url: string;
  description: string;
  is_active: boolean;
}

export interface SellerOrder {
  id: string;
  order_code: string;
  seller_id: string;
  customer_name: string;
  phone: string;
  address: string;
  total_amount: number;
  shipping_fee: number;
  commission_amount: number;
  payment_method: string;
  status: SellerOrderStatus | string;
  created_at: string;
  updated_at: string;
}

export interface PublicShopResponse {
  seller: PublicSeller;
  products: SellerProduct[];
}

export class SellerApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "SellerApiError";
    this.status = status;
    this.code = code;
  }
}

async function sellerRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiUrl()}${endpoint}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string>) || {}),
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const code = data?.error?.code || "UNKNOWN_ERROR";
    const message = data?.error?.message || response.statusText || "Request failed";
    throw new SellerApiError(response.status, code, message);
  }
  return data as T;
}

export function applySeller(payload: ApplySellerPayload): Promise<Seller> {
  return sellerRequest<Seller>("/sellers/apply", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getMySeller(): Promise<Seller> {
  return sellerRequest<Seller>("/sellers/me", { method: "GET", cache: "no-store" });
}

export function getPublicShop(slug: string): Promise<PublicShopResponse> {
  return sellerRequest<PublicShopResponse>(`/sellers/${encodeURIComponent(slug)}`, {
    method: "GET",
    cache: "no-store",
  });
}

export function listSellerProducts(): Promise<{ items: SellerProduct[] }> {
  return sellerRequest<{ items: SellerProduct[] }>("/seller/products", {
    method: "GET",
    cache: "no-store",
  });
}

export function createSellerProduct(payload: UpsertSellerProductPayload): Promise<SellerProduct> {
  return sellerRequest<SellerProduct>("/seller/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSellerProduct(
  id: string,
  payload: UpsertSellerProductPayload
): Promise<SellerProduct> {
  return sellerRequest<SellerProduct>(`/seller/products/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteSellerProduct(id: string): Promise<{ deleted: boolean }> {
  return sellerRequest<{ deleted: boolean }>(`/seller/products/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function listSellerOrders(status?: string): Promise<{ items: SellerOrder[] }> {
  const query = status && status !== "ALL" ? `?status=${encodeURIComponent(status)}` : "";
  return sellerRequest<{ items: SellerOrder[] }>(`/seller/orders${query}`, {
    method: "GET",
    cache: "no-store",
  });
}

export function updateSellerOrderStatus(code: string, status: string): Promise<SellerOrder> {
  return sellerRequest<SellerOrder>(`/seller/orders/${encodeURIComponent(code)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
