"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

// Browsers only allow the permission prompt from a click, so it is offered as a button.
export default function EnableNotifications() {
  const t = getDictionary("vi").alerts;
  const [state, setState] = useState<NotificationPermission | "unsupported">("unsupported");

  useEffect(() => {
    if ("Notification" in window) setState(Notification.permission);
  }, []);

  if (state === "granted" || state === "unsupported") return null;
  if (state === "denied") return <span className="hidden text-slate-500 sm:inline">{t.blocked}</span>;
  return (
    <button
      type="button"
      onClick={() => Notification.requestPermission().then(setState)}
      className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-bold text-amber-900 hover:bg-amber-100"
    >
      <BellRing className="h-3.5 w-3.5" />
      <span className="max-sm:sr-only">{t.enable}</span>
    </button>
  );
}
