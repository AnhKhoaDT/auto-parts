"use client";
import { create } from "zustand";
import { authApi, sessionFlag, User } from "@/lib/api";
import { clearActiveCarFilter } from "@/lib/carFilter";
interface AuthState {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  fetchUser: () => Promise<void>;
  logout: () => Promise<void>;
}
// useAuth manages global authentication state with cookie synchronization.
export const useAuth = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  setUser: (user) => {
    sessionFlag.set(!!user);
    set({ user, isLoading: false });
  },
  fetchUser: async () => {
    if (!sessionFlag.get()) {
      set({ user: null, isLoading: false });
      return;
    }
    try {
      const res = await authApi.getMe();
      set({ user: res.user, isLoading: false });
    } catch (err) {
      // Only an API answer ends the session; a network failure keeps the flag.
      if (err && typeof err === "object" && "code" in err) sessionFlag.set(false);
      set({ user: null, isLoading: false });
    }
  },
  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      sessionFlag.set(false);
      if (typeof window !== "undefined") {
        clearActiveCarFilter();
        localStorage.removeItem("kv_garage_vehicles");
      }
      set({ user: null, isLoading: false });
    }
  },
}));
