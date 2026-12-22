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
import { getApiUrl, type SupportMessage } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import { multiChatApi, type MultiConversation } from "@/lib/multiChatApi";

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))}đ`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// SellerChatTab renders a two-pane realtime inbox for approved sellers.
export default function SellerChatTab() {
  const t = getDictionary("vi").multiChat;

  const [conversations, setConversations] = useState<MultiConversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(false);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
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
      const res = await multiChatApi.listSellerConversations();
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
      const res = await multiChatApi.getSellerMessages(convId);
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
    const es = new EventSource(url, { withCredentials: true });
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as {
          type?: string;
          message?: SupportMessage;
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
    };
    return () => es.close();
  }, [fetchConversations]);

  const handleSelectConversation = (convId: string) => {
    setActiveId(convId);
    setSendError(false);
    setDraft("");
    fetchMessages(convId);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !activeId || sending) return;
    setSending(true);
    setSendError(false);
    try {
      const res = await multiChatApi.sendSellerMessage(activeId, content);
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

  const activeConversation = conversations.find((c) => c.id === activeId) || null;

  if (loadingList) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-500" />
        {t.loading}
      </div>
    );
  }

  if (listError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50 px-6 py-16 text-center">
        <AlertCircle className="h-8 w-8 text-red-600" />
        <p className="text-sm font-semibold text-red-800">{t.loadError}</p>
        <button
          type="button"
          onClick={() => fetchConversations()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <RefreshCw className="h-4 w-4" />
          {t.retry}
        </button>
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
        <MessageCircle className="mb-3 h-10 w-10 text-slate-400" />
        <p className="text-sm font-semibold text-slate-800">{t.emptySeller}</p>
      </div>
    );
  }

  return (
    <section
      aria-label={t.tabSeller}
      className="grid min-h-[540px] grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-[320px_1fr]"
    >
      <aside
        className={`flex-col border-b border-slate-200 md:flex md:border-b-0 md:border-r ${
          activeId ? "hidden" : "flex"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">{t.tabSeller}</h2>
          <span className="rounded bg-slate-900 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-400">
            {conversations.length}
          </span>
        </div>

        <ul className="max-h-[520px] flex-1 divide-y divide-slate-100 overflow-y-auto">
          {conversations.map((conv) => {
            const isSelected = conv.id === activeId;
            const customerName = conv.user_name || t.customerFallback;
            const unread = conv.unread_seller_count || 0;
            return (
              <li key={conv.id}>
                <button
                  type="button"
                  onClick={() => handleSelectConversation(conv.id)}
                  className={`flex min-h-[68px] w-full flex-col gap-1 border-l-4 px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 ${
                    isSelected
                      ? "border-l-amber-500 bg-slate-900 text-white"
                      : "border-l-transparent bg-white text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold">{customerName}</span>
                    <span
                      className={`shrink-0 text-xs tabular-nums ${
                        isSelected ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      {formatTime(conv.last_message_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-xs ${
                        isSelected ? "text-slate-300" : "text-slate-600"
                      }`}
                    >
                      {conv.last_message_preview || t.emptyMessages}
                    </span>
                    {unread > 0 && (
                      <span
                        title={t.unreadBadge.replace("{count}", String(unread))}
                        className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-950"
                      >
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
        className={`flex-col bg-slate-50/60 md:flex ${activeId ? "flex" : "hidden"}`}
      >
        {!activeId ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <MessageCircle className="mb-3 h-10 w-10 text-slate-300" />
            <p className="text-sm font-medium text-slate-500">
              {t.selectConversation}
            </p>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
              <button
                type="button"
                onClick={() => setActiveId(null)}
                aria-label={t.back}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 md:hidden"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">
                  {activeConversation?.user_name || t.customerFallback}
                </p>
                {activeConversation?.user_phone && (
                  <p className="truncate text-xs tabular-nums text-slate-500">
                    {activeConversation.user_phone}
                  </p>
                )}
              </div>
            </header>

            <div className="flex max-h-[440px] min-h-[320px] flex-1 flex-col gap-3 overflow-y-auto p-4">
              {loadingMessages ? (
                <div className="flex flex-1 items-center justify-center text-sm text-slate-600">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-500" />
                  {t.loading}
                </div>
              ) : messagesError ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
                  <p className="text-sm font-medium text-red-700">{t.loadError}</p>
                  <button
                    type="button"
                    onClick={() => fetchMessages(activeId)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    <RefreshCw className="h-4 w-4" />
                    {t.retry}
                  </button>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-1 items-center justify-center text-center text-sm text-slate-500">
                  {t.emptyMessages}
                </div>
              ) : (
                messages.map((msg) => {
                  const isCustomer = msg.sender_role === "USER";
                  const orderCode = msg.order_snapshot?.order_code || msg.order_code;
                  const isOrderCard = msg.message_type === "ORDER_CARD" && Boolean(orderCode);

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isCustomer ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-[82%] space-y-1.5 rounded-xl px-3.5 py-2.5 text-sm ${
                          isOrderCard
                            ? "border border-amber-300 bg-white text-slate-900 shadow-sm"
                            : isCustomer
                              ? "border border-slate-200 bg-white text-slate-900"
                              : "bg-slate-900 text-white"
                        }`}
                      >
                        {isOrderCard && (
                          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                <Package className="h-3.5 w-3.5 text-amber-600" />
                                {t.orderCardLabel}
                              </span>
                              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-amber-400">
                                #{orderCode}
                              </span>
                            </div>
                            {typeof msg.order_snapshot?.total_amount === "number" && (
                              <p className="text-base font-bold tabular-nums text-slate-900">
                                {formatVnd(msg.order_snapshot.total_amount)}
                              </p>
                            )}
                          </div>
                        )}

                        {msg.content && (
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {msg.content}
                          </p>
                        )}

                        <p
                          className={`text-[11px] tabular-nums ${
                            isOrderCard || isCustomer
                              ? "text-slate-500"
                              : "text-slate-300"
                          }`}
                        >
                          {formatTime(msg.created_at)}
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
              className="space-y-2 border-t border-slate-200 bg-white p-3"
            >
              {sendError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{t.sendError}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t.placeholder}
                  aria-label={t.placeholder}
                  disabled={sending}
                  className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40 disabled:bg-slate-100"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                      <span className="hidden sm:inline">{t.sending}</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 text-amber-400" />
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
