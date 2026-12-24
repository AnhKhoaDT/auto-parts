"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Package, Reply } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import type { SupportMessage } from "@/lib/api";
import Lightbox from "./Lightbox";
import Thumbs from "./Thumbs";

interface MessageListProps {
  messages: SupportMessage[];
  hasMore: boolean;
  onLoadOlder: () => void;
  onReply: (message: SupportMessage) => void;
}

const time = (iso: string) => new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

export default function MessageList({ messages, hasMore, onLoadOlder, onReply }: MessageListProps) {
  const dict = getDictionary("vi");
  const t = dict.inbox;
  const statuses = dict.supportChat.orderStatuses as Record<string, string>;
  const [viewing, setViewing] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const lastId = messages[messages.length - 1]?.id;

  // Follow new messages only; loading older ones must not jump to the bottom.
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lastId]);

  const images = messages.flatMap((m) => m.image_urls ?? []);
  const byId = new Map(messages.map((m) => [m.id, m]));

  return (
    <div ref={box} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
      {hasMore && (
        <button type="button" onClick={onLoadOlder} className="mx-auto block min-h-[36px] rounded-full border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600">
          {t.loadOlder}
        </button>
      )}
      {messages.length === 0 && <p className="py-8 text-center text-sm text-slate-500">{t.emptyThread}</p>}
      {messages.map((m) => {
        const order = m.message_type === "ORDER_CARD" ? m.order_snapshot : undefined;
        if (order) {
          return (
            <Link key={m.id} href="/don-hang" className="mx-auto flex max-w-sm items-center gap-3 rounded-xl border border-sky-200 bg-white p-3 text-sm">
              <Package className="h-5 w-5 shrink-0 text-sky-600" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">#{order.order_code}</span>
                <span className="text-xs text-slate-500">{statuses[order.status] ?? order.status}</span>
              </span>
              <span className="font-bold tabular-nums">{new Intl.NumberFormat("vi-VN").format(order.total_amount)}đ</span>
            </Link>
          );
        }
        const mine = m.sender_role === "USER";
        return (
          <div key={m.id} className={`group flex items-end gap-1.5 ${mine ? "flex-row-reverse" : ""}`}>
            <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-sky-600 text-white" : "border border-slate-200 bg-white"}`}>
              {m.reply_preview && (
                <div className={`mb-1 flex items-center gap-2 border-l-2 pl-2 text-xs ${mine ? "border-sky-200 text-sky-100" : "border-sky-600 text-slate-500"}`}>
                  <Thumbs urls={byId.get(m.reply_to_id ?? "")?.image_urls} />
                  <span className="truncate">{m.reply_preview}</span>
                </div>
              )}
              {!!m.image_urls?.length && (
                <div className={`mb-1 grid gap-1 ${m.image_urls.length > 1 ? "grid-cols-2" : ""}`}>
                  {m.image_urls.map((url) => (
                    <button key={url} type="button" onClick={() => setViewing(url)} aria-label={t.openImage} className="block">
                      <img src={url} alt="" loading="lazy" className={`rounded-lg object-cover ${m.image_urls!.length > 1 ? "h-32 w-32" : "h-60 w-60 max-w-full"}`} />
                    </button>
                  ))}
                </div>
              )}
              {m.content && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
              <p className={`mt-1 text-[11px] tabular-nums ${mine ? "text-right text-sky-100" : "text-slate-500"}`}>{time(m.created_at)}</p>
            </div>
            <button type="button" onClick={() => onReply(m)} aria-label={t.reply} title={t.reply} className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100">
              <Reply className="h-4 w-4" />
            </button>
          </div>
        );
      })}
      {viewing && <Lightbox images={images} start={viewing} onClose={() => setViewing("")} />}
    </div>
  );
}
