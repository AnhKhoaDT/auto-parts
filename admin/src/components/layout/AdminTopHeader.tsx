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
  Clock,
  ShieldCheck,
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

// AdminTopHeader renders enterprise warehouse telemetry, quick search, and sidebar collapse toggle.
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
  const [timeString, setTimeString] = useState<string>("");
  const [storefrontUrl, setStorefrontUrl] = useState<string>("http://localhost:3000");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setStorefrontUrl(`http://${window.location.hostname}:3000`);
    }
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeString(
        now.toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="h-14 border-b border-slate-200 bg-white px-4 sm:px-6 flex items-center justify-between shrink-0 sticky top-0 z-20">
      {/* Left: Sidebar toggle buttons and warehouse operational status */}
      <div className="flex items-center gap-3">
        {/* Mobile toggle */}
        <button
          type="button"
          onClick={onOpenMobile}
          className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 lg:hidden transition"
          title={dict.topbar.openMenu}
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Desktop collapse toggle */}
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

        <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-slate-200 text-xs">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span className="font-bold text-slate-800">{dict.topbar.warehouseActive}</span>
        </div>
      </div>

      {/* Center: Universal cross-domain search with inline dropdown */}
      <div className="hidden md:flex items-center flex-1 max-w-lg mx-3 lg:mx-6 relative">
        <AdminUniversalSearch
          dict={dict}
          orders={orders}
          parts={parts}
          onNavigateTab={onNavigateTab || (() => {})}
          onSelectOrder={onSelectOrder}
        />
      </div>

      {/* Right: Realtime Clock, Notifications & Storefront Link */}
      <div className="flex items-center gap-3 text-xs">
        {timeString && (
          <div className="hidden xl:flex items-center gap-1.5 font-mono text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-semibold">{timeString} (GMT+7)</span>
          </div>
        )}

        <EnableNotifications />

        {/* Operations notifications button */}
        <div className="relative">
          <button
            type="button"
            onClick={onOpenNotifications}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition relative cursor-pointer"
            title={dict.nav.notifications}
          >
            <Bell className="h-4 w-4" />
            {(unreadNotificationsCount > 0 || pendingOrdersCount > 0) && (
              <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-amber-500 text-[9px] font-black text-slate-950 flex items-center justify-center animate-pulse">
                {unreadNotificationsCount > 0 ? unreadNotificationsCount : pendingOrdersCount}
              </span>
            )}
          </button>
        </div>

        {/* Link to customer Storefront */}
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
