"use client";

import { create } from "zustand";
import { adminAuthApi, AdminUser } from "@/lib/api";

const getCachedAdmin = (): AdminUser | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("kv_admin_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

interface AdminAuthState {
  admin: AdminUser | null;
  isLoading: boolean;
  setAdmin: (admin: AdminUser | null) => void;
  hydrateFromCache: () => void;
  fetchAdmin: () => Promise<AdminUser | null>;
  logout: () => Promise<void>;
}

// useAdminAuth keeps initial state identical across SSR and client to prevent hydration mismatches.
export const useAdminAuth = create<AdminAuthState>((set) => ({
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
    try {
      const res = await adminAuthApi.getMe();
      if (res.user.role === "ADMIN") {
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
    } catch {
      if (typeof window !== "undefined") {
        localStorage.removeItem("kv_admin_user");
      }
      set({ admin: null, isLoading: false });
      return null;
    }
  },

  logout: async () => {
    try {
      await adminAuthApi.logout();
    } finally {
      if (typeof window !== "undefined") {
        localStorage.removeItem("kv_admin_user");
      }
      set({ admin: null, isLoading: false });
    }
  },
}));
