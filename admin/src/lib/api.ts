// getApiUrl resolves the backend base URL for SSR, localhost, or LAN IP access.
export function getApiUrl(): string {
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
  role: "ADMIN" | "GARAGE" | "CUSTOMER";
  is_active: boolean;
  created_at: string;
}

export interface ApiError {
  code: string;
  message: string;
}

let adminRefreshPromise: Promise<boolean> | null = null;

// performAdminSilentRefresh invokes /admin/auth/refresh ensuring single concurrent refresh attempt.
async function performAdminSilentRefresh(): Promise<boolean> {
  if (!adminRefreshPromise) {
    adminRefreshPromise = (async () => {
      try {
        const res = await fetch(`${getApiUrl()}/admin/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        adminRefreshPromise = null;
      }
    })();
  }
  return adminRefreshPromise;
}

interface ETagCacheEntry {
  etag: string;
  data: any;
  cachedAt: number;
}

const memoryEtagCache = new Map<string, ETagCacheEntry>();

// request wraps fetch with ETag conditional validation, credentials, and auto-refresh on 401.
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  // Re-use cached memory payload when server returns 304 Not Modified
  if (response.status === 304 && cached) {
    return cached.data as T;
  }

  const data = await response.json().catch(() => null);

  const isAuthEndpoint =
    endpoint.startsWith("/admin/auth/login") ||
    endpoint.startsWith("/admin/auth/refresh") ||
    endpoint.startsWith("/admin/auth/logout");

  if (response.status === 401 && !isAuthEndpoint) {
    const refreshed = await performAdminSilentRefresh();
    if (refreshed) {
      const retryResponse = await fetch(url, {
        ...options,
        headers,
        credentials: "include",
      });
      const retryData = await retryResponse.json().catch(() => null);
      if (retryResponse.ok) {
        return retryData as T;
      }
    }
  }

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

  // getMe verifies active admin session cookie.
  getMe: () => request<{ user: AdminUser }>("/admin/auth/me", { method: "GET" }),

  // refresh triggers explicit admin token rotation.
  refresh: () => request<{ status: string }>("/admin/auth/refresh", { method: "POST" }),

  // logout terminates the admin session cookie.
  logout: () => request<{ status: string }>("/admin/auth/logout", { method: "POST" }),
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
  stock_quantity: number;
  warranty_months: number;
  image_url?: string;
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
  totalAmount: number;
  paymentMethod: "VIETQR" | "COD" | string;
  status: "CHO_THANH_TOAN" | "DANG_XU_LY" | "DANG_GIAO_2H" | "HOAN_THANH" | "DA_HUY" | string;
  items: AdminOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export const adminOrdersApi = {
  getOrders: (params?: { status?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status && params.status !== "ALL") sp.set("status", params.status);
    if (params?.search) sp.set("search", params.search);
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<{ orders: AdminOrder[] }>(`/admin/orders${query}`, { method: "GET" });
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
};

export interface DailyRevenueItem {
  date: string;
  revenue: number;
  orderCount: number;
}

export interface CategoryShareItem {
  name: string;
  revenue: number;
  percentage: number;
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
  getOverview: () => request<AdminOverview>("/admin/overview", { method: "GET" }),
};

export interface B2BGarage {
  id: string;
  code: string;
  name: string;
  manager_name: string;
  phone: string;
  address: string;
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
}

export const adminB2bApi = {
  getGarages: (status?: string) => {
    const sp = new URLSearchParams();
    if (status && status !== "ALL") sp.set("status", status);
    const query = sp.toString() ? `?${sp.toString()}` : "";
    return request<B2BMetrics>(`/admin/b2b/garages${query}`, { method: "GET" });
  },

  getMetrics: () => request<B2BMetrics>("/admin/b2b/metrics", { method: "GET" }),

  createGarage: (payload: Partial<B2BGarage>) =>
    request<{ garage: B2BGarage }>("/admin/b2b/garages", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateStatus: (id: string, status: string) =>
    request<{ status: string }>(`/admin/b2b/garages/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
};







