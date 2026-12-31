"use client";

import Link from "next/link";
import { Car, FileText, History, Package, User as UserIcon, Wrench } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { User } from "@/lib/api";

interface AccountSidebarProps {
  dict: ReturnType<typeof getDictionary>;
  user: User;
  roleLabel: string;
  active: string;
  showQuotes?: boolean;
}

// AccountSidebar is the shared left menu of the profile and purchase pages.
export default function AccountSidebar({ dict, user, roleLabel, active, showQuotes = false }: AccountSidebarProps) {
  const t = dict.hoSoPage;
  const links = [
    { key: "garage", label: t.tabGarage, icon: Car, href: "/ho-so?tab=garage" },
    { key: "profile", label: t.tabProfile, icon: UserIcon, href: "/ho-so?tab=profile" },
    { key: "orders", label: t.tabOrders, icon: Package, href: "/don-hang" },
    { key: "maintenance", label: t.tabMaintenance, icon: Wrench, href: "/ho-so?tab=maintenance" },
    ...(showQuotes ? [{ key: "quotes", label: t.tabQuotes, icon: FileText, href: "/ho-so?tab=quotes" }] : []),
    { key: "activity", label: dict.activity.tab, icon: History, href: "/ho-so?tab=activity" },
  ];

  return (
    <aside className="min-w-0">
      <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-navy text-base text-white">
          {user.full_name.slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p title={user.full_name} className="truncate text-sm font-bold text-slate-900">{user.full_name}</p>
          <p className="text-xs text-slate-500">{roleLabel}</p>
        </div>
      </div>
      <nav className="mt-2 flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-col">
        {links.map(({ key, label, icon: Icon, href }) => (
          <Link
            key={key}
            href={href}
            aria-current={active === key ? "page" : undefined}
            className={`flex min-h-[44px] shrink-0 items-center gap-2.5 px-2 text-sm lg:min-h-[38px] ${
              active === key ? "font-bold text-sky-700" : "text-slate-700 hover:text-sky-700"
            }`}
          >
            <Icon className="h-5 w-5 shrink-0 text-sky-600" strokeWidth={1.5} />
            {label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
