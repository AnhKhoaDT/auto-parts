// getApiUrl resolves the backend base URL for SSR, localhost, or LAN IP access.
export function getApiUrl(): string {
  // Server rendering cannot fetch a relative URL, so it calls the proxied host directly.
  if (typeof window === "undefined" && process.env.API_PROXY_TARGET) {
    return `${process.env.API_PROXY_TARGET}/api/v1`;
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== "undefined") {
    return `http://${window.location.hostname}:8080/api/v1`;
  }
  return "http://localhost:8080/api/v1";
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  role: "CUSTOMER" | "SELLER" | "GARAGE" | "ADMIN";
  is_active: boolean;
  created_at: string;
  updated_at: string;
  activated?: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  code: string;
  description?: string;
  icon_name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  country?: string;
  logo_url?: string;
  is_oem: boolean;
  created_at: string;
}

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  year_from: number;
  year_to: number;
  engine: string;
  fuel_type: string;
  created_at: string;
}

export interface Product {
  sold_count?: number;
  rating_count?: number;
  rating_avg?: number;
  id: string;
  oem_number: string;
  sku: string;
  name: string;
  slug: string;
  brand_id: string;
  brand_name?: string;
  category_id: string;
  category_name?: string;
  seller_id?: string;
  seller_name?: string;
  seller_slug?: string;
  grade: string;
  retail_price: number;
  wholesale_price: number;
  original_price?: number;
  stock_quantity: number;
  reserved_quantity?: number;
  warranty_months: number;
  image_url?: string;
  video_url?: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserVehicle {
  id: string;
  user_id: string;
  vehicle_id?: string;
  make: string;
  model: string;
  year: number;
  engine: string;
  license_plate?: string;
  vin?: string;
  nickname?: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleCompatibility {
  vehicle_id: string;
  make: string;
  model: string;
  year_from: number;
  year_to: number;
  engine: string;
  fuel_type: string;
  position?: string;
  notes?: string;
}

export interface ProductTier {
  id: string;
  product_id: string;
  tier_key: string;
  name: string;
  badge: string;
  brand_name: string;
  country: string;
  retail_price: number;
  wholesale_price: number;
  original_price: number;
  stock_quantity: number;
  reserved_quantity?: number;
  warranty_months: number;
  durability: string;
  description: string;
  is_recommended: boolean;
  sort_order: number;
}

export interface ProductDetail extends Product {
  brand_country?: string;
  compatibilities: VehicleCompatibility[];
  tiers?: ProductTier[];
}

export interface MaintenanceMilestone {
  id: string;
  make: string;
  model: string;
  interval_km: number;
  title: string;
  description: string;
  items: string[];
  recommended_parts: string[];
  is_major: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleServiceLog {
  id: string;
  user_id: string;
  user_vehicle_id: string;
  service_date: string;
  mileage: number;
  title: string;
  service_items: string[];
  garage_name: string;
  cost: number;
  notes: string;
  created_at: string;
}

export interface CreateServiceLogInput {
  user_vehicle_id: string;
  service_date?: string;
  mileage: number;
  title: string;
  service_items: string[];
  garage_name?: string;
  cost?: number;
  notes?: string;
}

export interface ApiError {
  code: string;
  message: string;
}

interface ETagCacheEntry {
  etag: string;
  data: unknown;
  cachedAt: number;
}

const memoryEtagCache = new Map<string, ETagCacheEntry>();
const inflightGetRequests = new Map<string, Promise<unknown>>();
const STATIC_CACHE_TTL_MS = 30_000;

function isStaticCatalogEndpoint(endpoint: string): boolean {
  return (
    endpoint === "/settings" ||
    endpoint === "/categories" ||
    endpoint === "/brands" ||
    endpoint === "/home/overview" ||
    endpoint.startsWith("/vehicles")
  );
}

const SESSION_FLAG_KEY = "kv_has_session";
// The flag lets guests skip /auth/me and /auth/refresh calls that would only return 401.
export const sessionFlag = {
  get: (): boolean => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(SESSION_FLAG_KEY) === "1";
    } catch {
      return false;
    }
  },
  set: (on: boolean) => {
    try {
      if (on) localStorage.setItem(SESSION_FLAG_KEY, "1");
      else localStorage.removeItem(SESSION_FLAG_KEY);
    } catch {
      // Storage unavailable
    }
  },
};
export const SESSION_EXPIRED_EVENT = "kv:session-expired";

type RefreshResult = "ok" | "expired" | "unreachable";

let refreshPromise: Promise<RefreshResult> | null = null;

// performSilentRefresh invokes /auth/refresh ensuring single concurrent refresh attempt.
function performSilentRefresh(): Promise<RefreshResult> {
  const run = async (): Promise<RefreshResult> => {
    try {
      const res = await fetch(`${getApiUrl()}/auth/refresh`, { method: "POST", credentials: "include" });
      if (res.ok) return "ok";
      // Only an auth answer ends the session; a server error keeps it.
      if (res.status !== 401 && res.status !== 403) return "unreachable";
      sessionFlag.set(false);
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      return "expired";
    } catch {
      return "unreachable";
    }
  };
  // The lock stops two tabs spending the same single-use refresh token.
  const locked = async () => (navigator.locks ? await navigator.locks.request("kv-refresh", run) : run());
  return (refreshPromise ??= locked().finally(() => {
    refreshPromise = null;
  }));
}

// authFetch sends the session cookies and retries once after rotating an expired session.
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const send = () => fetch(url, { ...init, credentials: "include" });
  const res = await send();
  if (res.status !== 401 || /\/auth\/(login|register|refresh|logout|verify-email|resend-verification)/.test(url)) return res;
  const body = await res.clone().json().catch(() => null);
  // INVALID_TOKEN means a cookie was sent; guests get UNAUTHORIZED and have nothing to rotate.
  if (body?.error?.code !== "INVALID_TOKEN" && !sessionFlag.get()) return res;
  const refreshed = await performSilentRefresh();
  // An unreachable refresh is a network failure, not proof that the session ended.
  if (refreshed === "unreachable") throw new TypeError("network unreachable");
  return refreshed === "ok" ? send() : res;
}

// openStream keeps a live feed: a 401 closes EventSource for good, so rotate the session and reconnect.
export function openStream(url: string, onMessage: (event: MessageEvent) => void): () => void {
  let source: EventSource;
  let timer: ReturnType<typeof setTimeout>;
  let failures = 0;
  let closed = false;
  const connect = () => {
    source = new EventSource(url, { withCredentials: true });
    source.onmessage = onMessage;
    source.onopen = () => (failures = 0);
    source.onerror = () => {
      // While CONNECTING the browser retries by itself.
      if (source.readyState !== EventSource.CLOSED || ++failures > 3) return;
      timer = setTimeout(async () => {
        if ((await performSilentRefresh()) === "ok" && !closed) connect();
      }, 3000);
    };
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    source.close();
  };
}

// request wraps fetch with GET deduplication, short static TTL cache, ETag validation, and auto-refresh on 401.
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${getApiUrl()}${endpoint}`;
  const method = (options.method || "GET").toUpperCase();
  const isGet = method === "GET";

  const cached = isGet ? memoryEtagCache.get(url) : null;
  if (
    isGet &&
    cached &&
    isStaticCatalogEndpoint(endpoint) &&
    Date.now() - cached.cachedAt < STATIC_CACHE_TTL_MS
  ) {
    return cached.data as T;
  }

  if (isGet) {
    const inflight = inflightGetRequests.get(url);
    if (inflight) {
      return inflight as Promise<T>;
    }
  }

  const exec = (async (): Promise<T> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...((options.headers as Record<string, string>) || {}),
    };

    if (cached?.etag) {
      headers["If-None-Match"] = cached.etag;
    }

    const response = await authFetch(url, { ...options, headers });

    // Re-use cached memory payload when server validates 304 Not Modified
    if (response.status === 304 && cached) {
      cached.cachedAt = Date.now();
      return cached.data as T;
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const error: ApiError = data?.error || {
        code: "UNKNOWN_ERROR",
        message: response.statusText,
      };
      throw error;
    }

    if (isGet && data) {
      const etag = response.headers.get("etag") || cached?.etag || "";
      memoryEtagCache.set(url, {
        etag,
        data,
        cachedAt: Date.now(),
      });
    } else if (!isGet) {
      memoryEtagCache.clear();
    }

    return data as T;
  })();

  if (isGet) {
    inflightGetRequests.set(url, exec);
    try {
      return await exec;
    } finally {
      inflightGetRequests.delete(url);
    }
  }

  return exec;
}

// authApi provides functions to authenticate against the Golang identity service.
export const authApi = {
  // register sends registration payload and sets session cookies upon success.
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
    role?: string;
    accept_terms: boolean;
  }) =>
    request<{ user: User; verification_required?: boolean }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  verifyEmail: (token: string) =>
    request<{ verified: boolean }>("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) }),

  resendVerification: (email: string) =>
    request<{ sent: boolean }>("/auth/resend-verification", { method: "POST", body: JSON.stringify({ email }) }),

  // login submits credentials and receives HttpOnly session cookies.
  login: (payload: { email: string; password: string }) =>
    request<{ user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // getMe queries current authenticated user using active session cookie.
  getMe: () => request<{ user: User }>("/auth/me", { method: "GET" }),

  // refreshToken triggers explicit token rotation.
  refreshToken: () => request<{ status: string }>("/auth/refresh", { method: "POST" }),

  // logout terminates the current session and clears cookies.
  logout: () => request<{ status: string }>("/auth/logout", { method: "POST" }),

  // forgotPassword triggers OTP generation for account recovery.
  forgotPassword: (email: string) =>
    request<{ sent: boolean; dev_otp?: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  // resetPassword verifies OTP and sets a new password.
  resetPassword: (payload: { email: string; otp: string; new_password: string }) =>
    request<{ reset: boolean }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

// catalogApi fetches parts, vehicle compatibility, and customer garage records.
export const catalogApi = {
  getCategories: () => request<{ categories: Category[] }>("/categories", { method: "GET" }),

  getBrands: () => request<{ brands: Brand[] }>("/brands", { method: "GET" }),

  getVehicles: (make?: string) => {
    const query = make ? `?make=${encodeURIComponent(make)}` : "";
    return request<{ vehicles: Vehicle[] }>(`/vehicles${query}`, { method: "GET" });
  },

  getProducts: (params?: {
    vehicle_id?: string;
    make?: string;
    model?: string;
    year?: number;
    category?: string;
    brand?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.vehicle_id) sp.set("vehicle_id", params.vehicle_id);
    if (params?.make) sp.set("make", params.make);
    if (params?.model) sp.set("model", params.model);
    if (params?.year) sp.set("year", String(params.year));
    if (params?.category) sp.set("category", params.category);
    if (params?.brand) sp.set("brand", params.brand);
    if (params?.search) sp.set("search", params.search);
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.offset) sp.set("offset", params.offset.toString());
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ products: Product[]; count: number }>(`/products${query}`, { method: "GET" });
  },

  getProduct: (id: string) => request<{ product: Product }>(`/products/${id}`, { method: "GET" }),

  getProductBySlug: (slug: string) =>
    request<{ product: ProductDetail }>(`/products/slug/${encodeURIComponent(slug)}`, { method: "GET" }),

  getRelatedProducts: (id: string) =>
    request<{ products: Product[]; count: number }>(`/products/${id}/related`, { method: "GET" }),

  getUserVehicles: () => request<{ vehicles: UserVehicle[] }>("/garage/vehicles", { method: "GET" }),

  addUserVehicle: (payload: {
    vehicle_id?: string;
    make: string;
    model: string;
    year: number;
    engine: string;
    license_plate?: string;
    vin?: string;
    nickname?: string;
    is_default?: boolean;
  }) =>
    request<{ vehicle: UserVehicle }>("/garage/vehicles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteUserVehicle: (id: string) =>
    request<{ status: string }>(`/garage/vehicles/${id}`, { method: "DELETE" }),

  setDefaultUserVehicle: (id: string) =>
    request<{ status: string }>(`/garage/vehicles/${id}/default`, { method: "PATCH" }),

  getMaintenanceMilestones: (make?: string, model?: string) => {
    const sp = new URLSearchParams();
    if (make) sp.set("make", make);
    if (model) sp.set("model", model);
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ milestones: MaintenanceMilestone[] }>(`/maintenance/milestones${query}`, { method: "GET" });
  },

  createMaintenanceMilestone: (payload: Partial<MaintenanceMilestone>) =>
    request<{ milestone: MaintenanceMilestone }>("/admin/maintenance/milestones", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getServiceLogs: (vehicleId?: string) => {
    const query = vehicleId ? `?vehicle_id=${encodeURIComponent(vehicleId)}` : "";
    return request<{ logs: VehicleServiceLog[] }>(`/maintenance/logs${query}`, { method: "GET" });
  },

  addServiceLog: (payload: CreateServiceLogInput) =>
    request<{ log: VehicleServiceLog }>("/maintenance/logs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteServiceLog: (id: string) =>
    request<{ status: string }>(`/maintenance/logs/${id}`, { method: "DELETE" }),

  getBanners: () => request<{ banners: MarketingBanner[] }>("/banners", { method: "GET" }),

  getSettings: () => request<{ settings: SiteSettings }>("/settings", { method: "GET" }),

  getHomeOverview: () => request<HomeOverview>("/home/overview", { method: "GET" }),
};

export interface HomeOverview {
  banners: MarketingBanner[];
  settings: SiteSettings;
  categories: Category[];
  featuredProducts: Product[];
  brands: Brand[];
  vehicles: Vehicle[];
}

export const ordersApi = {
  createOrder: (payload: CreateOrderPayload) =>
    request<{ order: WebOrder }>("/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  reportTransfer: (code: string) =>
    request<{ status: string }>(`/orders/${encodeURIComponent(code)}/transferred`, { method: "POST" }),

  cancelMyOrder: (code: string) =>
    request<{ status: string }>(`/orders/${encodeURIComponent(code)}/cancel`, { method: "POST" }),

  getMyOrders: () => request<{ orders: WebOrder[] }>("/orders/my", { method: "GET" }),

  getOrderByCode: (code: string) =>
    request<{ order: WebOrder }>(`/orders/${encodeURIComponent(code)}`, { method: "GET" }),

  getCoupons: () => request<{ coupons: Coupon[] }>("/coupons", { method: "GET" }),

  validateCoupon: (payload: {
    code: string;
    subtotal: number;
    items: { product_id?: string; tier_id?: string; quantity: number }[];
  }) =>
    request<ValidateCouponResult>("/orders/validate-coupon", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMyGarage: () => request<{ garage: B2BGarage | null }>("/b2b/my-garage", { method: "GET" }),
};

export interface B2BGarage {
  id: string;
  code: string;
  name: string;
  tier: string;
  discount_percent: number;
  credit_limit: number;
  current_debt: number;
  status: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: "PERCENT" | "FIXED";
  discount_value: number;
  max_discount: number;
  min_order_amount: number;
  usage_limit: number;
  used_count: number;
  expires_at?: string | null;
  is_active: boolean;
}

export interface ValidateCouponResult {
  valid: boolean;
  discount_amount: number;
  coupon?: Coupon;
  message?: string;
}

export const api = {
  ...catalogApi,
  ...ordersApi,
};

export interface WebOrderItem {
  id?: string;
  name: string;
  oem: string;
  quantity: number;
  price: number;
}

export interface WebOrder {
  id: string;
  orderCode: string;
  customerName: string;
  phone: string;
  address: string;
  vinNote: string;
  totalAmount: number;
  shippingMethod?: string;
  shippingFee?: number;
  discountAmount?: number;
  couponCode?: string | null;
  paymentMethod: string;
  status: string;
  paymentExpiresAt?: string;
  transferReportedAt?: string;
  shopName?: string;
  bankCode?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  groupCode?: string;
  groupTotalAmount?: number;
  subOrders?: WebOrder[];
  items: WebOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderPayload {
  customerName: string;
  phone: string;
  address: string;
  vinNote: string;
  paymentMethod: string;
  shippingMethod?: string;
  couponCode?: string;
  totalAmount: number;
  items: {
    product_id?: string;
    tier_id?: string;
    name: string;
    oem: string;
    quantity: number;
    price: number;
  }[];
  vatInfo?: Record<string, unknown> | null;
  idempotencyKey?: string;
}

export interface ValuePropItem {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface FooterLinkItem {
  title: string;
  url: string;
}

export interface SiteSettings {
  id: string;
  hotline: string;
  zalo: string;
  working_hours: string;
  announcement: string;
  company_name: string;
  support_email: string;
  headquarters_address: string;
  warehouse_address: string;
  copyright_text: string;
  payment_desc: string;
  payment_methods: string[];
  customer_support_links: FooterLinkItem[];
  about_links: FooterLinkItem[];
  value_props: ValuePropItem[];
  express_shipping_fee?: number;
  standard_shipping_fee?: number;
  free_ship_threshold?: number;
  bank_code?: string;
  bank_name?: string;
  bank_account_number?: string;
  bank_account_name?: string;
  warranty_policies?: string[];
  feature_flags?: Record<string, boolean>;
  sms_available?: boolean;
  legal_links?: FooterLinkItem[];
  legal_info?: Record<string, string>;
  updated_at: string;
}

export interface MarketingBanner {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  link_url: string;
  image_url: string;
  gradient_style: string;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface CommunityPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  coverImageUrl?: string;
  videoUrl?: string;
  recommendedProductIds: string[];
  authorName: string;
  viewsCount: number;
  likesCount: number;
  likedByMe?: boolean;
  commentCount: number;
  imageUrls?: string[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecommendedProduct {
  id: string;
  name: string;
  slug: string;
  oem_number: string;
  retail_price: number;
  image_url?: string;
}

export interface PostComment {
  id: string;
  postId: string;
  parentId?: string;
  userId?: string;
  authorName: string;
  authorRole: string;
  content: string;
  imageUrls?: string[];
  likesCount: number;
  likedByMe?: boolean;
  isHidden: boolean;
  createdAt: string;
}

export interface PostDetail {
  post: CommunityPost;
  recommendedProducts: RecommendedProduct[];
  comments: PostComment[];
}

function getCommunityVisitorId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("kv_visitor_id");
  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem("kv_visitor_id", id);
  }
  return id;
}

export const postsApi = {
  list: async (params?: { category?: string; search?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.category && params.category !== "ALL") sp.set("category", params.category);
    if (params?.search) sp.set("search", params.search);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : "";
    const vid = getCommunityVisitorId();
    const res = await authFetch(`${getApiUrl()}/posts${q}`, {
      cache: "no-store",
      credentials: "include",
      headers: vid ? { "X-Visitor-Id": vid } : undefined,
    });
    if (!res.ok) throw new Error("Failed to fetch posts");
    return res.json() as Promise<{ items: CommunityPost[]; total: number; page: number; limit: number; totalPages: number }>;
  },
  getBySlug: async (slug: string) => {
    const vid = getCommunityVisitorId();
    const res = await authFetch(`${getApiUrl()}/posts/${encodeURIComponent(slug)}`, {
      cache: "no-store",
      credentials: "include",
      headers: vid ? { "X-Visitor-Id": vid } : undefined,
    });
    if (!res.ok) throw new Error("Post not found");
    return res.json() as Promise<PostDetail>;
  },
  like: async (slug: string) => {
    const vid = getCommunityVisitorId();
    const res = await authFetch(`${getApiUrl()}/posts/${encodeURIComponent(slug)}/like`, {
      method: "POST",
      credentials: "include",
      headers: vid ? { "X-Visitor-Id": vid } : undefined,
    });
    if (!res.ok) throw new Error("Failed to like post");
    return res.json() as Promise<{ likesCount: number; liked: boolean }>;
  },
  upload: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await authFetch(`${getApiUrl()}/posts/upload`, { method: "POST", credentials: "include", body: form });
    if (!res.ok) throw new Error("Failed to upload image");
    return ((await res.json()) as { url: string }).url;
  },
  create: async (input: { title: string; content: string; category: string; imageUrls: string[] }) => {
    const res = await authFetch(`${getApiUrl()}/posts`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(input) });
    if (!res.ok) throw new Error("Failed to publish post");
    return res.json() as Promise<{ slug: string }>;
  },
  mine: async () => {
    const res = await authFetch(`${getApiUrl()}/posts/mine`, { cache: "no-store", credentials: "include" });
    if (!res.ok) throw new Error("Failed to fetch your posts");
    return res.json() as Promise<{ items: CommunityPost[] }>;
  },
  remove: async (id: string) => {
    const res = await authFetch(`${getApiUrl()}/posts/mine/${id}`, { method: "DELETE", credentials: "include" });
    if (!res.ok) throw new Error("Failed to delete post");
  },
  addComment: async (slug: string, content: string, parentId?: string, imageUrls: string[] = []) => {
    const res = await authFetch(`${getApiUrl()}/posts/${encodeURIComponent(slug)}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ content, parentId, imageUrls }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || "Failed to post comment");
    return data as { comment: PostComment };
  },
  likeComment: async (commentId: string) => {
    const vid = getCommunityVisitorId();
    const res = await authFetch(`${getApiUrl()}/comments/${encodeURIComponent(commentId)}/like`, {
      method: "POST",
      credentials: "include",
      headers: vid ? { "X-Visitor-Id": vid } : undefined,
    });
    if (!res.ok) throw new Error("Failed to like comment");
    return res.json() as Promise<{ likesCount: number; liked: boolean }>;
  },
};

export interface SupportOrderSnapshot {
  order_code: string;
  total_amount: number;
  status: string;
  payment_method: string;
  items_count: number;
  created_at: string;
}

export interface SupportConversation {
  id: string;
  user_id: string;
  last_message_preview: string;
  last_message_at: string;
  unread_user_count: number;
}

export interface SupportMessage {
  id: string;
  conversation_id: string;
  sender_id?: string;
  sender_role: "USER" | "SELLER" | "ADMIN" | "SYSTEM";
  image_urls?: string[];
  message_type: "TEXT" | "ORDER_CARD";
  content: string;
  order_code?: string;
  order_snapshot?: SupportOrderSnapshot;
  reply_to_id?: string;
  reply_preview?: string;
  created_at: string;
}

export interface WarrantyRecord {
  id: string;
  warranty_code: string;
  order_id: string;
  order_code: string;
  part_name: string;
  oem_number: string;
  brand_name: string;
  quantity: number;
  warranty_months: number;
  status: "PENDING" | "ACTIVE" | "EXPIRED" | "VOIDED";
  vehicle_model: string;
  license_plate: string;
  vin: string;
  odometer_km: string;
  installed_garage: string;
  activated_at?: string;
  expires_at?: string;
  created_at: string;
}

export interface WarrantyClaim {
  id: string;
  rma_code: string;
  warranty_id: string;
  warranty_code: string;
  status:
    | "PENDING_APPROVAL"
    | "APPROVED_WAIT_SHIP"
    | "IN_TRANSIT_TO_HUB"
    | "RECEIVED_INSPECTING"
    | "QUOTE_PENDING"
    | "REPAIRING"
    | "REPLACING"
    | "SHIPPING_BACK"
    | "COMPLETED"
    | "REJECTED"
    | "CANCELLED";
  claim_quantity: number;
  defect_group: string;
  description: string;
  media_urls: string[];
  return_method: "SELF_SHIP" | "STORE_DROP_OFF" | "PICKUP_REQUEST";
  inbound_tracking_code: string;
  outbound_tracking_code: string;
  quote_amount: number;
  quote_note: string;
  resolution_type: string;
  replacement_serial: string;
  reject_reason: string;
  admin_note: string;
  part_name?: string;
  oem_number?: string;
  order_code?: string;
  vehicle_model?: string;
  license_plate?: string;
  vin?: string;
  odometer_km?: string;
  installed_garage?: string;
  created_at: string;
  updated_at: string;
}

export const warrantyApi = {
  lookup: (code: string) =>
    request<{ warranties: WarrantyRecord[] }>(
      `/warranties/lookup?code=${encodeURIComponent(code)}`,
      { method: "GET" }
    ),
  getMy: () =>
    request<{ warranties: WarrantyRecord[] }>("/warranties/my", { method: "GET" }),
  activate: (
    code: string,
    payload: {
      vehicle_model?: string;
      license_plate: string;
      vin?: string;
      odometer_km?: string;
      installed_garage?: string;
    }
  ) =>
    request<{ warranty: WarrantyRecord }>(
      `/warranties/${encodeURIComponent(code)}/activate`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  uploadProof: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await authFetch(`${getApiUrl()}/warranties/upload`, {
      method: "POST",
      credentials: "include",
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || "Upload failed");
    }
    return res.json() as Promise<{ url: string; mediaType: string }>;
  },
  createClaim: (
    code: string,
    payload: {
      claim_quantity: number;
      defect_group: string;
      description: string;
      media_urls: string[];
      return_method: string;
      vehicle_model?: string;
      license_plate: string;
      vin?: string;
      odometer_km?: string;
      installed_garage?: string;
    }
  ) =>
    request<{ claim: WarrantyClaim }>(`/warranties/${encodeURIComponent(code)}/claims`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMyClaims: () =>
    request<{ claims: WarrantyClaim[] }>("/warranties/claims/my", { method: "GET" }),
  submitInboundTracking: (rmaCode: string, trackingCode: string) =>
    request<{ claim: WarrantyClaim }>(
      `/warranties/claims/${encodeURIComponent(rmaCode)}/inbound-tracking`,
      {
        method: "POST",
        body: JSON.stringify({ tracking_code: trackingCode }),
      }
    ),
  submitQuoteDecision: (rmaCode: string, accept: boolean) =>
    request<{ claim: WarrantyClaim }>(
      `/warranties/claims/${encodeURIComponent(rmaCode)}/quote-decision`,
      {
        method: "POST",
        body: JSON.stringify({ accept }),
      }
    ),
  resubmitClaim: (
    rmaCode: string,
    payload: {
      defect_group: string;
      description: string;
      media_urls: string[];
      return_method: string;
      vehicle_model: string;
      license_plate: string;
      vin: string;
      odometer_km: string;
      installed_garage: string;
    }
  ) =>
    request<{ claim: WarrantyClaim }>(
      `/warranties/claims/${encodeURIComponent(rmaCode)}/resubmit`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  getClaimHistory: (rmaCode: string) =>
    request<{ history: ClaimHistory[] }>(
      `/warranties/claims/${encodeURIComponent(rmaCode)}/history`,
      { method: "GET" }
    ),
};

export interface ClaimHistory {
  id: string;
  claim_id: string;
  status: string;
  note: string;
  actor: "USER" | "ADMIN" | "SYSTEM";
  created_at: string;
}

export interface QuoteRequest {
  id: string;
  code: string;
  garageName: string;
  phone: string;
  vehicleInfo: string;
  partList: string;
  isUrgent: boolean;
  imageUrls: string[];
  status: "PENDING" | "REPLIED" | "CLOSED";
  adminReply: string | null;
  repliedAt: string | null;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  status: string;
  createdAt: string;
  byAdmin?: boolean;
}

export interface ActivityPage {
  items: ActivityEntry[];
  total: number;
  page: number;
  totalPages: number;
}

export const activityApi = {
  getMine: (params: { page: number; action: string; from: string; to: string }) => {
    const sp = new URLSearchParams({ page: String(params.page), action: params.action, from: params.from, to: params.to });
    return request<ActivityPage>(`/auth/activity?${sp.toString()}`, { method: "GET" });
  },
};

export const accountApi = {
  requestPhoneCode: (phone: string) =>
    request<{ sent: boolean; dev_otp?: string }>("/auth/phone/request-code", { method: "POST", body: JSON.stringify({ phone }) }),
  verifyPhone: (phone: string, code: string) =>
    request<{ status: string }>("/auth/phone/verify", { method: "POST", body: JSON.stringify({ phone, code }) }),
  updateProfile: (payload: { full_name: string; phone: string }) =>
    request<{ user: User }>("/auth/me", { method: "PATCH", body: JSON.stringify(payload) }),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    request<{ status: string }>("/auth/change-password", { method: "POST", body: JSON.stringify(payload) }),
  deleteAccount: (password: string) =>
    request<{ status: string }>("/auth/me", { method: "DELETE", body: JSON.stringify({ password }) }),
};

export const quoteApi = {
  // Uses raw fetch so browser can set multipart boundary automatically
  create: async (formData: FormData): Promise<{ quote: QuoteRequest }> => {
    const res = await authFetch(`${getApiUrl()}/quotes`, { method: "POST", body: formData });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { error?: { message?: string } }).error?.message ?? "Quote submission failed");
    }
    return res.json() as Promise<{ quote: QuoteRequest }>;
  },
  getMyQuotes: (): Promise<{ quotes: QuoteRequest[] }> =>
    request<{ quotes: QuoteRequest[] }>("/quotes/my", { method: "GET" }),
};
