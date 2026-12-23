"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  MessageCircle,
  X,
  Send,
  Package,
  ArrowUpRight,
  Building2,
  Reply,
  Loader2,
  ArrowDown,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { chatApi, getApiUrl, SupportMessage } from "@/lib/api";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import { toast } from "@/components/ui/ToastProvider";
import ShopChatPanel from "./ShopChatPanel";

// Backend caps chat messages at 2000 characters.
const CHAT_MAX_CHARS = 2000;
export default function SupportChatWidget() {
  const dict = getDictionary("vi");
  const cdict = dict.supportChat;
  const { user, fetchUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"admin" | "shops">("admin");
  const [overFooter, setOverFooter] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [showNewMsgBtn, setShowNewMsgBtn] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<SupportMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  const isNearBottomRef = useRef(true);
  const scrollActionRef = useRef<
    | { type: "instant" }
    | { type: "smooth" }
    | { type: "preserve"; prevHeight: number; prevTop: number }
    | null
  >(null);

  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    const openFromNav = () => setOpen(true);
    window.addEventListener("open-support-chat", openFromNav);
    return () => window.removeEventListener("open-support-chat", openFromNav);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + " đ";

  const getReplyLabel = (m: SupportMessage) =>
    m.message_type === "ORDER_CARD" && m.order_snapshot
      ? `#${m.order_snapshot.order_code}`
      : m.content;

  useLayoutEffect(() => {
    if (!open) return;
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
  }, [messages, open]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const loadChat = async (markRead: boolean) => {
    if (!user) return;
    try {
      const res = await chatApi.getMyChat(markRead, { limit: 30 });
      if (markRead) {
        scrollActionRef.current = { type: "instant" };
      }
      setMessages(res.messages || []);
      setHasMore(Boolean(res.has_more));
      setUnreadCount(markRead ? 0 : res.conversation?.unread_user_count || 0);
    } catch {
      // Ignore background fetch errors
    }
  };

  const loadOlderMessages = async () => {
    if (!hasMore || loadingOlder || messages.length === 0) return;
    const oldest = messages[0];
    const el = listRef.current;
    const prevHeight = el?.scrollHeight || 0;
    const prevTop = el?.scrollTop || 0;

    setLoadingOlder(true);
    try {
      const res = await chatApi.getMyChat(true, { before: oldest.created_at, limit: 30 });
      const older = res.messages || [];
      if (older.length > 0) {
        scrollActionRef.current = { type: "preserve", prevHeight, prevTop };
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          return [...older.filter((m) => !existingIds.has(m.id)), ...prev];
        });
      }
      setHasMore(Boolean(res.has_more));
    } catch {
      // Ignore older load error
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    loadChat(open);
    if (open && typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, open]);

  // Realtime SSE stream for instant (<100ms) message & order-card updates
  useEffect(() => {
    if (!user) return;
    const es = new EventSource(`${getApiUrl()}/chat/stream`, { withCredentials: true });
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        // Broadcast RMA updates to any listener on the page (e.g. warranty tab).
        if (data?.type === "rma_update" && data?.rma_update) {
          window.dispatchEvent(new CustomEvent("rma_update", { detail: data.rma_update }));
          return;
        }
        // Refresh auth profile and notify immediately when admin approves/updates seller status.
        if (data?.type === "seller_update" && data?.seller_update) {
          toast.info(data.seller_update.message);
          fetchUser().catch(() => {});
          window.dispatchEvent(new CustomEvent("seller_update", { detail: data.seller_update }));
          return;
        }

        if (data?.type !== "message" || !data?.message) return;
        const msg = data.message as SupportMessage;

        if (openRef.current) {
          if (isNearBottomRef.current || msg.sender_role === "USER") {
            scrollActionRef.current = { type: "smooth" };
          } else {
            setShowNewMsgBtn(true);
          }
          if (msg.sender_role === "ADMIN") {
            chatApi.getMyChat(true, { limit: 30 }).catch(() => {});
          }
          setUnreadCount(0);
        } else if (msg.sender_role === "ADMIN") {
          setUnreadCount((prev) => prev + 1);
          toast.info(`${cdict.newReplyToast}: ${msg.content}`);
        }

        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );

        if (
          msg.sender_role === "ADMIN" &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted" &&
          (document.hidden || !openRef.current)
        ) {
          new Notification(cdict.newReplyToast, { body: msg.content });
        }
      } catch {
        // Ignore malformed SSE event
      }
    };
    return () => es.close();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) setShowNewMsgBtn(false);
    if (el.scrollTop < 24 && hasMore && !loadingOlder) {
      loadOlderMessages();
    }
  };

  useEffect(() => {
    if (open) return;
    const checkFooterOverlap = () => {
      const btn = toggleBtnRef.current;
      const footer = document.querySelector("footer");
      if (!btn || !footer) {
        setOverFooter(false);
        return;
      }
      const btnRect = btn.getBoundingClientRect();
      const footerRect = footer.getBoundingClientRect();
      const btnMidY = btnRect.top + btnRect.height / 2;
      setOverFooter(btnMidY >= footerRect.top && btnMidY <= footerRect.bottom);
    };
    checkFooterOverlap();
    window.addEventListener("scroll", checkFooterOverlap, { passive: true });
    window.addEventListener("resize", checkFooterOverlap);
    return () => {
      window.removeEventListener("scroll", checkFooterOverlap);
      window.removeEventListener("resize", checkFooterOverlap);
    };
  }, [open, user]);

  if (!user) return null;

  const showMultiChatTabs = FEATURE_FLAGS.multiPartyChat && Boolean(user);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await chatApi.sendMessage(text.trim(), undefined, replyTo?.id);
      scrollActionRef.current = { type: "smooth" };
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setText("");
      setReplyTo(null);
    } catch {
      setSendError(cdict.sendError);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`fixed bottom-24 md:bottom-5 right-5 ${open ? "z-[60]" : "z-40"}`}>
      {open ? (
        <div
          className={`${
            expanded
              ? "w-[calc(100vw-2.5rem)] sm:w-[680px] h-[min(780px,calc(100vh-3rem))]"
              : "w-[min(380px,calc(100vw-2.5rem))] h-[500px]"
          } bg-white rounded-xl border border-slate-200 shadow-lg flex flex-col overflow-hidden relative transition-[width,height] duration-200`}
        >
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
              <p className="text-[10px] text-slate-300 leading-snug mt-0.5">{cdict.subtitle}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer transition"
                aria-label={expanded ? cdict.collapseBtn : cdict.expandBtn}
                title={expanded ? cdict.collapseBtn : cdict.expandBtn}
              >
                {expanded ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setExpanded(false);
                }}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer transition"
                aria-label={cdict.closeBtn}
                title={cdict.closeBtn}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showMultiChatTabs && (
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("admin")}
                className={`min-h-[44px] px-2 text-xs font-bold cursor-pointer transition border-b-2 ${
                  activeTab === "admin"
                    ? "bg-white text-slate-900 border-amber-500"
                    : "bg-slate-50 text-slate-500 border-transparent hover:text-slate-800"
                }`}
              >
                {dict.multiChat.tabAdmin}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("shops")}
                className={`min-h-[44px] px-2 text-xs font-bold cursor-pointer transition border-b-2 ${
                  activeTab === "shops"
                    ? "bg-white text-slate-900 border-amber-500"
                    : "bg-slate-50 text-slate-500 border-transparent hover:text-slate-800"
                }`}
              >
                {dict.multiChat.tabShops}
              </button>
            </div>
          )}

          {showMultiChatTabs && activeTab === "shops" ? (
            <ShopChatPanel />
          ) : (
            <>
          {/* Messages */}
          <div
            ref={listRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50"
          >
            {hasMore && (
              <div className="flex justify-center pb-1">
                <button
                  type="button"
                  onClick={loadOlderMessages}
                  disabled={loadingOlder}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-[10px] font-semibold text-slate-600 cursor-pointer"
                >
                  {loadingOlder && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>{loadingOlder ? cdict.loadingOlder : cdict.loadOlder}</span>
                </button>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 leading-relaxed">
                {cdict.emptyState}
              </div>
            ) : (
              messages.map((m) => {
                if (m.message_type === "ORDER_CARD" && m.order_snapshot) {
                  const snap = m.order_snapshot;
                  const statusMap = cdict.orderStatuses as Record<string, string>;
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
                    <div key={m.id} className="flex justify-center">
                      <div className="w-full rounded-xl border border-sky-200 bg-white p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-black text-sky-700">
                            <Package className="h-3.5 w-3.5" />
                            {cdict.orderCardTitle} #{snap.order_code}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusStyle}`}>
                            {statusText}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                          <span className="text-slate-500 tabular-nums">
                            {snap.items_count} {cdict.itemsUnit} • {snap.payment_method}
                          </span>
                          <span className="font-black text-slate-900 font-mono tabular-nums">
                            {formatVnd(snap.total_amount)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <Link
                            href="/don-hang"
                            className="flex-1 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition"
                          >
                            <span>{cdict.trackOrder}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setReplyTo(m)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            <Reply className="h-3 w-3" />
                            <span>{cdict.replyAction}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                const isMe = m.sender_role === "USER";
                return (
                  <div
                    key={m.id}
                    className={`group flex items-end gap-1 ${isMe ? "justify-end" : "justify-start"}`}
                  >
                    {isMe && (
                      <button
                        type="button"
                        onClick={() => setReplyTo(m)}
                        title={cdict.replyAction}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                      >
                        <Reply className="h-3 w-3" />
                      </button>
                    )}
                    <div
                      className={`max-w-[80%] rounded-xl px-3 py-2 text-xs ${
                        isMe
                          ? "bg-sky-600 text-white rounded-br-xs"
                          : "bg-white border border-slate-200 text-slate-800 rounded-bl-xs"
                      }`}
                    >
                      {m.reply_preview && (
                        <div
                          className={`mb-1 px-2 py-0.5 rounded border-l-2 text-[10px] truncate ${
                            isMe
                              ? "bg-sky-700/60 border-sky-200 text-sky-100"
                              : "bg-slate-50 border-sky-600 text-slate-500"
                          }`}
                        >
                          {m.reply_preview}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                      <p
                        className={`text-[9px] mt-1 tabular-nums ${
                          isMe ? "text-sky-100 text-right" : "text-slate-500"
                        }`}
                      >
                        {new Date(m.created_at).toLocaleTimeString("vi-VN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => setReplyTo(m)}
                        title={cdict.replyAction}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-500 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                      >
                        <Reply className="h-3 w-3" />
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
                if (listRef.current) {
                  listRef.current.scrollTop = listRef.current.scrollHeight;
                }
                setShowNewMsgBtn(false);
              }}
              className="absolute bottom-14 right-4 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-bold shadow-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowDown className="h-3 w-3" />
              <span>{cdict.newMessagesBtn}</span>
            </button>
          )}

          {replyTo && (
            <div className="px-3 py-1.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0 flex items-center gap-1.5">
                <Reply className="h-3 w-3 text-sky-600 shrink-0" />
                <span className="font-semibold text-slate-700 shrink-0">{cdict.replyingTo}:</span>
                <span className="text-slate-500 truncate">{getReplyLabel(replyTo)}</span>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label={cdict.cancelReply}
                className="p-0.5 text-slate-500 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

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
              maxLength={CHAT_MAX_CHARS}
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
            </>
          )}
        </div>
      ) : (
        <button
          ref={toggleBtnRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={cdict.buttonLabel}
          className={`relative max-md:hidden min-h-[48px] min-w-[48px] justify-center px-3 md:px-4 py-3 rounded-full shadow-md flex items-center gap-2 text-xs font-black cursor-pointer transition-colors duration-200 ${
            overFooter
              ? "bg-white hover:bg-slate-100 text-slate-900 border border-slate-300"
              : "bg-slate-900 hover:bg-slate-800 text-white border border-transparent"
          }`}
        >
          <MessageCircle
            className={`h-5 w-5 transition-colors duration-200 ${
              overFooter ? "text-sky-600" : "text-sky-400"
            }`}
          />
          <span className="hidden md:inline">{cdict.buttonLabel}</span>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
