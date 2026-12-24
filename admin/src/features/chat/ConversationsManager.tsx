"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  Search,
  Building2,
  Package,
  ArrowUpRight,
  RefreshCw,
  User,
  Reply,
  X,
  Loader2,
  ArrowDown,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  adminChatApi,
  getApiUrl,
  SupportConversation,
  SupportMessage,
  openStream,
} from "@/lib/api";
import { AttachButton, MessageImages, PendingImage, Thumbs, useChatImage } from "@/features/chat/ChatImages";
import { toast } from "@/components/ui/ToastProvider";

interface ConversationsManagerProps {
  dict: ReturnType<typeof getDictionary>;
  onNavigateToOrder?: () => void;
  onUnreadChange?: () => void;
}

interface CachedThread {
  messages: SupportMessage[];
  hasMore: boolean;
}

export default function ConversationsManager({
  dict,
  onNavigateToOrder,
  onUnreadChange,
}: ConversationsManagerProps) {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "PARTNER" | "UNREAD">("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<SupportConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [showNewMsgBtn, setShowNewMsgBtn] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyTo, setReplyTo] = useState<SupportMessage | null>(null);
  const [sending, setSending] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  const cacheRef = useRef<Record<string, CachedThread>>({});
  const conversationsRef = useRef<SupportConversation[]>(conversations);
  const isNearBottomRef = useRef(true);
  const scrollActionRef = useRef<
    | { type: "instant" }
    | { type: "smooth" }
    | { type: "preserve"; prevHeight: number; prevTop: number }
    | null
  >(null);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  const getReplyLabel = (m: SupportMessage) =>
    m.message_type === "ORDER_CARD" && m.order_snapshot
      ? `#${m.order_snapshot.order_code}`
      : m.content || "📷";

  const scrollToBottomInstant = () => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  useLayoutEffect(() => {
    const action = scrollActionRef.current;
    const el = listRef.current;
    if (!action || !el) return;
    scrollActionRef.current = null;

    if (action.type === "instant") {
      el.scrollTop = el.scrollHeight;
      isNearBottomRef.current = true;
      setShowNewMsgBtn(false);
    } else if (action.type === "smooth") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      isNearBottomRef.current = true;
      setShowNewMsgBtn(false);
    } else if (action.type === "preserve") {
      el.scrollTop = el.scrollHeight - action.prevHeight + action.prevTop;
    }
  }, [messages]);

  const loadConversations = async (silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const res = await adminChatApi.listConversations({ filter, search });
      const list = res.conversations || [];
      setConversations(list);
      if (!selectedIdRef.current && list.length > 0) {
        setSelectedId(list[0].id);
      }
    } catch {
      if (!silent) toast.error(dict.chat.loadError);
    } finally {
      if (!silent) setLoadingList(false);
    }
  };

  const loadMessages = async (convId: string, forceRefresh = false) => {
    const cached = cacheRef.current[convId];
    const convFromList = conversationsRef.current.find((c) => c.id === convId) || null;

    if (cached && !forceRefresh) {
      scrollActionRef.current = { type: "instant" };
      setMessages(cached.messages);
      setHasMore(cached.hasMore);
      if (convFromList) setActiveConv(convFromList);
      if (!convFromList || convFromList.unread_admin_count === 0) {
        return;
      }
      try {
        const res = await adminChatApi.getMessages(convId, { limit: 30 });
        const fresh = res.messages || [];
        cacheRef.current[convId] = { messages: fresh, hasMore: Boolean(res.has_more) };
        if (selectedIdRef.current === convId) {
          scrollActionRef.current = { type: "instant" };
          setActiveConv(res.conversation);
          setMessages(fresh);
          setHasMore(Boolean(res.has_more));
        }
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unread_admin_count: 0 } : c))
        );
        onUnreadChange?.();
      } catch {
        // Ignore silent sync errors
      }
      return;
    }

    if (!cached) setLoadingMsgs(true);
    try {
      const res = await adminChatApi.getMessages(convId, { limit: 30 });
      const list = res.messages || [];
      const more = Boolean(res.has_more);
      cacheRef.current[convId] = { messages: list, hasMore: more };
      if (selectedIdRef.current === convId) {
        scrollActionRef.current = { type: "instant" };
        setActiveConv(res.conversation);
        setMessages(list);
        setHasMore(more);
      }
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread_admin_count: 0 } : c))
      );
      onUnreadChange?.();
    } catch {
      if (!cached) toast.error(dict.chat.loadError);
    } finally {
      setLoadingMsgs(false);
    }
  };

  const loadOlderMessages = async () => {
    if (!selectedId || !hasMore || loadingOlder || messages.length === 0) return;
    const oldest = messages[0];
    const el = listRef.current;
    const prevHeight = el?.scrollHeight || 0;
    const prevTop = el?.scrollTop || 0;

    setLoadingOlder(true);
    try {
      const res = await adminChatApi.getMessages(selectedId, {
        before: oldest.created_at,
        limit: 30,
      });
      const older = res.messages || [];
      const more = Boolean(res.has_more);
      if (older.length > 0) {
        scrollActionRef.current = { type: "preserve", prevHeight, prevTop };
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const merged = [...older.filter((m) => !existingIds.has(m.id)), ...prev];
          cacheRef.current[selectedId] = { messages: merged, hasMore: more };
          return merged;
        });
      }
      setHasMore(more);
    } catch {
      toast.error(dict.chat.loadError);
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => loadConversations(), search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [filter, search]);

  useEffect(() => {
    setReplyTo(null);
    setShowNewMsgBtn(false);
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setActiveConv(null);
      setMessages([]);
      setHasMore(false);
    }
  }, [selectedId]);

  useEffect(() => {
    const close = openStream(`${getApiUrl()}/admin/chat/stream`, (event) => {
      try {
        const data = JSON.parse(event.data);

        // Broadcast RMA updates to warranty manager via custom event.
        if (data?.type === "rma_update" && data?.rma_update) {
          window.dispatchEvent(new CustomEvent("admin_rma_update", { detail: data.rma_update }));
          return;
        }

        if (data?.type !== "message" || !data?.message) return;
        const msg = data.message as SupportMessage;
        const conv = data.conversation as SupportConversation | undefined;

        if (conv) {
          setConversations((prev) => {
            const nextConv: SupportConversation =
              conv.id === selectedIdRef.current ? { ...conv, unread_admin_count: 0 } : conv;
            const others = prev.filter((c) => c.id !== conv.id);
            return [nextConv, ...others];
          });
        }

        const cached = cacheRef.current[msg.conversation_id];
        if (cached && !cached.messages.some((m) => m.id === msg.id)) {
          cacheRef.current[msg.conversation_id] = {
            ...cached,
            messages: [...cached.messages, msg],
          };
        }

        if (msg.conversation_id === selectedIdRef.current) {
          if (isNearBottomRef.current || msg.sender_role === "ADMIN") {
            scrollActionRef.current = { type: "smooth" };
          } else {
            setShowNewMsgBtn(true);
          }
          setMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
          );
          if (msg.sender_role !== "ADMIN") {
            adminChatApi
              .getMessages(msg.conversation_id, { limit: 30 })
              .then(() => onUnreadChange?.())
              .catch(() => {});
          }
        }
      } catch {
        // Ignore malformed SSE event
      }
    });
    return close;
  }, []);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowNewMsgBtn(false);
    }
    if (el.scrollTop < 24 && hasMore && !loadingOlder && !loadingMsgs) {
      loadOlderMessages();
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadConversations();
  };

  const image = useChatImage("/admin/chat/upload", selectedId);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || (!replyText.trim() && !image.count) || sending) return;
    setSending(true);
    try {
      const res = await adminChatApi.sendMessage(
        selectedId,
        replyText.trim(),
        replyTo?.id,
        await image.upload()
      );
      image.clear();
      const cached = cacheRef.current[selectedId];
      if (cached && !cached.messages.some((m) => m.id === res.message.id)) {
        cacheRef.current[selectedId] = {
          ...cached,
          messages: [...cached.messages, res.message],
        };
      }
      scrollActionRef.current = { type: "smooth" };
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setReplyText("");
      setReplyTo(null);
      loadConversations(true);
    } catch {
      toast.error(dict.chat.sendError);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <MessageCircle className="h-6 w-6 text-sky-600" />
            <span>{dict.chat.title}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{dict.chat.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            loadConversations();
            if (selectedId) loadMessages(selectedId, true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{dict.chat.refresh}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[680px]">
        {/* Left: Conversation List */}
        <div className="lg:col-span-4 bg-white rounded-lg border border-slate-200 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-100 space-y-2.5">
            <form onSubmit={handleSearchSubmit} className="flex gap-1.5">
              <div className="flex-1 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={dict.chat.searchPlaceholder}
                  className="w-full bg-transparent text-xs outline-none"
                />
              </div>
            </form>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-bold">
              {(["ALL", "PARTNER", "UNREAD"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`flex-1 py-1.5 rounded-lg transition cursor-pointer ${
                    filter === f
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {f === "ALL"
                    ? dict.chat.filterAll
                    : f === "PARTNER"
                    ? dict.chat.filterPartners
                    : dict.chat.filterUnread}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loadingList ? (
              <div className="p-8 text-center text-xs text-slate-400">
                {dict.auth.loading}
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                {dict.chat.emptyList}
              </div>
            ) : (
              conversations.map((c) => {
                const isSelected = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-3.5 transition cursor-pointer hover:bg-slate-50 ${
                      isSelected ? "bg-sky-50/70 border-l-4 border-l-sky-600" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {c.user_name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate font-mono tabular-nums">
                          {c.user_phone || c.user_email}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {new Date(c.last_message_at).toLocaleTimeString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {c.unread_admin_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none tabular-nums">
                            {c.unread_admin_count}
                          </span>
                        )}
                      </div>
                    </div>

                    {c.partner_code && (
                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-extrabold">
                          <Building2 className="h-3 w-3" />
                          {dict.chat.partnerBadge}: {c.partner_code}
                        </span>
                        {c.partner_tier && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                            {c.partner_tier}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="mt-1.5 text-[11px] text-slate-600 truncate">
                      {c.last_message_preview || dict.chat.noMessagesYet}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Chat Thread */}
        <div className="lg:col-span-8 bg-white rounded-lg border border-slate-200 flex flex-col overflow-hidden relative">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center">
              <MessageCircle className="h-10 w-10 text-slate-300 mb-2" />
              <p className="text-xs font-medium">{dict.chat.selectPrompt}</p>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
                    {activeConv.partner_code ? (
                      <Building2 className="h-4 w-4" />
                    ) : (
                      <User className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-black text-slate-900">
                        {activeConv.user_name}
                      </h3>
                      {activeConv.partner_code && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black">
                          {dict.chat.partnerAttention} • {activeConv.partner_code} ({activeConv.partner_tier})
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {activeConv.user_email} {activeConv.user_phone ? `• ${activeConv.user_phone}` : ""}
                      {activeConv.partner_name ? ` • ${activeConv.partner_name}` : ""}
                    </p>
                  </div>
                </div>
              </div>

              <div
                ref={listRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40"
              >
                {hasMore && (
                  <div className="flex justify-center pb-1">
                    <button
                      type="button"
                      onClick={loadOlderMessages}
                      disabled={loadingOlder}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-600 cursor-pointer"
                    >
                      {loadingOlder && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>{loadingOlder ? dict.chat.loadingOlder : dict.chat.loadOlder}</span>
                    </button>
                  </div>
                )}

                {loadingMsgs ? (
                  <div className="text-center text-xs text-slate-400 py-8">
                    {dict.auth.loading}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-8">
                    {dict.chat.noMessagesYet}
                  </div>
                ) : (
                  messages.map((m) => {
                    if (m.message_type === "ORDER_CARD" && m.order_snapshot) {
                      const snap = m.order_snapshot;
                      const statusMap = dict.chat.orderStatuses as Record<string, string>;
                      const statusText = statusMap[snap.status] ?? snap.status;
                      const statusStyle =
                        snap.status === "DA_HUY"
                          ? "bg-rose-50 text-rose-700"
                          : snap.status === "HOAN_THANH"
                          ? "bg-emerald-50 text-emerald-700"
                          : snap.status === "CHO_THANH_TOAN"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-sky-50 text-sky-700";
                      return (
                        <div key={m.id} className="flex flex-col items-center gap-1">
                          <div className="max-w-sm w-full rounded-lg border border-sky-200 bg-white p-3.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-sky-700">
                                <Package className="h-3.5 w-3.5" />
                                {dict.chat.orderCardTitle} #{snap.order_code}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusStyle}`}>
                                {statusText}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                              <span className="text-slate-500 tabular-nums">
                                {snap.items_count} {dict.chat.itemsUnit} • {snap.payment_method}
                              </span>
                              <span className="font-black text-slate-900 font-mono tabular-nums">
                                {formatVnd(snap.total_amount)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                              {onNavigateToOrder && (
                                <button
                                  type="button"
                                  onClick={onNavigateToOrder}
                                  className="flex-1 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition"
                                >
                                  <span>{dict.chat.viewOrderBtn}</span>
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setReplyTo(m)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                              >
                                <Reply className="h-3 w-3" />
                                <span>{dict.chat.replyAction}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const isAdmin = m.sender_role === "ADMIN";
                    return (
                      <div
                        key={m.id}
                        className={`group flex items-end gap-1.5 ${isAdmin ? "justify-end" : "justify-start"}`}
                      >
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setReplyTo(m)}
                            title={dict.chat.replyAction}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <div
                          className={`max-w-[75%] min-w-0 rounded-lg px-3.5 py-2.5 text-xs ${
                            isAdmin
                              ? "bg-sky-600 text-white rounded-br-xs"
                              : "bg-white border border-slate-200 text-slate-800 rounded-bl-xs"
                          }`}
                        >
                          {m.reply_preview && (
                            <div
                              className={`mb-1.5 px-2.5 py-1 rounded-lg border-l-2 text-[11px] truncate ${
                                isAdmin
                                  ? "bg-sky-700/60 border-sky-200 text-sky-100"
                                  : "bg-slate-50 border-sky-600 text-slate-500"
                              }`}
                            >
                              <Thumbs urls={messages.find((q) => q.id === m.reply_to_id)?.image_urls} />
                              {m.reply_preview}
                            </div>
                          )}
                          <MessageImages urls={m.image_urls} all={messages} />
                          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">{m.content}</p>
                          <p
                            className={`text-[10px] mt-1 tabular-nums ${
                              isAdmin ? "text-sky-100 text-right" : "text-slate-400"
                            }`}
                          >
                            {new Date(m.created_at).toLocaleTimeString("vi-VN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        {!isAdmin && (
                          <button
                            type="button"
                            onClick={() => setReplyTo(m)}
                            title={dict.chat.replyAction}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {showNewMsgBtn && (
                <button
                  type="button"
                  onClick={() => {
                    scrollToBottomInstant();
                    setShowNewMsgBtn(false);
                  }}
                  className="absolute bottom-16 right-6 px-3 py-1.5 rounded-full bg-slate-900 text-white text-[11px] font-bold shadow-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="h-3 w-3" />
                  <span>{dict.chat.newMessagesBtn}</span>
                </button>
              )}

              {replyTo && (
                <div className="px-3.5 py-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex items-center gap-2">
                    <Reply className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                    <span className="font-semibold text-slate-700 shrink-0">
                      {dict.chat.replyingTo}:
                    </span>
                    <Thumbs urls={replyTo.image_urls} />
                    <span className="text-slate-500 truncate">{getReplyLabel(replyTo)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label={dict.chat.cancelReply}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <PendingImage image={image} />

              <form
                onSubmit={handleSend}
                className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
              >
                <AttachButton image={image} />
                <input
                  type="text"
                  onPaste={image.onPaste}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={dict.chat.replyPlaceholder}
                  className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  disabled={(!replyText.trim() && !image.count) || sending}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{dict.chat.sendBtn}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
