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

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: "ADMIN" | "SELLER" | "GARAGE" | "CUSTOMER";
  is_active: boolean;
  created_at: string;
  activated?: boolean;
}

export interface ApiError {
  code: string;
  message: string;
}

export type Portal = "admin" | "seller";

// The Seller Center reuses admin screens; their calls go to the shop-scoped copy of the same routes.
let managePortal: Portal = "admin";
export const setManagePortal = (portal: Portal) => {
  managePortal = portal;
};
export const managingAsSeller = () => managePortal === "seller";
export const managePath = (path: string) =>
  managingAsSeller() ? path.replace(/^\/admin\/(products|tiers|fitment|categories|brands|vehicles|upload|warranties|reviews)/, "/seller/manage/$1") : path;

type RefreshResult = "ok" | "expired" | "unreachable";

const refreshPromises: Partial<Record<Portal, Promise<RefreshResult>>> = {};

const portalOfUrl = (url: string): Portal => (url.includes("/api/v1/seller/") ? "seller" : "admin");

// cachedPortal tells which portal the signed-in user of this browser belongs to.
function cachedPortal(): Portal | null {
  const cached = localStorage.getItem("kv_admin_user");
  if (!cached) return null;
  return cached.includes('"role":"SELLER"') ? "seller" : "admin";
}

// signInPath must be read before the session check, which clears the cached user.
export const signInPath = (portal = cachedPortal()) => (portal === "seller" ? "/seller/dang-nhap" : "/dang-nhap");

// expireSession forgets the cached user and returns to the sign-in page of that portal.
function expireSession(portal: Portal) {
  if (cachedPortal() !== portal) return;
  localStorage.removeItem("kv_admin_user");
  if (!window.location.pathname.endsWith("/dang-nhap")) window.location.replace(signInPath(portal));
}

// performSilentRefresh rotates one portal's session; the lock stops two tabs spending the same token.
function performSilentRefresh(portal: Portal): Promise<RefreshResult> {
  const run = async (): Promise<RefreshResult> => {
    try {
      const res = await fetch(`${getApiUrl()}/${portal}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return "ok";
      // Only an auth answer ends the session; a server error keeps it.
      if (res.status !== 401 && res.status !== 403) return "unreachable";
      expireSession(portal);
      return "expired";
    } catch {
      return "unreachable";
    }
  };
  const locked = async () => (navigator.locks ? await navigator.locks.request(`kv-refresh-${portal}`, run) : run());
  return (refreshPromises[portal] ??= locked().finally(() => delete refreshPromises[portal]));
}

// authFetch sends the session cookies and retries once after rotating an expired session.
export async function authFetch(url: string, init: RequestInit = {}, timeoutMs?: number): Promise<Response> {
  const send = () =>
    fetch(url, {
      ...init,
      credentials: "include",
      signal: init.signal ?? (timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined),
    });
  const res = await send();
  if (res.status !== 401 || /\/auth\/(login|refresh|logout)/.test(url)) return res;
  return (await performSilentRefresh(portalOfUrl(url))) === "ok" ? send() : res;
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
        if ((await performSilentRefresh(portalOfUrl(url))) === "ok" && !closed) connect();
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

interface ETagCacheEntry {
  etag: string;
  data: any;
  cachedAt: number;
}

const memoryEtagCache = new Map<string, ETagCacheEntry>();

// request wraps fetch with ETag conditional validation, credentials, and auto-refresh on 401.
async function request<T>(rawEndpoint: string, options: RequestInit = {}): Promise<T> {
  const endpoint = managePath(rawEndpoint);
  const url = `${getApiUrl()}${endpoint}`;
  const method = (options.method || "GET").toUpperCase();
  const isGet = method === "GET";

  const cached = isGet ? memoryEtagCache.get(url) : null;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  if (cached?.etag) {
    headers["If-None-Match"] = cached.etag;
  }

  // Use shorter 2.5s timeout on the /me probe so unauthenticated reload redirects fast.
  const timeoutMs = endpoint.endsWith("/auth/me") ? 2500 : 6000;
  const response = await authFetch(url, { ...options, headers }, timeoutMs);

  // Re-use cached memory payload when server returns 304 Not Modified
  if (response.status === 304 && cached) {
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
    const etag = response.headers.get("etag");
    if (etag) {
      memoryEtagCache.set(url, {
        etag,
        data,
        cachedAt: Date.now(),
      });
    }
  } else if (!isGet) {
    memoryEtagCache.clear();
  }

  return data as T;
}

// adminAuthApi handles authentication against the administrative identity endpoints with /admin prefix.
export const adminAuthApi = {
  // login authenticates admin or staff credentials with elevated privileges check.
  login: (payload: { email: string; password: string }) =>
    request<{ user: AdminUser }>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // getMe verifies the session cookie of the given portal.
  getMe: (portal: Portal = "admin") => request<{ user: AdminUser }>(`/${portal}/auth/me`, { method: "GET" }),

  // logout ends the session of the given portal.
  logout: (portal: Portal = "admin") => request<{ status: string }>(`/${portal}/auth/logout`, { method: "POST" }),
};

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

export const adminMaintenanceApi = {
  getMilestones: (make?: string, model?: string) => {
    const sp = new URLSearchParams();
    if (make) sp.set("make", make);
    if (model) sp.set("model", model);
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ milestones: MaintenanceMilestone[] }>(`/maintenance/milestones${query}`, { method: "GET" });
  },

  updateMilestone: (id: string, payload: Partial<MaintenanceMilestone>) =>
    request<{ milestone: MaintenanceMilestone }>(`/admin/maintenance/milestones/${id}`, { method: "PUT", body: JSON.stringify(payload) }),

  deleteMilestone: (id: string) => request<{ status: string }>(`/admin/maintenance/milestones/${id}`, { method: "DELETE" }),

  createMilestone: (payload: Partial<MaintenanceMilestone>) =>
    request<{ milestone: MaintenanceMilestone }>("/admin/maintenance/milestones", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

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

export const adminBannerApi = {
  getBanners: () =>
    request<{ banners: MarketingBanner[] }>("/admin/banners", { method: "GET" }),

  createBanner: (payload: {
    badge: string;
    title: string;
    subtitle: string;
    link_url: string;
    image_url: string;
    gradient_style: string;
    is_active: boolean;
    display_order: number;
  }) =>
    request<{ banner: MarketingBanner }>("/admin/banners", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateBanner: (id: string, payload: Partial<MarketingBanner>) =>
    request<{ banner: MarketingBanner }>(`/admin/banners/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteBanner: (id: string) =>
    request<{ status: string }>(`/admin/banners/${id}`, {
      method: "DELETE",
    }),
};

export interface AdminCategory {
  seller_id?: string;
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

export const adminCategoryApi = {
  getCategories: () =>
    request<{ categories: AdminCategory[] }>("/admin/categories", { method: "GET" }),

  createCategory: (payload: {
    name: string;
    slug: string;
    code: string;
    description?: string;
    icon_name?: string;
    sort_order?: number;
    is_active?: boolean;
  }) =>
    request<{ category: AdminCategory }>("/admin/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCategory: (id: string, payload: Partial<AdminCategory>) =>
    request<{ category: AdminCategory }>(`/admin/categories/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteCategory: (id: string) =>
    request<{ status: string }>(`/admin/categories/${id}`, {
      method: "DELETE",
    }),
};

export interface AdminBrand {
  id: string;
  name: string;
  slug: string;
  country?: string;
  logo_url?: string;
  is_oem: boolean;
  created_at: string;
}

export const adminBrandApi = {
  getBrands: () =>
    request<{ brands: AdminBrand[] }>("/admin/brands", { method: "GET" }),

  createBrand: (payload: {
    name: string;
    slug: string;
    country?: string;
    logo_url?: string;
    is_oem?: boolean;
  }) =>
    request<{ brand: AdminBrand }>("/admin/brands", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateBrand: (id: string, payload: Partial<AdminBrand>) =>
    request<{ brand: AdminBrand }>(`/admin/brands/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteBrand: (id: string) =>
    request<{ status: string }>(`/admin/brands/${id}`, {
      method: "DELETE",
    }),
};

export interface AdminVehicle {
  seller_id?: string;
  id: string;
  make: string;
  model: string;
  year_from: number;
  year_to: number;
  engine: string;
  fuel_type: string;
  created_at: string;
}

export const adminVehicleApi = {
  getVehicles: (make?: string) => {
    const sp = new URLSearchParams();
    if (make) sp.set("make", make);
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ vehicles: AdminVehicle[] }>(`/admin/vehicles${query}`, { method: "GET" });
  },

  createVehicle: (payload: {
    make: string;
    model: string;
    year_from: number;
    year_to: number;
    engine: string;
    fuel_type: string;
  }) =>
    request<{ vehicle: AdminVehicle }>("/admin/vehicles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateVehicle: (id: string, payload: Partial<AdminVehicle>) =>
    request<{ vehicle: AdminVehicle }>(`/admin/vehicles/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteVehicle: (id: string) =>
    request<{ status: string }>(`/admin/vehicles/${id}`, {
      method: "DELETE",
    }),
};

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

export const adminSettingsApi = {
  getSettings: () =>
    request<{ settings: SiteSettings }>("/admin/settings", { method: "GET" }),

  updateSettings: (payload: Partial<SiteSettings>) =>
    request<{ settings: SiteSettings }>("/admin/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};

export interface AdminProduct {
  moderation_status?: "PENDING" | "APPROVED" | "REJECTED";
  moderation_reason?: string;
  id: string;
  oem_number: string;
  sku: string;
  name: string;
  slug: string;
  brand_id: string;
  brand_name?: string;
  category_id: string;
  category_name?: string;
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

export const adminProductApi = {
  getProducts: (params?: { search?: string; limit?: number; offset?: number }) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.limit) sp.set("limit", params.limit.toString());
    if (params?.offset) sp.set("offset", params.offset.toString());
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ products: AdminProduct[]; count: number }>(`/products${query}`, { method: "GET" });
  },
};

export interface AdminOrderItem {
  id?: string;
  name: string;
  oem: string;
  quantity: number;
  price: number;
}

export interface AdminOrder {
  id: string;
  orderCode: string;
  customerName: string;
  phone: string;
  address: string;
  vinNote?: string;
  vatInfo?: Record<string, unknown>;
  totalAmount: number;
  paymentMethod: "VIETQR" | "COD" | string;
  status: "CHO_THANH_TOAN" | "DANG_XU_LY" | "DANG_GIAO_2H" | "HOAN_THANH" | "DA_HUY" | string;
  items: AdminOrderItem[];
  transferReportedAt?: string;
  platformSubsidy?: number;
  createdAt: string;
  updatedAt: string;
}

export const adminOrdersApi = {
  getOrders: (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== "ALL") sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ orders: AdminOrder[]; total?: number; page?: number; limit?: number; totalPages?: number }>(
      `/admin/orders${query}`,
      { method: "GET" }
    );
  },

  getOrder: (orderCode: string) =>
    request<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(orderCode)}`, { method: "GET" }),

  updateOrderStatus: (orderCode: string, status: string) =>
    request<{ status: string; orderCode: string; newStatus: string }>(
      `/admin/orders/${encodeURIComponent(orderCode)}/status`,
      {
        method: "PUT",
        body: JSON.stringify({ status }),
      }
    ),

  createOrder: (payload: {
    customerName: string;
    phone: string;
    address: string;
    vinNote?: string;
    paymentMethod: "VIETQR" | "COD";
    shippingMethod?: string;
    couponCode?: string;
    items: { product_id?: string; tier_id?: string; name?: string; oem?: string; quantity: number; price?: number }[];
  }) =>
    request<{ order: AdminOrder }>("/admin/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateOrder: (
    orderCode: string,
    payload: { customerName: string; phone: string; address: string; vinNote: string }
  ) =>
    request<{ order: AdminOrder }>(`/admin/orders/${encodeURIComponent(orderCode)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteOrder: (orderCode: string) =>
    request<{ status: string }>(`/admin/orders/${encodeURIComponent(orderCode)}`, {
      method: "DELETE",
    }),
};

export interface DailyRevenueItem {
  date: string;
  revenue: number;
  orderCount: number;
}

export interface CategoryShareItem {
  categoryId?: string;
  code?: string;
  name: string;
  revenue: number;
  percentage: number;
  orderCount?: number;
  itemsSold?: number;
}

export interface AdminOverview {
  pendingOrdersCount: number;
  dispatchingOrdersCount: number;
  completedOrdersCount: number;
  totalOrdersCount: number;
  totalRevenue: number;
  revenueB2BPercent: number;
  onTimeDeliveryRate: number;
  fitmentAccuracy: number;
  recentOrders: AdminOrder[];
  revenueChart: DailyRevenueItem[];
  categoryShares: CategoryShareItem[];
}

export const adminOverviewApi = {
  getOverview: (days?: number) =>
    request<AdminOverview>(`/admin/overview${days ? `?days=${days}` : ""}`, { method: "GET" }),
};

export interface AuditLogItem {
  id: string;
  actorId?: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  metadata?: Record<string, unknown>;
  ipAddress: string;
  status: "SUCCESS" | "FAILED" | string;
  createdAt: string;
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

export const sellerActivityApi = {
  getMine: (params: { page: number; action: string; from: string; to: string }) => {
    const sp = new URLSearchParams({ page: String(params.page), action: params.action, from: params.from, to: params.to });
    return request<{ items: ActivityEntry[]; total: number; page: number; limit: number; totalPages: number }>(
      `/seller/activity?${sp.toString()}`,
      { method: "GET" },
    );
  },
};

export const adminAuditApi = {
  getLogs: (params?: {
    page?: number;
    limit?: number;
    action?: string;
    role?: string;
    entityType?: string;
    search?: string;
    from?: string;
    to?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    if (params?.action) sp.set("action", params.action);
    if (params?.role) sp.set("role", params.role);
    if (params?.entityType) sp.set("entityType", params.entityType);
    if (params?.search) sp.set("search", params.search);
    if (params?.from) sp.set("from", params.from);
    if (params?.to) sp.set("to", params.to);
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{
      items: AuditLogItem[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/admin/audit-logs${q}`, { method: "GET" });
  },
};

export interface B2BGarage {
  id: string;
  code: string;
  name: string;
  manager_name: string;
  phone: string;
  address: string;
  province: string;
  tier: "BRONZE" | "SILVER" | "GOLD" | "VIP" | string;
  discount_percent: number;
  credit_limit: number;
  current_debt: number;
  status: "ACTIVE" | "PENDING" | "SUSPENDED" | string;
  created_at: string;
  updated_at: string;
}

export interface B2BMetrics {
  totalGarages: number;
  totalCreditLimit: number;
  totalCurrentDebt: number;
  activeGarages: number;
  garages: B2BGarage[];
  provinces?: string[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

export interface GarageOrderSummary {
  orderCode: string;
  totalAmount: number;
  paymentMethod: string;
  status: string;
  vinNote: string;
  createdAt: string;
}

export interface B2BGarageDetail {
  garage: B2BGarage;
  recentOrders: GarageOrderSummary[];
}

export interface UnlinkedGarageUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  created_at: string;
}

export const adminB2bApi = {
  getGarages: (params?: { status?: string; province?: string; search?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== "ALL") sp.set("status", params.status);
    if (params?.province && params.province !== "ALL") sp.set("province", params.province);
    if (params?.search) sp.set("search", params.search);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<B2BMetrics>(`/admin/b2b/garages${query}`, { method: "GET" });
  },

  getGarageDetail: (id: string) =>
    request<B2BGarageDetail>(`/admin/b2b/garages/${id}`, { method: "GET" }),

  getMetrics: () => request<B2BMetrics>("/admin/b2b/metrics", { method: "GET" }),

  listUnlinkedUsers: () =>
    request<{ users: UnlinkedGarageUser[] }>("/admin/b2b/unlinked-users", { method: "GET" }),

  createGarage: (
    payload: Partial<B2BGarage> & { user_id?: string; email?: string; password?: string }
  ) =>
    request<{ garage: B2BGarage }>("/admin/b2b/garages", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateGarage: (id: string, payload: Partial<B2BGarage>) =>
    request<{ garage: B2BGarage }>(`/admin/b2b/garages/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  updateStatus: (id: string, status: string) =>
    request<{ status: string }>(`/admin/b2b/garages/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
};

export interface AdminProduct {
  id: string;
  oem_number: string;
  sku: string;
  name: string;
  slug: string;
  brand_id: string;
  brand_name?: string;
  category_id: string;
  category_name?: string;
  seller_name?: string;
  grade: string;
  retail_price: number;
  wholesale_price: number;
  original_price?: number;
  stock_quantity: number;
  reserved_quantity?: number;
  min_stock_threshold: number;
  warehouse_location: string;
  warranty_months: number;
  image_url?: string;
  video_url?: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ImportProductRow {
  row: number;
  sku: string;
  oem_number: string;
  name: string;
  brand: string;
  category: string;
  grade: string;
  retail_price: number;
  wholesale_price: number;
  stock_quantity?: number;
  warehouse_location: string;
  warranty_months?: number;
}

export interface ImportProductsResult {
  updated_rows: number[];
  created: number;
  updated: number;
  errors: { row: number; sku: string; code: string; message: string }[];
}

export const adminInventoryApi = {
  getProducts: (params?: { sellerId?: string; categoryId?: string; stockStatus?: string; search?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.sellerId) sp.set("sellerId", params.sellerId);
    if (params?.categoryId) sp.set("categoryId", params.categoryId);
    if (params?.stockStatus && params.stockStatus !== "ALL") sp.set("stockStatus", params.stockStatus);
    if (params?.search) sp.set("search", params.search);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ products: AdminProduct[]; total: number; page: number; limit: number; totalPages: number }>(
      `/admin/products${q}`,
      { method: "GET" }
    );
  },

  createProduct: (payload: Partial<AdminProduct>) =>
    request<{ product: AdminProduct }>("/admin/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  importProducts: (rows: ImportProductRow[], dryRun = false) =>
    request<ImportProductsResult>("/admin/products/import", {
      method: "POST",
      body: JSON.stringify({ rows, dry_run: dryRun }),
    }),

  updateProduct: (id: string, payload: Partial<AdminProduct>) =>
    request<{ product: AdminProduct }>(`/admin/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  adjustStock: (id: string, payload: { delta?: number; stock_quantity?: number; warehouse_location?: string; min_stock_threshold?: number }) =>
    request<{ product: AdminProduct }>(`/admin/products/${id}/stock`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteProduct: (id: string) =>
    request<{ status: string }>(`/admin/products/${id}`, { method: "DELETE" }),

  listTiers: (productId: string) =>
    request<{ tiers: ProductTier[] }>(`/admin/products/${productId}/tiers`, { method: "GET" }),

  createTier: (productId: string, payload: Partial<ProductTier>) =>
    request<{ tier: ProductTier }>(`/admin/products/${productId}/tiers`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateTier: (tierId: string, payload: Partial<ProductTier>) =>
    request<{ tier: ProductTier }>(`/admin/tiers/${tierId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteTier: (tierId: string) =>
    request<{ status: string }>(`/admin/tiers/${tierId}`, { method: "DELETE" }),
};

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

export interface Coupon {
  shop_name?: string;
  id: string;
  code: string;
  description: string;
  discount_type: "PERCENT" | "FIXED";
  discount_value: number;
  max_discount: number;
  min_order_amount: number;
  usage_limit: number;
  used_count: number;
  starts_at?: string | null;
  expires_at?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const adminCouponsApi = {
  list: () => request<{ coupons: Coupon[] }>("/admin/coupons", { method: "GET" }),

  create: (payload: Partial<Coupon>) =>
    request<{ coupon: Coupon }>("/admin/coupons", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  update: (id: string, payload: Partial<Coupon>) =>
    request<{ coupon: Coupon }>(`/admin/coupons/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  delete: (id: string) =>
    request<{ status: string }>(`/admin/coupons/${id}`, { method: "DELETE" }),
};

export interface AdminNotificationItem {
  id: string;
  type: "order" | "inventory" | "b2b" | "maintenance" | "system";
  title: string;
  message: string;
  is_read: boolean;
  link_tab?: string;
  created_at: string;
}

export const adminNotificationsApi = {
  list: () =>
    request<{ notifications: AdminNotificationItem[] }>("/admin/notifications", { method: "GET" }),
  toggleRead: (id: string) =>
    request<{ status: string }>(`/admin/notifications/${id}/read`, { method: "PATCH" }),
  markAllRead: () =>
    request<{ status: string }>("/admin/notifications/read-all", { method: "PATCH" }),
  deleteOne: (id: string) =>
    request<{ status: string }>(`/admin/notifications/${id}`, { method: "DELETE" }),
  deleteAll: () =>
    request<{ status: string }>("/admin/notifications", { method: "DELETE" }),
};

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

export interface FitmentPartItem extends AdminProduct {
  compatibilities: VehicleCompatibility[];
}

export const adminFitmentApi = {
  getMatrix: (params?: { search?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ items: FitmentPartItem[]; total: number; page: number; limit: number; totalPages: number }>(
      `/admin/fitment${q}`,
      { method: "GET" }
    );
  },
  linkVehicle: (productId: string, payload: { vehicle_id: string; position?: string; notes?: string }) =>
    request<{ status: string }>(`/admin/products/${productId}/compatibilities`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  unlinkVehicle: (productId: string, vehicleId: string) =>
    request<{ status: string }>(`/admin/products/${productId}/compatibilities/${vehicleId}`, {
      method: "DELETE",
    }),
};

export const adminMediaApi = {
  upload: async (file: File, folder = "autoparts"): Promise<{ url: string; mediaType: string; provider: string }> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", folder);
    const res = await authFetch(`${getApiUrl()}${managePath("/admin/upload")}`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || "Upload failed");
    }
    return data;
  },
};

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
  commentCount: number;
  imageUrls?: string[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PostComment {
  id: string;
  postId: string;
  userId?: string;
  authorName: string;
  authorRole: string;
  content: string;
  imageUrls?: string[];
  isHidden: boolean;
  createdAt: string;
}

export interface PostLike {
  id: string;
  userId?: string;
  userName: string;
  userEmail: string;
  userRole: string;
  isGuest: boolean;
  createdAt: string;
}

export interface AdminPostDetail {
  post: CommunityPost;
  recommendedProducts: {
    id: string;
    name: string;
    slug: string;
    oem_number: string;
    retail_price: number;
    image_url?: string;
  }[];
  comments: PostComment[];
  likes: PostLike[];
}

export const adminPostsApi = {
  list: (params?: { page?: number; limit?: number; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    if (params?.search) sp.set("search", params.search);
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ items: CommunityPost[]; total: number; page: number; limit: number; totalPages: number }>(
      `/admin/posts${q}`,
      { method: "GET" }
    );
  },
  getDetail: (postId: string) =>
    request<AdminPostDetail>(`/admin/posts/${postId}/detail`, { method: "GET" }),
  create: (payload: Partial<CommunityPost>) =>
    request<{ post: CommunityPost }>("/admin/posts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: Partial<CommunityPost>) =>
    request<{ post: CommunityPost }>(`/admin/posts/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  delete: (id: string) =>
    request<{ status: string }>(`/admin/posts/${id}`, { method: "DELETE" }),
  listComments: (postId: string) =>
    request<{ comments: PostComment[] }>(`/admin/posts/${postId}/comments`, { method: "GET" }),
  replyAsAdmin: (slug: string, content: string) =>
    request<{ comment: PostComment }>(`/admin/posts/${encodeURIComponent(slug)}/comments`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
  toggleHideComment: (commentId: string) =>
    request<{ status: string }>(`/admin/comments/${commentId}/toggle-hide`, { method: "PATCH" }),
  deleteComment: (commentId: string) =>
    request<{ status: string }>(`/admin/comments/${commentId}`, { method: "DELETE" }),
};

export interface AdminManagedUser {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  role: "ADMIN" | "SELLER" | "GARAGE" | "CUSTOMER";
  is_active: boolean;
  activated?: boolean;
  partner_code?: string;
  partner_status?: string;
  created_at: string;
  updated_at: string;
}

export const adminUsersApi = {
  list: (params?: { page?: number; limit?: number; role?: string; status?: string; activation?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    if (params?.role) sp.set("role", params.role);
    if (params?.status) sp.set("status", params.status);
    if (params?.activation) sp.set("activation", params.activation);
    if (params?.search) sp.set("search", params.search);
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ items: AdminManagedUser[]; total: number; page: number; limit: number; totalPages: number }>(
      `/admin/users${q}`,
      { method: "GET" }
    );
  },
  create: (payload: { email: string; password: string; full_name: string; phone?: string; role: string }) =>
    request<{ user: AdminManagedUser }>("/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: { full_name?: string; phone?: string; role?: string; is_active?: boolean }) =>
    request<{ user: AdminManagedUser }>(`/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  setActivation: (id: string, activated: boolean) =>
    request<{ status: string }>(`/admin/users/${id}/activation`, { method: "PATCH", body: JSON.stringify({ activated }) }),
  resetPassword: (id: string, newPassword: string) =>
    request<{ status: string }>(`/admin/users/${id}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ new_password: newPassword }),
    }),
  listOTPs: (params?: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    if (params?.status) sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    if (params?.date_from) sp.set("date_from", params.date_from);
    if (params?.date_to) sp.set("date_to", params.date_to);
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ items: PasswordResetOTP[]; total: number; page: number; limit: number; totalPages: number }>(
      `/admin/users/otps${q}`,
      { method: "GET" }
    );
  },
  resendOTP: (email: string) =>
    request<{ sent: boolean; dev_otp?: string; expires_at: string }>("/admin/users/otps/resend", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  issueSupportOTP: (email: string) =>
    request<{ otp: string; email: string; expires_at: string }>("/admin/users/otps/support", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
};

export interface PasswordResetOTP {
  id: string;
  user_id?: string;
  email: string;
  status: "PENDING" | "USED" | "EXPIRED";
  delivery_status: "PENDING" | "SENT" | "FAILED" | "DEV_FALLBACK" | "SUPPORT_MANUAL";
  delivery_error?: string;
  attempts: number;
  issued_by: string;
  expires_at: string;
  used_at?: string;
  created_at: string;
}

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
  user_name: string;
  user_email: string;
  user_phone: string;
  user_role: string;
  partner_code?: string;
  partner_name?: string;
  partner_tier?: string;
  partner_status?: string;
  last_message_preview: string;
  last_message_at: string;
  unread_admin_count: number;
  unread_user_count: number;
}

export interface SupportMessage {
  id: string;
  conversation_id: string;
  sender_id?: string;
  sender_role: "USER" | "ADMIN" | "SYSTEM";
  message_type: "TEXT" | "ORDER_CARD";
  content: string;
  image_urls?: string[];
  order_code?: string;
  order_snapshot?: SupportOrderSnapshot;
  reply_to_id?: string;
  reply_preview?: string;
  created_at: string;
}

export const adminChatApi = {
  listConversations: (params?: { filter?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.filter) sp.set("filter", params.filter);
    if (params?.search) sp.set("search", params.search);
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ conversations: SupportConversation[] }>(`/admin/chat/conversations${q}`, {
      method: "GET",
    });
  },
  getMessages: (convId: string, params?: { before?: string; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.before) sp.set("before", params.before);
    if (params?.limit) sp.set("limit", String(params.limit));
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ conversation: SupportConversation; messages: SupportMessage[]; has_more: boolean }>(
      `/admin/chat/conversations/${convId}/messages${q}`,
      { method: "GET" }
    );
  },
  sendMessage: (convId: string, content: string, replyToId?: string, imageUrls?: string[]) =>
    request<{ message: SupportMessage }>(`/admin/chat/conversations/${convId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content, reply_to_id: replyToId, image_urls: imageUrls }),
    }),
};

export interface AdminWarrantyClaim {
  id: string;
  rma_code: string;
  warranty_id: string;
  warranty_code: string;
  status: string;
  claim_quantity: number;
  defect_group: string;
  description: string;
  media_urls: string[];
  return_method: string;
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
  created_at: string;
  updated_at: string;
}

export interface AdminWarrantyRecord {
  id: string;
  warranty_code: string;
  order_code: string;
  part_name: string;
  oem_number: string;
  brand_name: string;
  quantity: number;
  warranty_months: number;
  status: string;
  vehicle_model: string;
  license_plate: string;
  vin: string;
  odometer_km: string;
  installed_garage: string;
  activated_at?: string;
  expires_at?: string;
  created_at: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
}

export const adminWarrantyApi = {
  listWarranties: (params?: { status?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ warranties: AdminWarrantyRecord[] }>(`/admin/warranties${q}`, {
      method: "GET",
    });
  },
  listClaims: (params?: { status?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    const q = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ claims: AdminWarrantyClaim[] }>(`/admin/warranties/claims${q}`, {
      method: "GET",
    });
  },
  updateClaimStatus: (
    id: string,
    payload: {
      status: string;
      quote_amount?: number;
      quote_note?: string;
      resolution_type?: string;
      replacement_serial?: string;
      outbound_tracking_code?: string;
      reject_reason?: string;
      admin_note?: string;
    }
  ) =>
    request<{ claim: AdminWarrantyClaim }>(`/admin/warranties/claims/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateWarrantyStatus: (id: string, status: string) =>
    request<{ warranty: AdminWarrantyRecord }>(`/admin/warranties/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  deleteWarranty: (id: string) =>
    request<void>(`/admin/warranties/${id}`, { method: "DELETE" }),
  getClaimHistory: (claimId: string) =>
    request<{ history: AdminClaimHistory[] }>(`/admin/warranties/claims/${claimId}/history`, {
      method: "GET",
    }),
};

export interface AdminClaimHistory {
  id: string;
  claim_id: string;
  status: string;
  note: string;
  actor: "USER" | "ADMIN" | "SYSTEM";
  created_at: string;
}








export interface AdminQuoteRequest {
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

export interface PaginatedQuotes {
  quotes: AdminQuoteRequest[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const adminQuotesApi = {
  getQuotes: (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== "ALL") sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    if (params?.page) sp.set("page", String(params.page));
    if (params?.limit) sp.set("limit", String(params.limit));
    const qs = sp.toString();
    return request<PaginatedQuotes>(`/admin/quotes${qs ? `?${qs}` : ""}`, { method: "GET" });
  },
  updateStatus: (id: string, status: string, adminReply: string) =>
    request<{ status: string }>(`/admin/quotes/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, adminReply }),
    }),
};

export const listShops = () =>
  request<{ sellers?: Array<{ id: string; shop_name: string }>; items?: Array<{ id: string; shop_name: string }> } | Array<{ id: string; shop_name: string }>>("/admin/sellers", { method: "GET" }).then((res) =>
    Array.isArray(res) ? res : (res.sellers ?? res.items ?? []),
  );
