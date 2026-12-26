"use client";

import { create } from "zustand";
import { authFetch, getApiUrl } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";

export interface AlertItem {
  id: string;
  title: string;
  message: string;
  href: string;
  is_read: boolean;
  created_at: string;
}

interface Stored {
  id: string;
  type: "order_status" | "shop_status" | "quote_reply";
  data: Record<string, string>;
  is_read: boolean;
  created_at: string;
}

function render(n: Stored): AlertItem {
  const t = getDictionary("vi").alerts;
  const status = (t.statuses as Record<string, string>)[n.data.status] ?? n.data.status;
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, key) => (key === "status" ? status : (n.data[key] ?? "")));
  return {
    id: n.id,
    title: fill(t[n.type].title),
    message: fill(t[n.type].message),
    href: n.type === "order_status" ? "/don-hang" : "/ho-so",
    is_read: n.is_read,
    created_at: n.created_at,
  };
}

interface State {
  items: AlertItem[];
  load: (announce: boolean) => Promise<void>;
  markAllRead: () => Promise<void>;
}

export const useNotifications = create<State>((set) => ({
  items: [],
  load: async (announce) => {
    const res = await authFetch(`${getApiUrl()}/notifications`).catch(() => null);
    if (!res?.ok) return;
    const body = (await res.json()) as { notifications: Stored[] | null };
    const items = (body.notifications ?? []).map(render);
    set({ items });
    const newest = items[0];
    if (!announce || !newest || newest.is_read) return;
    toast.info(`${newest.title}. ${newest.message}`);
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(newest.title, { body: newest.message });
    }
  },
  markAllRead: async () => {
    const res = await authFetch(`${getApiUrl()}/notifications/read-all`, { method: "PATCH" }).catch(() => null);
    if (res?.ok) set((s) => ({ items: s.items.map((i) => ({ ...i, is_read: true })) }));
  },
}));
