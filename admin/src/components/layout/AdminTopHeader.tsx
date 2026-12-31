"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ExternalLink,
  Bell,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AdminTab } from "@/components/layout/AdminSidebar";
import type { AdminOrder } from "@/features/orders/PackingSlipModal";
import type { InventoryPart } from "@/features/fitment/FitmentMatrixTable";
import EnableNotifications from "@/features/notifications/EnableNotifications";
import AdminUniversalSearch from "@/features/search/AdminUniversalSearch";

interface AdminTopHeaderProps {
  dict: ReturnType<typeof getDictionary>;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
  pendingOrdersCount: number;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  orders?: AdminOrder[];
  parts?: InventoryPart[];
  onNavigateTab?: (tab: AdminTab, subTab?: string) => void;
  onSelectOrder?: (order: AdminOrder) => void;
}

// AdminTopHeader renders quick search, notifications and the sidebar toggle.
export default function AdminTopHeader({
  dict,
  isCollapsed,
  onToggleCollapse,
  onOpenMobile,
  pendingOrdersCount,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  orders = [],
  parts = [],
  onNavigateTab,
  onSelectOrder,
}: AdminTopHeaderProps) {
  const [storefrontUrl, setStorefrontUrl] = useState<string>("http://localhost:3000");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setStorefrontUrl(`http://${window.location.hostname}:3000`);
    }
  }, []);

  return (
    <header className="h-14 bg-white shadow-sm px-4 sm:px-6 flex items-center justify-between shrink-0 sticky top-0 z-20">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 lg:hidden transition"
          title={dict.topbar.openMenu}
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
          title={isCollapsed ? dict.sidebar.expand : dict.sidebar.collapse}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-5 w-5 text-sky-700" />
          ) : (
            <PanelLeftClose className="h-5 w-5 text-slate-600" />
          )}
        </button>

      </div>

      <div className="hidden md:flex items-center flex-1 max-w-xl mx-2 relative">
        <AdminUniversalSearch
          dict={dict}
          orders={orders}
          parts={parts}
          onNavigateTab={onNavigateTab || (() => {})}
          onSelectOrder={onSelectOrder}
        />
      </div>

      <div className="flex items-center gap-3 text-xs">
        <EnableNotifications />

        <div className="relative">
          <button
            type="button"
            onClick={onOpenNotifications}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition relative cursor-pointer"
            title={dict.nav.notifications}
          >
            <Bell className="h-4 w-4" />
            {(unreadNotificationsCount > 0 || pendingOrdersCount > 0) && (
              <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-rose-600 text-[10px] text-white flex items-center justify-center">
                {unreadNotificationsCount > 0 ? unreadNotificationsCount : pendingOrdersCount}
              </span>
            )}
          </button>
        </div>

        <a
          href={storefrontUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={dict.topbar.viewStorefront}
          title={dict.topbar.viewStorefront}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 hover:border-sky-500 bg-white hover:bg-sky-50 text-slate-700 hover:text-sky-700 font-bold transition text-xs whitespace-nowrap"
        >
          <span className="hidden sm:inline">{dict.topbar.viewStorefront}</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </header>
  );
}
