"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Headphones, Store } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl, openStream, type SupportMessage } from "@/lib/api";
import type { MultiConversation } from "@/lib/multiChatApi";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import Header from "@/components/layout/Header";
import { inboxApi, type OutgoingMessage } from "./chatApi";
import Composer from "./Composer";
import MessageList from "./MessageList";

const append = (list: SupportMessage[], next: SupportMessage) => (list.some((m) => m.id === next.id) ? list : [...list, next]);

export default function InboxScreen() {
  const dict = getDictionary("vi");
  const t = dict.inbox;
  const router = useRouter();
  const activeId = useSearchParams().get("c") ?? "";
  const { user, isLoading, fetchUser, logout } = useAuth();
  const { cartCount } = useCart();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("");
  const [conversations, setConversations] = useState<MultiConversation[]>([]);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [replyTo, setReplyTo] = useState<SupportMessage | null>(null);
  const [error, setError] = useState("");
  const activeRef = useRef(activeId);
  activeRef.current = activeId;

  useEffect(() => {
    void fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/dang-nhap?redirect=/tin-nhan");
  }, [isLoading, user, router]);

  const loadList = useCallback(async () => {
    try {
      const res = await inboxApi.list();
      // The open thread is already read, so it never shows a badge.
      setConversations(res.conversations.map((c) => (c.id === activeRef.current ? { ...c, unread_user_count: 0 } : c)));
    } catch {
      setError(t.loadError);
    }
  }, [t.loadError]);

  useEffect(() => {
    if (user) void loadList();
  }, [user, loadList]);

  useEffect(() => {
    setMessages([]);
    setReplyTo(null);
    setError("");
    if (!user || !activeId) return;
    let current = true;
    inboxApi
      .messages(activeId)
      .then((res) => {
        if (!current) return;
        setMessages(res.messages);
        setHasMore(res.has_more);
        void loadList();
      })
      .catch(() => current && setError(t.loadError));
    return () => {
      current = false;
    };
  }, [user, activeId, loadList, t.loadError]);

  useEffect(() => {
    if (!user) return;
    return openStream(`${getApiUrl()}/chat/stream`, (event) => {
      const data = JSON.parse(event.data) as { type?: string; message?: SupportMessage };
      const incoming = data.message;
      if (data.type !== "message" || !incoming) return;
      if (incoming.conversation_id === activeRef.current) {
        setMessages((prev) => append(prev, incoming));
        // Reading the thread again clears its unread count on the server.
        if (incoming.sender_role !== "USER") void inboxApi.messages(activeRef.current).then(loadList);
      } else {
        void loadList();
      }
    });
  }, [user, loadList]);

  const loadOlder = async () => {
    const res = await inboxApi.messages(activeId, messages[0]?.created_at);
    setMessages((prev) => [...res.messages.filter((m) => !prev.some((p) => p.id === m.id)), ...prev]);
    setHasMore(res.has_more);
  };

  const send = async (message: OutgoingMessage) => {
    const res = await inboxApi.send(activeId, { ...message, reply_to_id: replyTo?.id });
    setMessages((prev) => append(prev, res.message));
    setReplyTo(null);
    void loadList();
  };

  const nameOf = (c: MultiConversation) => (c.conversation_type === "ADMIN" ? t.support : c.shop_name || dict.multiChat.shopFallback);
  const active = conversations.find((c) => c.id === activeId);

  if (!user) return null;

  return (
    <div className="flex h-dvh flex-col bg-slate-100 text-slate-900">
      <Header
        dict={dict}
        user={user}
        isLoading={isLoading}
        logout={logout}
        activeCarFilter=""
        onOpenProfile={() => router.push("/ho-so")}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />
      <main className="flex min-h-0 flex-1 flex-col md:p-4">
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 overflow-hidden bg-white md:rounded-xl md:border md:border-slate-200">
        <aside className={`w-full flex-col border-slate-200 md:flex md:w-80 md:border-r ${activeId ? "hidden" : "flex"}`}>
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h1 className="text-lg font-bold">{t.title}</h1>
          </header>
          <ul className="flex-1 overflow-y-auto">
            {conversations.map((c) => {
              const Icon = c.conversation_type === "ADMIN" ? Headphones : Store;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => router.replace(`/tin-nhan?c=${c.id}`)}
                    aria-current={c.id === activeId}
                    className={`flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${c.id === activeId ? "bg-sky-50" : ""}`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-amber-400">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{nameOf(c)}</span>
                      <span className="block truncate text-xs text-slate-500">{c.last_message_preview || t.emptyThread}</span>
                    </span>
                    {c.unread_user_count > 0 && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">{c.unread_user_count}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <section className={`min-w-0 flex-1 flex-col md:flex ${activeId ? "flex" : "hidden"}`}>
          {error && (
            <p role="alert" className="bg-rose-50 px-4 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}
          {activeId ? (
            <>
              <header className="flex items-center gap-2 border-b border-slate-200 px-3 py-3">
                <button type="button" onClick={() => router.replace("/tin-nhan")} aria-label={dict.multiChat.back} className="flex h-11 w-11 items-center justify-center md:hidden">
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h2 className="min-w-0 flex-1 truncate font-bold">{active ? nameOf(active) : ""}</h2>
                {active?.shop_slug && (
                  <Link href={`/shop/${active.shop_slug}`} className="text-sm font-medium text-sky-700 hover:underline">
                    {dict.storefrontSeller.viewShop}
                  </Link>
                )}
              </header>
              <MessageList messages={messages} hasMore={hasMore} onLoadOlder={loadOlder} onReply={setReplyTo} />
              <Composer
                key={activeId}
                replyLabel={replyTo ? replyTo.content || (replyTo.image_urls?.length ? t.imageMessage : `#${replyTo.order_code}`) : undefined}
                replyImages={replyTo?.image_urls}
                onCancelReply={() => setReplyTo(null)}
                onSend={send}
              />
            </>
          ) : (
            <p className="m-auto text-sm text-slate-500">{t.pickOne}</p>
          )}
        </section>
      </div>
    </main>
    </div>
  );
}
