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

// request wraps fetch handling credentialed requests for the admin portal.
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${getApiUrl()}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error: ApiError = data?.error || {
      code: "UNKNOWN_ERROR",
      message: response.statusText,
    };
    throw error;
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

export interface SiteSettings {
  id: string;
  hotline: string;
  zalo: string;
  working_hours: string;
  announcement: string;
  headquarters_address: string;
  warehouse_address: string;
  copyright_text: string;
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






