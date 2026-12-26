import { authFetch, getApiUrl, type Portal } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import type { AdminNotification } from "./NotificationsManager";

interface StoredNotification {
  id: string;
  type: "order_new" | "order_status" | "review_new" | "low_stock" | "shop_status" | "transfer_reported";
  data: Record<string, string | number>;
  is_read: boolean;
  created_at: string;
}

// Sellers get typed values from the API and render them here; admin rows already carry their text.
function toSellerNotification(n: StoredNotification): AdminNotification {
  const t = getDictionary("vi").alerts;
  const status = String(n.data.status ?? "");
  const values: Record<string, string> = {
    code: String(n.data.code ?? ""),
    name: String(n.data.name ?? ""),
    stock: String(n.data.stock ?? ""),
    rating: String(n.data.rating ?? ""),
    shop: String(n.data.shop ?? ""),
    status: (t.statuses as Record<string, string>)[status] ?? status,
    total: n.data.total ? `${new Intl.NumberFormat("vi-VN").format(Number(n.data.total))}đ` : "",
  };
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
  const orders = n.type === "order_new" || n.type === "order_status" || n.type === "transfer_reported";
  return {
    id: n.id,
    type: orders ? "order" : n.type === "low_stock" ? "inventory" : "system",
    title: fill(t[n.type].title),
    message: fill(t[n.type].message),
    created_at: n.created_at,
    is_read: n.is_read,
    link_tab: orders ? "seller-orders" : n.type === "shop_status" ? "seller-dashboard" : "seller-products",
  };
}

async function call<T>(path: string, method = "GET"): Promise<T> {
  const res = await authFetch(`${getApiUrl()}${path}`, { method });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

// notificationsApi is one portal's bell; admin and seller expose the same routes.
export function notificationsApi(portal: Portal) {
  const base = `/${portal}/notifications`;
  return {
    list: async (): Promise<AdminNotification[]> => {
      const res = await call<{ notifications: unknown[] | null }>(base);
      const rows = res.notifications ?? [];
      return portal === "seller" ? (rows as StoredNotification[]).map(toSellerNotification) : (rows as AdminNotification[]);
    },
    toggleRead: (id: string) => call(`${base}/${id}/read`, "PATCH"),
    markAllRead: () => call(`${base}/read-all`, "PATCH"),
    deleteOne: (id: string) => call(`${base}/${id}`, "DELETE"),
    deleteAll: () => call(base, "DELETE"),
  };
}

// showBrowserNotification does nothing until the user has turned notifications on.
export function showBrowserNotification(title: string, body: string) {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body });
  }
}
