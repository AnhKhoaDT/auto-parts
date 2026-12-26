import { getApiUrl, type SupportMessage, authFetch } from "@/lib/api";

export interface MultiConversation {
  id: string;
  conversation_type: "ADMIN" | "SELLER";
  seller_id?: string;
  shop_name?: string;
  shop_slug?: string;
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  last_message_preview: string;
  last_message_at: string;
  unread_admin_count: number;
  unread_seller_count: number;
  unread_user_count: number;
}

export interface MessagesPayload {
  conversation: MultiConversation;
  messages: SupportMessage[];
  has_more: boolean;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${getApiUrl()}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const multiChatApi = {
  listUserConversations: () =>
    fetchJson<{ conversations: MultiConversation[] }>("/chat/conversations"),
  openSellerConversation: (sellerId: string) =>
    fetchJson<{ conversation: MultiConversation }>(`/chat/seller/${sellerId}/open`, {
      method: "POST",
      body: JSON.stringify({}),
    }),
  getUserMessages: (convId: string) =>
    fetchJson<MessagesPayload>(`/chat/conversations/${convId}/messages`),
  sendUserMessage: (convId: string, content: string) =>
    fetchJson<{ message: SupportMessage }>(`/chat/conversations/${convId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
  listSellerConversations: () =>
    fetchJson<{ conversations: MultiConversation[] }>("/seller/chat/conversations"),
  getSellerMessages: (convId: string) =>
    fetchJson<MessagesPayload>(`/seller/chat/conversations/${convId}/messages`),
  sendSellerMessage: (convId: string, content: string) =>
    fetchJson<{ message: SupportMessage }>(`/seller/chat/conversations/${convId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
};
