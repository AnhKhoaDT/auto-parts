import { authFetch, getApiUrl, type SupportMessage } from "@/lib/api";
import type { MessagesPayload, MultiConversation } from "@/lib/multiChatApi";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${getApiUrl()}${path}`, init);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export interface OutgoingMessage {
  content: string;
  image_urls?: string[];
  reply_to_id?: string;
}

export const inboxApi = {
  list: () => call<{ conversations: MultiConversation[] }>("/chat/conversations"),
  messages: (convId: string, before?: string) =>
    call<MessagesPayload>(`/chat/conversations/${convId}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`),
  send: (convId: string, message: OutgoingMessage) =>
    call<{ message: SupportMessage }>(`/chat/conversations/${convId}/messages`, json(message)),
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return call<{ url: string }>("/chat/upload", { method: "POST", body: form });
  },
};
