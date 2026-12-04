"use client";

import { useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  Search,
  Building2,
  Package,
  ArrowUpRight,
  RefreshCw,
  User,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  adminChatApi,
  SupportConversation,
  SupportMessage,
} from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";

interface ConversationsManagerProps {
  dict: ReturnType<typeof getDictionary>;
  onNavigateToOrder?: () => void;
}

export default function ConversationsManager({
  dict,
  onNavigateToOrder,
}: ConversationsManagerProps) {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "PARTNER" | "UNREAD">("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<SupportConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + " đ";

  const loadConversations = async (silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const res = await adminChatApi.listConversations({ filter, search });
      const list = res.conversations || [];
      setConversations(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(list[0].id);
      }
    } catch {
      if (!silent) toast.error(dict.chat.loadError);
    } finally {
      if (!silent) setLoadingList(false);
    }
  };

  const loadMessages = async (convId: string, silent = false) => {
    if (!silent) setLoadingMsgs(true);
    try {
      const res = await adminChatApi.getMessages(convId);
      setActiveConv(res.conversation);
      setMessages(res.messages || []);
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unread_admin_count: 0 } : c))
      );
    } catch {
      if (!silent) toast.error(dict.chat.loadError);
    } finally {
      if (!silent) setLoadingMsgs(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, [filter]);

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setActiveConv(null);
      setMessages([]);
    }
  }, [selectedId]);

  useEffect(() => {
    const timer = setInterval(() => {
      loadConversations(true);
      if (selectedId) {
        loadMessages(selectedId, true);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [selectedId, filter, search]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadConversations();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyText.trim() || sending) return;
    setSending(true);
    try {
      const res = await adminChatApi.sendMessage(selectedId, replyText.trim());
      setMessages((prev) => [...prev, res.message]);
      setReplyText("");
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
            if (selectedId) loadMessages(selectedId);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{dict.chat.refresh}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[680px]">
        {/* Left: Conversation List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden shadow-xs">
          <div className="p-3 border-b border-slate-100 space-y-2.5">
            <form onSubmit={handleSearchSubmit} className="flex gap-1.5">
              <div className="flex-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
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

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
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
                        <p className="text-[11px] text-slate-500 truncate font-mono">
                          {c.user_phone || c.user_email}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[10px] text-slate-400">
                          {new Date(c.last_message_at).toLocaleTimeString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {c.unread_admin_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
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
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden shadow-xs">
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
                    <p className="text-[11px] text-slate-500 font-mono">
                      {activeConv.user_email} {activeConv.user_phone ? `• ${activeConv.user_phone}` : ""}
                      {activeConv.partner_name ? ` • ${activeConv.partner_name}` : ""}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40">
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
                      return (
                        <div key={m.id} className="flex justify-center">
                          <div className="max-w-sm w-full rounded-2xl border border-sky-200 bg-white p-3.5 shadow-xs space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-sky-700">
                                <Package className="h-3.5 w-3.5" />
                                {dict.chat.orderCardTitle} #{snap.order_code}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {snap.status}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                              <span className="text-slate-500">
                                {snap.items_count} {dict.chat.itemsUnit} • {snap.payment_method}
                              </span>
                              <span className="font-black text-slate-900 font-mono">
                                {formatVnd(snap.total_amount)}
                              </span>
                            </div>
                            {onNavigateToOrder && (
                              <button
                                type="button"
                                onClick={onNavigateToOrder}
                                className="w-full mt-1 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition"
                              >
                                <span>{dict.chat.viewOrderBtn}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const isAdmin = m.sender_role === "ADMIN";
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                            isAdmin
                              ? "bg-sky-600 text-white rounded-br-xs"
                              : "bg-white border border-slate-200 text-slate-800 rounded-bl-xs"
                          }`}
                        >
                          <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                          <p
                            className={`text-[10px] mt-1 ${
                              isAdmin ? "text-sky-100 text-right" : "text-slate-400"
                            }`}
                          >
                            {new Date(m.created_at).toLocaleTimeString("vi-VN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={dict.chat.replyPlaceholder}
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sending}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition"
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
