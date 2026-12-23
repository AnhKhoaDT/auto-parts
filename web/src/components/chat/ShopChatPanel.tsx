"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Package, Send, Store } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl, type SupportMessage } from "@/lib/api";
import { multiChatApi, type MultiConversation } from "@/lib/multiChatApi";

// Backend caps chat messages at 2000 characters.
const CHAT_MAX_CHARS = 2000;

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)}đ`;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ShopChatPanel() {
  const mdict = getDictionary("vi").multiChat;
  const [conversations, setConversations] = useState<MultiConversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedConv, setSelectedConv] = useState<MultiConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const activeConvRef = useRef<MultiConversation | null>(null);

  useEffect(() => {
    activeConvRef.current = selectedConv;
  }, [selectedConv]);

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingList(true);
      setListError(null);
    }
    try {
      const res = await multiChatApi.listUserConversations();
      const sellerConvs = (res.conversations || []).filter(
        (c) => c.conversation_type === "SELLER"
      );
      setConversations(sellerConvs);
    } catch {
      if (!silent) setListError(mdict.loadError);
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [mdict.loadError]);

  const loadMessages = useCallback(
    async (convId: string) => {
      setLoadingMessages(true);
      setMessagesError(null);
      try {
        const res = await multiChatApi.getUserMessages(convId);
        setMessages(res.messages || []);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unread_user_count: 0 } : c))
        );
      } catch {
        setMessagesError(mdict.loadError);
      } finally {
        setLoadingMessages(false);
      }
    },
    [mdict.loadError]
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  // Subscribe to live updates so seller replies appear without reopening.
  useEffect(() => {
    const es = new EventSource(`${getApiUrl()}/chat/stream`, {
      withCredentials: true,
    });
    es.onmessage = (event) => {
      try {
        const evt = JSON.parse(event.data) as {
          type?: string;
          conversation?: MultiConversation;
          message?: SupportMessage;
        };
        if (
          evt?.type !== "message" ||
          evt.conversation?.conversation_type !== "SELLER"
        ) {
          return;
        }
        void loadConversations(true);
        const incoming = evt.message;
        if (incoming && evt.conversation.id === activeConvRef.current?.id) {
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
        }
      } catch {
        // Ignore malformed SSE payloads.
      }
    };
    return () => es.close();
  }, [loadConversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, selectedConv?.id]);

  const handleSelectConv = (conv: MultiConversation) => {
    setSelectedConv(conv);
    setMessages([]);
    setDraft("");
    setSendError(null);
    void loadMessages(conv.id);
  };

  const handleBack = () => {
    setSelectedConv(null);
    setMessages([]);
    setMessagesError(null);
    setSendError(null);
    void loadConversations();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || sending || !selectedConv) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await multiChatApi.sendUserMessage(selectedConv.id, content);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedConv.id
            ? {
                ...c,
                last_message_preview: res.message.content,
                last_message_at: res.message.created_at,
              }
            : c
        )
      );
      setDraft("");
    } catch {
      setSendError(mdict.sendError);
    } finally {
      setSending(false);
    }
  };

  if (!selectedConv) {
    return (
      <div className="flex-1 overflow-y-auto bg-slate-50 p-3 space-y-2">
        {loadingList ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
            <span>{mdict.loading}</span>
          </div>
        ) : listError ? (
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-center space-y-3">
            <p className="text-xs text-rose-700 font-semibold">{listError}</p>
            <button
              type="button"
              onClick={() => void loadConversations()}
              className="min-h-[44px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
            >
              {mdict.retry}
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-5 text-center space-y-2">
            <Store className="h-6 w-6 text-slate-400 mx-auto" />
            <p className="text-xs font-bold text-slate-800">{mdict.emptyShops}</p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {mdict.emptyShopsHint}
            </p>
          </div>
        ) : (
          conversations.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => handleSelectConv(conv)}
              className="w-full min-h-[44px] text-left bg-white hover:bg-slate-100 border border-slate-200 rounded-xl p-3 flex items-start gap-2.5 cursor-pointer transition"
            >
              <div className="h-9 w-9 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
                <Store className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {conv.shop_name || mdict.shopFallback}
                  </span>
                  <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                    {formatMessageTime(conv.last_message_at)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <p className="text-[11px] text-slate-500 truncate">
                    {conv.last_message_preview || mdict.emptyMessages}
                  </p>
                  {conv.unread_user_count > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-900 text-[10px] font-black leading-none tabular-nums shrink-0">
                      {mdict.unreadBadge.replace(
                        "{count}",
                        String(conv.unread_user_count)
                      )}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50">
      <div className="px-2 py-1.5 bg-white border-b border-slate-200 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleBack}
          aria-label={mdict.back}
          className="min-h-[44px] px-2 rounded-lg text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 text-xs font-bold cursor-pointer transition shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{mdict.back}</span>
        </button>
        <div className="min-w-0 flex items-center gap-1.5">
          <Store className="h-3.5 w-3.5 text-amber-600 shrink-0" />
          <span className="text-xs font-black text-slate-900 truncate">
            {selectedConv.shop_name || mdict.shopFallback}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {loadingMessages ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
            <span>{mdict.loading}</span>
          </div>
        ) : messagesError ? (
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-center space-y-3">
            <p className="text-xs text-rose-700 font-semibold">{messagesError}</p>
            <button
              type="button"
              onClick={() => void loadMessages(selectedConv.id)}
              className="min-h-[44px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
            >
              {mdict.retry}
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 leading-relaxed">
            {mdict.emptyMessages}
          </div>
        ) : (
          messages.map((m) => {
            if (m.message_type === "ORDER_CARD" && m.order_snapshot) {
              const snap = m.order_snapshot;
              return (
                <div key={m.id} className="flex justify-center">
                  <div className="w-full rounded-xl border border-amber-300 bg-white p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-black text-slate-900">
                        <Package className="h-3.5 w-3.5 text-amber-600" />
                        <span>{mdict.orderCardLabel}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-300 text-slate-900 font-mono text-[10px] font-bold">
                        #{snap.order_code}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                      <span className="text-slate-500 font-mono tabular-nums">
                        {formatMessageTime(m.created_at)}
                      </span>
                      <span className="font-black text-slate-900 font-mono tabular-nums">
                        {formatVnd(snap.total_amount)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }

            const isMe = m.sender_role === "USER";
            return (
              <div
                key={m.id}
                className={`flex ${isMe ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] rounded-xl px-3 py-2 text-xs ${
                    isMe
                      ? "bg-slate-900 text-white rounded-br-xs"
                      : "bg-white border border-slate-200 text-slate-800 rounded-bl-xs"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words leading-relaxed">
                    {m.content}
                  </p>
                  <p
                    className={`text-[9px] mt-1 tabular-nums ${
                      isMe ? "text-slate-300 text-right" : "text-slate-500"
                    }`}
                  >
                    {formatMessageTime(m.created_at)}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {sendError && (
        <div className="px-3 py-1.5 bg-rose-50 text-rose-700 text-[11px] font-semibold border-t border-rose-100">
          {sendError}
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="p-2 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={draft}
          maxLength={CHAT_MAX_CHARS}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={mdict.placeholder}
          className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{sending ? mdict.sending : mdict.send}</span>
        </button>
      </form>
    </div>
  );
}
