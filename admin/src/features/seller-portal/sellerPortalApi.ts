import { getApiUrl, authFetch } from "@/lib/api";

export interface SellerProfile {
  id: string;
  code: string;
  shop_name: string;
  slug: string;
  province: string;
  approval_status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  commission_rate: number;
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
  grade: "GENUINE" | "OEM" | "AFTERMARKET_PREMIUM";
  retail_price: number;
  stock_quantity: number;
  warranty_months: number;
  image_url: string;
  description: string;
  is_active: boolean;
}

export interface UpsertSellerProductPayload {
  oem_number: string;
  sku: string;
  name: string;
  brand_id: string;
  category_id: string;
  grade: string;
  retail_price: number;
  stock_quantity: number;
  warranty_months: number;
  image_url?: string;
  description?: string;
  is_active?: boolean;
}

export interface SellerOrder {
  id: string;
  order_code: string;
  customer_name: string;
  phone: string;
  address: string;
  vin_note: string;
  total_amount: number;
  shipping_fee: number;
  discount_amount: number;
  platform_subsidy: number;
  commission_amount: number;
  payment_method: string;
  status: string;
  transfer_reported_at?: string;
  items: { name: string; oem: string; quantity: number; price: number }[];
  created_at: string;
}

export interface SellerOrderQuery {
  status?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface SellerOrderSummary {
  total: number;
  pending: number;
  revenue: number;
  commission: number;
}

export interface SellerCoupon {
  id: string;
  code: string;
  description: string;
  discount_type: "PERCENT" | "FIXED";
  discount_value: number;
  max_discount: number;
  min_order_amount: number;
  usage_limit: number;
  used_count: number;
  expires_at?: string;
  is_active: boolean;
}

export interface UpsertSellerCouponPayload {
  code: string;
  description: string;
  discount_type: "PERCENT" | "FIXED";
  discount_value: number;
  max_discount: number;
  min_order_amount: number;
  usage_limit: number;
  expires_at?: string;
  is_active: boolean;
}

export interface SellerConversation {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  last_message_preview: string;
  last_message_at: string;
  unread_seller_count: number;
}

export interface SellerMessage {
  id: string;
  conversation_id: string;
  sender_role: string;
  message_type: string;
  content: string;
  image_urls?: string[];
  order_code?: string;
  order_snapshot?: {
    order_code: string;
    total_amount: number;
    status: string;
    payment_method: string;
  };
  created_at: string;
}

export interface RefOption {
  id: string;
  name: string;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${getApiUrl()}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw Object.assign(new Error(data?.error?.message || `HTTP ${res.status}`), { code: data?.error?.code });
  }
  return data as T;
}

export const formatVnd = (amount: number) =>
  `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))}đ`;

export const sellerPortalApi = {
  getMe: () => call<SellerProfile>("/seller/me"),
  listProducts: () => call<{ items: SellerProduct[] }>("/seller/products"),
  createProduct: (body: UpsertSellerProductPayload) =>
    call<SellerProduct>("/seller/products", { method: "POST", body: JSON.stringify(body) }),
  updateProduct: (id: string, body: UpsertSellerProductPayload) =>
    call<SellerProduct>(`/seller/products/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteProduct: (id: string) =>
    call<{ deleted: boolean }>(`/seller/products/${id}`, { method: "DELETE" }),
  listOrders: (query: SellerOrderQuery = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value && value !== "ALL") params.set(key, String(value));
    }
    return call<{ items: SellerOrder[]; total: number; page: number; limit: number }>(`/seller/orders?${params}`);
  },
  orderSummary: () => call<SellerOrderSummary>("/seller/orders/summary"),
  updateOrderStatus: (code: string, status: string, reason?: string) =>
    call<SellerOrder>(`/seller/orders/${encodeURIComponent(code)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason }),
    }),
  listCoupons: () => call<{ items: SellerCoupon[] }>("/seller/coupons"),
  createCoupon: (body: UpsertSellerCouponPayload) =>
    call<SellerCoupon>("/seller/coupons", { method: "POST", body: JSON.stringify(body) }),
  updateCoupon: (id: string, body: UpsertSellerCouponPayload) =>
    call<SellerCoupon>(`/seller/coupons/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteCoupon: (id: string) =>
    call<{ deleted: boolean }>(`/seller/coupons/${id}`, { method: "DELETE" }),
  listConversations: () => call<{ conversations: SellerConversation[] }>("/seller/chat/conversations"),
  getMessages: (convId: string) =>
    call<{ conversation: SellerConversation; messages: SellerMessage[] }>(
      `/seller/chat/conversations/${convId}/messages`
    ),
  sendMessage: (convId: string, content: string, imageUrls?: string[]) =>
    call<{ message: SellerMessage }>(`/seller/chat/conversations/${convId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content, image_urls: imageUrls }),
    }),
  listBrands: () => call<{ brands?: RefOption[]; items?: RefOption[] }>("/brands"),
  listCategories: () => call<{ categories?: RefOption[]; items?: RefOption[] }>("/categories"),
};
