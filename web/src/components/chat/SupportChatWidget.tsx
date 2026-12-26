"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { getApiUrl, SupportMessage, openStream } from "@/lib/api";
import { inboxApi } from "@/features/chat/chatApi";
import { toast } from "@/components/ui/ToastProvider";
import { useNotifications } from "@/features/notifications/useNotifications";

export default function SupportChatWidget() {
  const cdict = getDictionary("vi").supportChat;
  const router = useRouter();
  const pathname = usePathname();
  const onInbox = pathname === "/tin-nhan";
  const { user, fetchUser } = useAuth();
  const [unread, setUnread] = useState(0);
  const [overFooter, setOverFooter] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const refreshUnread = useCallback(() => {
    inboxApi
      .list()
      .then((res) => setUnread(res.conversations.reduce((sum, c) => sum + c.unread_user_count, 0)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    const openInbox = () => router.push("/tin-nhan");
    window.addEventListener("open-support-chat", openInbox);
    return () => window.removeEventListener("open-support-chat", openInbox);
  }, [router]);

  useEffect(() => {
    if (user) {
      refreshUnread();
      void useNotifications.getState().load(false);
    }
  }, [user?.id, onInbox, refreshUnread]);

  useEffect(() => {
    if (!user) return;
    return openStream(`${getApiUrl()}/chat/stream`, (event) => {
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

        if (data?.type === "notification") {
          void useNotifications.getState().load(true);
          return;
        }

        if (data?.type !== "message" || !data?.message) return;
        const msg = data.message as SupportMessage;
        if (msg.sender_role !== "ADMIN" && msg.sender_role !== "SELLER") return;
        refreshUnread();
        if (window.location.pathname === "/tin-nhan" && !document.hidden) return;
        const text = msg.content || getDictionary("vi").inbox.imageMessage;
        toast.info(`${cdict.newReplyToast}: ${text}`);
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification(cdict.newReplyToast, { body: text });
        }
      } catch {
        // Ignore malformed SSE event
      }
    });
  }, [user?.id, fetchUser, refreshUnread, cdict.newReplyToast]);

  // The dark button disappears into the dark footer, so it turns light while over it.
  useEffect(() => {
    const check = () => {
      const button = buttonRef.current?.getBoundingClientRect();
      const footer = document.querySelector("footer")?.getBoundingClientRect();
      const middle = button ? button.top + button.height / 2 : 0;
      setOverFooter(Boolean(button && footer && middle >= footer.top && middle <= footer.bottom));
    };
    check();
    // Content loading in later moves the footer without any scroll event.
    const observer = new ResizeObserver(check);
    observer.observe(document.body);
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [user, pathname]);

  if (!user || onInbox) return null;

  return (
    <div className="fixed bottom-24 right-5 z-40 md:bottom-5">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => router.push("/tin-nhan")}
        aria-label={cdict.buttonLabel}
        className={`relative flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-full border px-3 py-3 text-xs font-black shadow-md transition-colors duration-200 max-md:hidden md:px-4 ${
          overFooter ? "border-slate-300 bg-white text-slate-900 hover:bg-slate-100" : "border-transparent bg-slate-900 text-white hover:bg-slate-800"
        }`}
      >
        <MessageCircle className={`h-5 w-5 ${overFooter ? "text-sky-600" : "text-sky-400"}`} />
        <span className="hidden md:inline">{cdict.buttonLabel}</span>
        {unread > 0 && <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-black leading-none tabular-nums text-white">{unread}</span>}
      </button>
    </div>
  );
}
