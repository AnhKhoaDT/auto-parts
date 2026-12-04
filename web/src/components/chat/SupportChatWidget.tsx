"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircle, X, Send, Package, ArrowUpRight, Building2 } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { chatApi, SupportMessage } from "@/lib/api";

export default function SupportChatWidget() {
  const dict = getDictionary("vi");
  const cdict = dict.supportChat;
  const { user, fetchUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + " đ";

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const loadChat = async (markRead: boolean) => {
    if (!user) return;
    try {
      const res = await chatApi.getMyChat(markRead);
      setMessages(res.messages || []);
      setUnreadCount(markRead ? 0 : res.conversation?.unread_user_count || 0);
    } catch {
      // Ignore background fetch errors
    }
  };

  useEffect(() => {
    if (!user) return;
    loadChat(open);
    const intervalMs = open ? 5000 : 15000;
    const timer = setInterval(() => loadChat(open), intervalMs);
    return () => clearInterval(timer);
  }, [user?.id, open]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages.length]);

  if (!user) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await chatApi.sendMessage(text.trim());
      setMessages((prev) => [...prev, res.message]);
      setText("");
    } catch {
      setSendError(cdict.sendError);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open ? (
        <div className="w-[340px] sm:w-[380px] h-[500px] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-black tracking-tight truncate">{cdict.title}</h3>
                {user.role === "GARAGE" && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[9px] font-bold shrink-0">
                    <Building2 className="h-2.5 w-2.5" />
                    {cdict.partnerBadge}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-300 truncate mt-0.5">{cdict.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50">
            {messages.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 leading-relaxed shadow-xs">
                {cdict.emptyState}
              </div>
            ) : (
              messages.map((m) => {
                if (m.message_type === "ORDER_CARD" && m.order_snapshot) {
                  const snap = m.order_snapshot;
                  return (
                    <div key={m.id} className="flex justify-center">
                      <div className="w-full rounded-2xl border border-sky-200 bg-white p-3 shadow-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-black text-sky-700">
                            <Package className="h-3.5 w-3.5" />
                            {cdict.orderCardTitle} #{snap.order_code}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {snap.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                          <span className="text-slate-500">
                            {snap.items_count} {cdict.itemsUnit} • {snap.payment_method}
                          </span>
                          <span className="font-black text-slate-900 font-mono">
                            {formatVnd(snap.total_amount)}
                          </span>
                        </div>
                        <Link
                          href="/don-hang"
                          className="w-full mt-1 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition"
                        >
                          <span>{cdict.trackOrder}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  );
                }

                const isMe = m.sender_role === "USER";
                return (
                  <div key={m.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-3 py-2 text-xs shadow-xs ${
                        isMe
                          ? "bg-sky-600 text-white rounded-br-xs"
                          : "bg-white border border-slate-200 text-slate-800 rounded-bl-xs"
                      }`}
                    >
                      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                      <p
                        className={`text-[9px] mt-1 ${
                          isMe ? "text-sky-100 text-right" : "text-slate-400"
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

          {sendError && (
            <div className="px-3 py-1.5 bg-rose-50 text-rose-700 text-[11px] font-semibold border-t border-rose-100">
              {sendError}
            </div>
          )}

          {/* Input */}
          <form onSubmit={handleSend} className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={cdict.inputPlaceholder}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="min-h-[36px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{cdict.sendBtn}</span>
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="relative min-h-[48px] px-4 py-3 rounded-full bg-slate-900 hover:bg-slate-800 text-white shadow-xl flex items-center gap-2 text-xs font-black cursor-pointer transition"
        >
          <MessageCircle className="h-5 w-5 text-sky-400" />
          <span>{cdict.buttonLabel}</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
              {unreadCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
