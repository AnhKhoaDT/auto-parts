"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  MessageCircle,
  Package,
  RefreshCw,
  Send,
} from "lucide-react";
import { getApiUrl, openStream } from "@/lib/api";
import { AttachButton, MessageImages, PendingImage, useChatImage } from "@/features/chat/ChatImages";
import type { getDictionary } from "@/lib/i18n";
import {
  formatVnd,
  sellerPortalApi,
  type SellerConversation,
  type SellerMessage,
} from "./sellerPortalApi";

interface SellerChatTabProps {
  dict: ReturnType<typeof getDictionary>;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// SellerChatTab renders a two-pane realtime inbox for the authenticated seller.
export default function SellerChatTab({ dict }: SellerChatTabProps) {
  const sp = dict.sellerPortal;
  const t = sp.chat;

  const [conversations, setConversations] = useState<SellerConversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(false);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SellerMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(false);

  const activeIdRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const fetchConversations = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingList(true);
      setListError(false);
    }
    try {
      const res = await sellerPortalApi.listConversations();
      setConversations(res.conversations || []);
      setListError(false);
    } catch {
      if (!silent) setListError(true);
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, []);

  const fetchMessages = useCallback(async (convId: string) => {
    setLoadingMessages(true);
    setMessagesError(false);
    try {
      const res = await sellerPortalApi.getMessages(convId);
      if (activeIdRef.current !== convId) return;
      setMessages(res.messages || []);
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread_seller_count: 0 } : c))
      );
    } catch {
      if (activeIdRef.current === convId) setMessagesError(true);
    } finally {
      if (activeIdRef.current === convId) setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, activeId]);

  // Keep inbox and active thread synced via SSE without reconnecting on selection change.
  useEffect(() => {
    const url = `${getApiUrl()}/seller/chat/stream`;
    const close = openStream(url, (event) => {
      try {
        const data = JSON.parse(event.data) as {
          type?: string;
          message?: SellerMessage;
        };
        const incoming = data?.message;
        if (incoming && incoming.conversation_id === activeIdRef.current) {
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
        }
        fetchConversations(true);
      } catch {
        // Ignore malformed SSE payloads.
      }
    });
    return close;
  }, [fetchConversations]);

  const handleSelectConversation = (convId: string) => {
    setActiveId(convId);
    setSendError(false);
    setDraft("");
    fetchMessages(convId);
  };

  const image = useChatImage("/seller/chat/upload", activeId);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!activeId || (!content && !image.count) || sending) return;

    setSending(true);
    setSendError(false);
    try {
      const res = await sellerPortalApi.sendMessage(activeId, content, await image.upload());
      image.clear();
      const sent = res.message;
      setDraft("");
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeId
            ? {
                ...c,
                last_message_preview: sent.content,
                last_message_at: sent.created_at,
                unread_seller_count: 0,
              }
            : c
        )
      );
    } catch {
      setSendError(true);
    } finally {
      setSending(false);
    }
  };

  const activeConversation = conversations.find((c) => c.id === activeId) ?? null;

  if (loadingList) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-xl shadow-sm bg-white p-8 text-sm text-slate-600">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-600" />
        {sp.loading}
      </div>
    );
  }

  if (listError) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-white p-8 text-center">
        <AlertCircle className="h-6 w-6 text-rose-600" />
        <p className="text-sm font-medium text-slate-800">{sp.error}</p>
        <button
          type="button"
          onClick={() => fetchConversations()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-medium text-white transition hover:bg-sky-800 cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
          {sp.retry}
        </button>
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-xl shadow-sm bg-white p-8 text-center">
        <MessageCircle className="h-8 w-8 text-slate-300" />
        <p className="text-sm font-medium text-slate-600">{t.empty}</p>
      </div>
    );
  }

  return (
    <section
      aria-label={t.title}
      className="grid h-[calc(100dvh-6rem)] min-h-[480px] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-xl shadow-sm bg-white md:grid-cols-[300px_1fr]"
    >
      <aside
        className={`flex min-h-0 flex-col overflow-y-auto border-b border-slate-200 md:border-b-0 md:border-r ${
          activeId ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">{t.title}</h2>
          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            {conversations.length}
          </span>
        </div>

        <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {conversations.map((conv) => {
            const isSelected = conv.id === activeId;
            const customerName = conv.user_name || conv.user_email || conv.user_phone;
            const unread = conv.unread_seller_count || 0;
            return (
              <li key={conv.id}>
                <button
                  type="button"
                  onClick={() => handleSelectConversation(conv.id)}
                  className={`flex min-h-[68px] w-full flex-col gap-1 px-4 py-3 text-left transition cursor-pointer ${
                    isSelected
                      ? "border-l-4 border-l-sky-600 bg-sky-50 text-slate-900"
                      : "hover:bg-slate-50 text-slate-900"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{customerName}</span>
                    <span
                      className={`shrink-0 text-[11px] ${
                        isSelected ? "text-slate-500" : "text-slate-500"
                      }`}
                    >
                      {formatMessageTime(conv.last_message_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-xs ${
                        isSelected ? "text-slate-500" : "text-slate-500"
                      }`}
                    >
                      {conv.last_message_preview || t.emptyMessages}
                    </span>
                    {unread > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white">
                        {unread}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div
        className={`flex min-h-0 min-w-0 flex-col ${activeId ? "flex" : "hidden md:flex"}`}
      >
        {!activeId ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <MessageCircle className="h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">{t.selectConversation}</p>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
              <button
                type="button"
                onClick={() => setActiveId(null)}
                aria-label={t.back}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 md:hidden cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t.back}</span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">
                  {activeConversation?.user_name ||
                    activeConversation?.user_email ||
                    activeConversation?.user_phone}
                </p>
                {activeConversation?.user_phone && (
                  <p className="truncate text-xs text-slate-500">
                    {activeConversation.user_phone}
                  </p>
                )}
              </div>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
              {loadingMessages ? (
                <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-600" />
                  {sp.loading}
                </div>
              ) : messagesError ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                  <p className="text-sm text-rose-600">{sp.error}</p>
                  <button
                    type="button"
                    onClick={() => fetchMessages(activeId)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-medium text-white cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                    {sp.retry}
                  </button>
                </div>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  {t.emptyMessages}
                </div>
              ) : (
                messages.map((msg) => {
                  const isSeller = msg.sender_role === "SELLER";
                  const orderCode = msg.order_snapshot?.order_code || msg.order_code;
                  const isOrderCard = msg.message_type === "ORDER_CARD" && Boolean(orderCode);

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isSeller ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm shadow-xs sm:max-w-[75%] ${
                          isOrderCard
                            ? "border border-amber-300 bg-amber-50 text-slate-900"
                            : isSeller
                              ? "bg-sky-600 text-white"
                              : "border border-slate-200 bg-white text-slate-900"
                        }`}
                      >
                        {isOrderCard && (
                          <div className="mb-1.5 flex items-center justify-between gap-3 border-b border-amber-200 pb-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <Package className="h-3.5 w-3.5 text-amber-600" />
                              {t.orderCardLabel}
                            </span>
                            <span className="rounded bg-amber-500 px-2 py-0.5 font-mono text-xs font-bold text-slate-900">
                              #{orderCode}
                            </span>
                          </div>
                        )}
                        {isOrderCard && typeof msg.order_snapshot?.total_amount === "number" && (
                          <p className="mb-1 text-sm font-bold text-slate-900">
                            {formatVnd(msg.order_snapshot.total_amount)}
                          </p>
                        )}
                        <MessageImages urls={msg.image_urls} all={messages} />
                        {msg.content && (
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {msg.content}
                          </p>
                        )}
                        <p
                          className={`mt-1 text-right text-[10px] ${
                            isOrderCard
                              ? "text-slate-500"
                              : isSeller
                                ? "text-slate-400"
                                : "text-slate-400"
                          }`}
                        >
                          {formatMessageTime(msg.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="border-t border-slate-200 bg-white p-3"
            >
              {sendError && (
                <div
                  role="alert"
                  className="mb-2 flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.sendError}</span>
                </div>
              )}
              <PendingImage image={image} />
              <div className="flex items-center gap-2">
                <AttachButton image={image} />
                <input
                  onPaste={image.onPaste}
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t.placeholder}
                  aria-label={t.placeholder}
                  disabled={sending}
                  className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 outline-none transition focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-100"
                />
                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !image.count)}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-bold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="hidden sm:inline">{t.sending}</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">{t.send}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
