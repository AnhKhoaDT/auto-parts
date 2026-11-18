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

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  role: "CUSTOMER" | "GARAGE" | "ADMIN";
  is_active: boolean;
  created_at: string;
  updated_at: string;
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

export interface ProductDetail extends Product {
  brand_country?: string;
  compatibilities: VehicleCompatibility[];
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
  data: any;
  cachedAt: number;
}

const memoryEtagCache = new Map<string, ETagCacheEntry>();

let refreshPromise: Promise<boolean> | null = null;

// performSilentRefresh invokes /auth/refresh ensuring single concurrent refresh attempt.
async function performSilentRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${getApiUrl()}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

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

  // Re-use cached memory payload when server validates 304 Not Modified
  if (response.status === 304 && cached) {
    return cached.data as T;
  }

  const data = await response.json().catch(() => null);

  const isAuthEndpoint =
    endpoint.startsWith("/auth/login") ||
    endpoint.startsWith("/auth/register") ||
    endpoint.startsWith("/auth/refresh") ||
    endpoint.startsWith("/auth/logout");

  if (response.status === 401 && !isAuthEndpoint) {
    const refreshed = await performSilentRefresh();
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

// authApi provides functions to authenticate against the Golang identity service.
export const authApi = {
  // register sends registration payload and sets session cookies upon success.
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
    role?: string;
  }) =>
    request<{ user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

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
    category?: string;
    brand?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.vehicle_id) sp.set("vehicle_id", params.vehicle_id);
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

  getMyOrders: () => request<{ orders: WebOrder[] }>("/orders/my", { method: "GET" }),

  getOrderByCode: (code: string) =>
    request<{ order: WebOrder }>(`/orders/${encodeURIComponent(code)}`, { method: "GET" }),
};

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
  paymentMethod: string;
  status: string;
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
  totalAmount: number;
  items: {
    name: string;
    oem: string;
    quantity: number;
    price: number;
  }[];
  vatInfo?: Record<string, any> | null;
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
