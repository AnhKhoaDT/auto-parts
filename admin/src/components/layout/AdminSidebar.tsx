"use client";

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

// AdminSidebar provides the grouped portal menu, collapsible on desktop and a drawer on mobile.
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
  const showB2b = featureFlags?.b2b_garage === true;
  const showQuotes = showB2b && featureFlags?.b2b_fast_quote !== false;
  const isSeller = admin.role === "SELLER";
  const g = dict.sidebar.sellerGroups;
  const item = (key: AdminTab, label: string, icon: typeof Car, badge = 0) => ({ key, label, icon, badge: badge > 0 ? badge : null });
  const sellerNavGroups = [
    { id: "home", title: g.home, items: [item("seller-dashboard", dict.sellerPortal.navDashboard, BarChart3)] },
    {
      id: "orders",
      title: g.orders,
      items: [
        item("seller-orders", dict.sellerPortal.navOrders, ClipboardCheck, pendingOrdersCount),
        item("warranty", dict.shopProfile.navWarranty, ShieldCheck),
      ],
    },
    {
      id: "products",
      title: g.products,
      items: [
        item("inventory", dict.sellerPortal.navProducts, Boxes),
        item("vehicles", dict.shopProfile.navFitment, Car),
        item("categories", dict.shopProfile.navCategories, Layers),
      ],
    },
    {
      id: "customers",
      title: g.customers,
      items: [
        item("seller-chat", dict.sellerPortal.navChat, MessageCircle),
        item("reviews", dict.reviews.title, Star),
        item("seller-coupons", dict.sellerPortal.navCoupons, Ticket),
        ...(featureFlags?.forum === true ? [item("seller-posts", dict.shopPosts.title, Newspaper)] : []),
      ],
    },
    {
      id: "shop",
      title: g.shop,
      items: [
        item("seller-profile", dict.shopProfile.title, Store),
        item("notifications", dict.nav.notifications, Bell, unreadNotificationsCount),
        item("seller-activity", dict.activity.tab, History),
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
        { key: "reviews" as AdminTab, label: dict.reviews.title, icon: Star, badge: null },
              {
                key: "sellers" as AdminTab,
                label: dict.sellers.navLabel,
                icon: Store,
                badge: null,
              },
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
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`sidebar-scroll fixed lg:sticky top-0 bottom-0 left-0 z-50 h-screen flex flex-col justify-between border-r border-slate-200 bg-white text-slate-700 transition-[width,transform] duration-300 ease-in-out shrink-0 select-none overflow-x-hidden overflow-y-auto ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${isCollapsed ? "w-[72px]" : "w-64 lg:w-56"}`}
      >
        <div>
          <div className="flex items-center justify-between px-3.5 border-b border-slate-200 h-14 overflow-hidden">
            <div className="flex items-center overflow-hidden">
              <span className="flex h-8 w-8 items-center justify-center rounded bg-sky-600 font-black text-white text-xs shrink-0 shadow-sm">
                KV
              </span>
              <div
                className={`ml-3 overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                  isCollapsed
                    ? "max-w-0 opacity-0 -translate-x-2 pointer-events-none"
                    : "max-w-44 opacity-100 translate-x-0"
                }`}
              >
                <span className="font-black text-sm text-slate-900 block leading-tight">
                  {dict.brand.title}
                </span>
                <span className="text-xs text-sky-700 block">
                  {isSeller ? dict.sellerPortal.groupTitle : dict.sidebar.controlCenter}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={dict.sidebar.collapse}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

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
                  <span className="text-xs text-slate-500 block">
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
                        aria-current={isActive ? "page" : undefined}
                        className={`w-full flex items-center h-9 px-3.5 rounded transition-colors duration-200 text-left group relative ${
                          isActive
                            ? "bg-sky-50 text-sky-700"
                            : "text-slate-700 hover:text-sky-700"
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
                          <span className="truncate text-sm">{item.label}</span>
                          {item.badge !== null && (
                            <span className="ml-2 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-600 text-[10px] text-white shrink-0">
                              {item.badge}
                            </span>
                          )}
                        </div>

                        <span
                          className={`absolute top-2 right-2 h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white transition-opacity duration-300 ${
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

        <div className="p-2 border-t border-slate-200 space-y-2">
          <div className="hidden lg:flex justify-end">
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? dict.sidebar.expand : dict.sidebar.collapse}
              className="w-full flex items-center rounded-lg px-3.5 py-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors duration-200 text-xs font-semibold"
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
              className="mb-2 flex w-full items-center justify-center rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-700 hover:border-sky-600 hover:text-sky-700 transition"
            >
              {isCollapsed ? "WEB" : dict.sellerPortal.backToStorefront}
            </a>
          )}

          <div className="px-2 flex items-center justify-between overflow-hidden">
            <div
              className={`flex items-center min-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
                isCollapsed
                  ? "max-w-0 opacity-0 -translate-x-2 pointer-events-none"
                  : "max-w-36 opacity-100 translate-x-0"
              }`}
            >
              <div className="truncate pr-2">
                <span className="block text-sm text-slate-900 truncate">
                  {admin.full_name}
                </span>
                <span className="block text-xs text-slate-500">{isSeller ? dict.sellerPortal.groupTitle : dict.brand.adminRole}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              title={`${admin.full_name} (${admin.role}) - ${dict.auth.logout}`}
              className={`p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-100 transition-colors duration-200 shrink-0 ${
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
