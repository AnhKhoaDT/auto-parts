"use client";

import { useB2B } from "@/features/settings/useB2B";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import {
  Car,
  Boxes,
  ClipboardCheck,
  Bell,
  Users,
  BarChart3,
  Megaphone,
  Layers,
  Sliders,
  LogOut,
  ChevronLeft,
  X,
  Shield,
  ShieldCheck,
  MessageSquareText,
  MessageCircle,
  UserCog,
  Ticket,
  FileText,
  Store,
  Star,
  Newspaper,
  History,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AdminUser } from "@/lib/api";

export type AdminTab =
  | "orders"
  | "quotes"
  | "warranty"
  | "chat"
  | "notifications"
  | "vehicles"
  | "categories"
  | "inventory"
  | "b2b"
  | "sellers"
  | "users"
  | "banners"
  | "community"
  | "analytics"
  | "audit"
  | "coupons"
  | "settings"
  | "seller-dashboard"
  | "seller-products"
  | "seller-orders"
  | "seller-chat"
  | "seller-profile"
  | "seller-posts"
  | "seller-activity"
  | "reviews"
  | "seller-coupons";

interface AdminSidebarProps {
  dict: ReturnType<typeof getDictionary>;
  admin: AdminUser;
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  pendingOrdersCount: number;
  unreadNotificationsCount?: number;
  unreadChatCount?: number;
  onLogout: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  featureFlags?: Record<string, boolean>;
}

// AdminSidebar provides collapsible, high-density industrial control navigation with mobile drawer support.
export default function AdminSidebar({
  dict,
  admin,
  activeTab,
  onTabChange,
  pendingOrdersCount,
  unreadNotificationsCount = 0,
  unreadChatCount = 0,
  onLogout,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  featureFlags,
}: AdminSidebarProps) {
  const b2bAvailable = useB2B();
  const showQuotes = b2bAvailable && featureFlags?.b2b_fast_quote !== false;
  const showB2b = b2bAvailable && featureFlags?.b2b_garage !== false;
  const showSellers = FEATURE_FLAGS.sellerMarketplace;
  const isSeller = admin.role === "SELLER";
  const sellerNavGroups = [
    {
      id: "seller-portal",
      title: dict.sellerPortal.groupTitle,
      items: [
        { key: "seller-dashboard" as AdminTab, label: dict.sellerPortal.navDashboard, icon: BarChart3, badge: null },
        { key: "inventory" as AdminTab, label: dict.sellerPortal.navProducts, icon: Boxes, badge: null },
        { key: "vehicles" as AdminTab, label: dict.shopProfile.navFitment, icon: Car, badge: null },
        { key: "categories" as AdminTab, label: dict.shopProfile.navCategories, icon: Layers, badge: null },
        { key: "seller-orders" as AdminTab, label: dict.sellerPortal.navOrders, icon: ClipboardCheck, badge: pendingOrdersCount > 0 ? pendingOrdersCount : null },
        { key: "warranty" as AdminTab, label: dict.shopProfile.navWarranty, icon: ShieldCheck, badge: null },
        { key: "seller-chat" as AdminTab, label: dict.sellerPortal.navChat, icon: MessageCircle, badge: null },
        { key: "seller-coupons" as AdminTab, label: dict.sellerPortal.navCoupons, icon: Ticket, badge: null },
        { key: "reviews" as AdminTab, label: dict.reviews.title, icon: Star, badge: null },
        ...(featureFlags?.forum === true
          ? [{ key: "seller-posts" as AdminTab, label: dict.shopPosts.title, icon: Newspaper, badge: null }]
          : []),
        { key: "seller-profile" as AdminTab, label: dict.shopProfile.title, icon: Store, badge: null },
        { key: "notifications" as AdminTab, label: dict.nav.notifications, icon: Bell, badge: null },
        { key: "seller-activity" as AdminTab, label: dict.activity.tab, icon: History, badge: null },
      ],
    },
  ];
  const adminNavGroups = [
    {
      id: "operations",
      title: dict.sidebar.operations,
      items: [
        {
          key: "analytics" as AdminTab,
          label: dict.nav.analytics,
          icon: BarChart3,
          badge: null,
        },
        {
          key: "orders" as AdminTab,
          label: dict.nav.orders,
          icon: ClipboardCheck,
          badge: pendingOrdersCount > 0 ? pendingOrdersCount : null,
        },
        ...(showQuotes
          ? [
              {
                key: "quotes" as AdminTab,
                label: dict.nav.quotes,
                icon: FileText,
                badge: null,
              },
            ]
          : []),
        {
          key: "warranty" as AdminTab,
          label: dict.nav.warranty,
          icon: ShieldCheck,
          badge: null,
        },
        {
          key: "chat" as AdminTab,
          label: dict.nav.chat,
          icon: MessageCircle,
          badge: unreadChatCount > 0 ? unreadChatCount : null,
        },
        {
          key: "notifications" as AdminTab,
          label: dict.nav.notifications || "Thông Báo",
          icon: Bell,
          badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : null,
        },
        ...(showB2b
          ? [
              {
                key: "b2b" as AdminTab,
                label: dict.nav.b2b,
                icon: Users,
                badge: null,
              },
            ]
          : []),
        ...(showSellers
          ? [
        { key: "reviews" as AdminTab, label: dict.reviews.title, icon: Star, badge: null },
              {
                key: "sellers" as AdminTab,
                label: dict.sellers.navLabel,
                icon: Store,
                badge: null,
              },
            ]
          : []),
      ],
    },
    {
      id: "catalog",
      title: dict.sidebar.catalogGroup,
      items: [
        {
          key: "inventory" as AdminTab,
          label: dict.nav.inventory,
          icon: Boxes,
          badge: null,
        },
        {
          key: "vehicles" as AdminTab,
          label: dict.nav.vehicles,
          icon: Car,
          badge: null,
        },
        {
          key: "categories" as AdminTab,
          label: dict.nav.categories,
          icon: Layers,
          badge: null,
        },
        {
          key: "coupons" as AdminTab,
          label: dict.nav.coupons,
          icon: Ticket,
          badge: null,
        },
      ],
    },
    {
      id: "system",
      title: dict.sidebar.systemGroup,
      items: [
        {
          key: "users" as AdminTab,
          label: dict.nav.users,
          icon: UserCog,
          badge: null,
        },
        {
          key: "community" as AdminTab,
          label: dict.nav.community,
          icon: MessageSquareText,
          badge: null,
        },
        {
          key: "banners" as AdminTab,
          label: dict.nav.banners,
          icon: Megaphone,
          badge: null,
        },
        {
          key: "audit" as AdminTab,
          label: dict.nav.audit,
          icon: Shield,
          badge: null,
        },
        {
          key: "settings" as AdminTab,
          label: dict.nav.settings,
          icon: Sliders,
          badge: null,
        },
      ],
    },
  ];
  const navGroups = isSeller ? sellerNavGroups : adminNavGroups;

  const handleSelectTab = (tab: AdminTab) => {
    onTabChange(tab);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container with smooth width and transform transitions */}
      <aside
        className={`sidebar-scroll fixed lg:sticky top-0 bottom-0 left-0 z-50 h-screen flex flex-col justify-between border-r border-slate-800 bg-slate-950 text-slate-300 transition-[width,transform] duration-300 ease-in-out shrink-0 select-none overflow-x-hidden overflow-y-auto ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${isCollapsed ? "w-[72px]" : "w-64"}`}
      >
        <div>
          {/* Header Brand */}
          <div className="flex items-center justify-between px-3.5 border-b border-slate-850 h-14 overflow-hidden">
            <div className="flex items-center overflow-hidden">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 font-black text-white text-xs shrink-0 shadow-sm">
                KV
              </span>
              <div
                className={`ml-3 overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                  isCollapsed
                    ? "max-w-0 opacity-0 -translate-x-2 pointer-events-none"
                    : "max-w-44 opacity-100 translate-x-0"
                }`}
              >
                <span className="font-black text-sm tracking-wide text-white block leading-tight">
                  {dict.brand.title}
                </span>
                <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider block">
                  {dict.sidebar.controlCenter}
                </span>
              </div>
            </div>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Section */}
          <div className="p-2 space-y-3">
            {navGroups.map((group) => (
              <div key={group.id} className="space-y-1">
                <div
                  className={`overflow-hidden whitespace-nowrap px-3.5 transition-all duration-300 ease-in-out ${
                    isCollapsed
                      ? "max-h-0 opacity-0 py-0 pointer-events-none"
                      : "max-h-8 opacity-100 py-1"
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    {group.title}
                  </span>
                </div>

                <nav className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.key;

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleSelectTab(item.key)}
                        title={isCollapsed ? item.label : undefined}
                        className={`w-full flex items-center h-10 px-3.5 rounded-lg transition-colors duration-200 text-left group relative ${
                          isActive
                            ? "bg-sky-600 text-white shadow-xs"
                            : "text-slate-400 hover:bg-slate-900 hover:text-white"
                        }`}
                      >
                        <div className="flex items-center justify-center shrink-0 w-5 h-5">
                          <Icon className="h-4 w-4" />
                        </div>

                        <div
                          className={`ml-3 flex items-center justify-between flex-1 overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                            isCollapsed
                              ? "max-w-0 opacity-0 -translate-x-2 pointer-events-none"
                              : "max-w-48 opacity-100 translate-x-0"
                          }`}
                        >
                          <span className="truncate text-xs font-bold">{item.label}</span>
                          {item.badge !== null && (
                            <span className="ml-2 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-amber-500 text-[9px] font-black text-slate-950 shrink-0">
                              {item.badge}
                            </span>
                          )}
                        </div>

                        {/* Dot badge on collapsed mode with smooth opacity fade */}
                        <span
                          className={`absolute top-2 right-2 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-slate-950 transition-opacity duration-300 ${
                            isCollapsed && item.badge !== null
                              ? "opacity-100"
                              : "opacity-0 pointer-events-none"
                          }`}
                        />
                      </button>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>
        </div>

        {/* Footer: Admin Identity & Collapse Action */}
        <div className="p-2 border-t border-slate-850 space-y-2">
          {/* Quick Collapse Toggle at bottom */}
          <div className="hidden lg:flex justify-end">
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? dict.sidebar.expand : dict.sidebar.collapse}
              className="w-full flex items-center rounded-lg px-3.5 py-2 text-slate-500 hover:text-slate-300 hover:bg-slate-900 transition-colors duration-200 text-xs font-semibold"
            >
              <div className="flex items-center justify-center shrink-0 w-5 h-5">
                <ChevronLeft
                  className={`h-4 w-4 transition-transform duration-300 ease-in-out ${
                    isCollapsed ? "rotate-180" : "rotate-0"
                  }`}
                />
              </div>
              <div
                className={`ml-3 overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                  isCollapsed
                    ? "max-w-0 opacity-0 -translate-x-2 pointer-events-none"
                    : "max-w-40 opacity-100 translate-x-0"
                }`}
              >
                <span>{dict.sidebar.collapse}</span>
              </div>
            </button>
          </div>

          {isSeller && (
            <a
              href={process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000"}
              className="mb-2 flex w-full items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition"
            >
              {isCollapsed ? "WEB" : dict.sellerPortal.backToStorefront}
            </a>
          )}

          {/* User Profile info with smooth collapse */}
          <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-850 flex items-center justify-between overflow-hidden">
            <div
              className={`flex items-center min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                isCollapsed
                  ? "max-w-0 opacity-0 -translate-x-2 pointer-events-none"
                  : "max-w-36 opacity-100 translate-x-0"
              }`}
            >
              <div className="truncate pr-2">
                <span className="block text-xs font-bold text-white truncate">
                  {admin.full_name}
                </span>
                <div className="flex items-center gap-1 mt-0.5">
                  <Shield className="h-3 w-3 text-sky-400 shrink-0" />
                  <span className="text-[10px] font-mono font-bold text-sky-400 uppercase">
                    {admin.role}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              title={`${admin.full_name} (${admin.role}) - ${dict.auth.logout}`}
              className={`p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors duration-200 shrink-0 ${
                isCollapsed ? "mx-auto" : ""
              }`}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
