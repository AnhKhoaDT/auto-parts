"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useNotifications } from "./useNotifications";

export default function NotificationBell() {
  const t = getDictionary("vi").alerts;
  const { items, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const unread = items.filter((i) => !i.is_read).length;

  useEffect(() => {
    if ("Notification" in window) setPermission(Notification.permission);
  }, [open]);

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-label={t.title} aria-expanded={open} className="relative flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-600 transition">
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div style={{ width: "min(20rem, 85vw)" }} className="absolute right-0 top-12 z-50 overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
            <span className="text-sm font-bold text-slate-900">{t.title}</span>
            {unread > 0 && (
              <button type="button" onClick={markAllRead} className="text-xs font-medium text-sky-700">
                {t.markAll}
              </button>
            )}
          </div>
          {permission === "default" && (
            <button type="button" onClick={() => Notification.requestPermission().then(setPermission)} className="flex w-full items-center gap-2 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
              <BellRing className="h-3.5 w-3.5" />
              {t.enable}
            </button>
          )}
          {permission === "denied" && <p className="bg-slate-50 px-3 py-2 text-xs text-slate-500">{t.blocked}</p>}
          <ul className="max-h-80 overflow-y-auto">
            {items.length === 0 && <li className="px-3 py-6 text-center text-xs text-slate-500">{t.empty}</li>}
            {items.map((i) => (
              <li key={i.id}>
                <Link href={i.href} onClick={() => setOpen(false)} className={`block border-b border-slate-100 px-3 py-2 hover:bg-slate-50 ${i.is_read ? "" : "bg-sky-50"}`}>
                  <span className="block text-xs font-bold text-slate-900">{i.title}</span>
                  <span className="block text-xs text-slate-600">{i.message}</span>
                  <span className="block text-[11px] text-slate-400">{new Date(i.created_at).toLocaleString("vi-VN")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
