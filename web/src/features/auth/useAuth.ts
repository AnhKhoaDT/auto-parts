"use client";
import { create } from "zustand";
import { authApi, SESSION_EXPIRED_EVENT, sessionFlag, User } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import { getDictionary } from "@/lib/i18n";
import { clearActiveCarFilter } from "@/lib/carFilter";
interface AuthState {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  fetchUser: () => Promise<void>;
  logout: () => Promise<void>;
}
// useAuth manages global authentication state with cookie synchronization.
const SIGNED_OUT_CODES = ["UNAUTHORIZED", "INVALID_TOKEN", "SESSION_EXPIRED", "USER_NOT_FOUND", "FORBIDDEN"];
const PERSONAL_KEYS = ["kv_user_address", "kv_cart_items", "kv_buy_now_item", "kv_selected_cart_ids", "kv_checkout_draft_"];
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let warned = false;

export const useAuth = create<AuthState>((set, get) => ({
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
      warned = false;
      set({ user: res.user, isLoading: false });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code && SIGNED_OUT_CODES.includes(code)) {
        sessionFlag.set(false);
        set({ user: null, isLoading: false });
        return;
      }
      // Server unreachable: keep loading and retry, so a signed-in buyer never looks signed out.
      if (get().user || retryTimer) return;
      set({ isLoading: true });
      if (!warned) toast.warning(getDictionary("vi").toast.reconnecting);
      warned = true;
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void get().fetchUser();
      }, 3000);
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
        // A shared phone or computer must not show the next person this cart or address.
        Object.keys(localStorage)
          .filter((key) => PERSONAL_KEYS.some((prefix) => key.startsWith(prefix)))
          .forEach((key) => localStorage.removeItem(key));
        window.dispatchEvent(new Event("kv_cart_updated"));
      }
      set({ user: null, isLoading: false });
    }
  },
}));

// The API layer cannot import this store, so it reports an ended session through an event.
if (typeof window !== "undefined") {
  window.addEventListener(SESSION_EXPIRED_EVENT, () => useAuth.setState({ user: null, isLoading: false }));
}
