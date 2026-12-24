"use client";

import { create } from "zustand";
import { adminAuthApi, AdminUser, ApiError, Portal } from "@/lib/api";

const getCachedAdmin = (): AdminUser | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("kv_admin_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const portalOf = (user: AdminUser | null): Portal => (user?.role === "SELLER" ? "seller" : "admin");

interface AdminAuthState {
  admin: AdminUser | null;
  isLoading: boolean;
  setAdmin: (admin: AdminUser | null) => void;
  hydrateFromCache: () => void;
  fetchAdmin: () => Promise<AdminUser | null>;
  logout: () => Promise<void>;
}

// useAdminAuth keeps initial state identical across SSR and client to prevent hydration mismatches.
export const useAdminAuth = create<AdminAuthState>((set, get) => ({
  admin: null,
  isLoading: true,

  hydrateFromCache: () => {
    const cached = getCachedAdmin();
    if (cached) {
      set({ admin: cached, isLoading: false });
    }
  },

  setAdmin: (admin) => {
    if (typeof window !== "undefined") {
      if (admin) {
        localStorage.setItem("kv_admin_user", JSON.stringify(admin));
      } else {
        localStorage.removeItem("kv_admin_user");
      }
    }
    set({ admin, isLoading: false });
  },

  fetchAdmin: async () => {
    // No cached admin means no session was ever opened here: skip the /me and /refresh calls that would log 401s.
    if (typeof window !== "undefined" && !localStorage.getItem("kv_admin_user")) {
      set({ admin: null, isLoading: false });
      return null;
    }
    try {
      const res = await adminAuthApi.getMe(portalOf(getCachedAdmin()));
      if (res.user.role === "ADMIN" || res.user.role === "SELLER") {
        if (typeof window !== "undefined") {
          localStorage.setItem("kv_admin_user", JSON.stringify(res.user));
        }
        set({ admin: res.user, isLoading: false });
        return res.user;
      }
      if (typeof window !== "undefined") {
        localStorage.removeItem("kv_admin_user");
      }
      set({ admin: null, isLoading: false });
      return null;
    } catch (err) {
      // A timeout, network drop or server error says nothing about the session:
      // keep the cached admin. Only an auth answer (401/403/404 user) ends it.
      const code = (err as Partial<ApiError> | null)?.code;
      const cached = getCachedAdmin();
      if (cached && (!code || code === "INTERNAL_ERROR" || code === "UNKNOWN_ERROR")) {
        set({ admin: cached, isLoading: false });
        return cached;
      }
      if (typeof window !== "undefined") {
        localStorage.removeItem("kv_admin_user");
      }
      set({ admin: null, isLoading: false });
      return null;
    }
  },

  logout: async () => {
    try {
      await adminAuthApi.logout(portalOf(get().admin));
    } finally {
      if (typeof window !== "undefined") {
        localStorage.removeItem("kv_admin_user");
      }
      set({ admin: null, isLoading: false });
    }
  },
}));
