"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAdminAuth } from "@/features/auth/useAdminAuth";
import { adminOrdersApi, adminOverviewApi, adminChatApi, adminSettingsApi, adminInventoryApi, getApiUrl, AdminOverview, openStream, signInPath, setManagePortal, managingAsSeller } from "@/lib/api";
import AdminSidebar, { AdminTab } from "@/components/layout/AdminSidebar";
import AdminTopHeader from "@/components/layout/AdminTopHeader";
import OrdersTable from "@/features/orders/OrdersTable";
import QuotesManager from "@/features/quotes/QuotesManager";
import PackingSlipModal, { AdminOrder } from "@/features/orders/PackingSlipModal";
import FitmentMatrixTable, { InventoryPart } from "@/features/fitment/FitmentMatrixTable";
import MaintenanceScheduleManager from "@/features/maintenance/MaintenanceScheduleManager";
import VehiclesManager from "@/features/vehicles/VehiclesManager";
import BrandsManager from "@/features/brands/BrandsManager";
import InventoryTable from "@/features/inventory/InventoryTable";
import ReviewsManager from "@/features/reviews/ReviewsManager";
import ShopProfile from "@/features/shop/ShopProfile";
import ShopVerification from "@/features/compliance/ShopCompliance";
import SellerPostsTab from "@/features/community/SellerPostsTab";
import GaragesTable from "@/features/b2b/GaragesTable";
import SellersManager from "@/features/sellers/SellersManager";
import UsersManager from "@/features/users/UsersManager";
import ConversationsManager from "@/features/chat/ConversationsManager";
import BannersManager from "@/features/banners/BannersManager";
import CommunityPostsManager from "@/features/community/CommunityPostsManager";
import CategoriesManager from "@/features/categories/CategoriesManager";
import AnalyticsView from "@/features/analytics/AnalyticsView";
import AuditLogsView from "@/features/audit/AuditLogsView";
import WarrantyClaimsManager from "@/features/warranty/WarrantyClaimsManager";
import CouponsManager from "@/features/coupons/CouponsManager";
import SiteSettingsManager from "@/features/settings/SiteSettingsManager";
import PhoneVerifyDialog from "@/features/auth/PhoneVerifyDialog";
import ChangePasswordForm from "@/features/auth/ChangePasswordForm";
import ActivityHistory from "@/features/audit/ActivityHistory";
import SellerDashboardTab from "@/features/seller-portal/SellerDashboardTab";
import FeeStatements from "@/features/sellers/FeeStatements";
import SellerOrdersTab from "@/features/seller-portal/SellerOrdersTab";
import SellerChatTab from "@/features/seller-portal/SellerChatTab";
import SellerCouponsTab from "@/features/seller-portal/SellerCouponsTab";
import { sellerPortalApi } from "@/features/seller-portal/sellerPortalApi";
import NotificationsManager, { AdminNotification } from "@/features/notifications/NotificationsManager";
import { notificationsApi, showBrowserNotification } from "@/features/notifications/notificationsApi";
import { toast } from "@/components/ui/ToastProvider";

// AdminDashboard composes decoupled operation modules for warehouse, fitment, and orders.
export default function AdminDashboard() {
  const dict = getDictionary("vi");
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-400 text-xs antialiased">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-lg shadow-lg text-center max-w-xs w-full space-y-4">
            <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-white tracking-wide">{dict.brand.title}</p>
              <p className="text-xs text-slate-400">{dict.auth.loading}</p>
            </div>
          </div>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

const SELLER_TABS = [
  "seller-dashboard", "seller-products", "seller-orders", "seller-chat", "seller-coupons", "seller-profile", "seller-posts", "seller-activity",
] as const;

// Admin screens a shop also gets, limited to its own data by the API.
const SHARED_TABS = ["inventory", "vehicles", "categories", "warranty", "reviews", "notifications"];

const ADMIN_TABS = [
  "orders", "quotes", "warranty", "chat", "notifications", "vehicles", "categories", "inventory",
  "b2b", "sellers", "users", "banners", "community", "analytics", "audit", "coupons", "settings",
  "reviews",
  ...SELLER_TABS,
] as const;

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dict = getDictionary("vi");
  const { admin, isLoading, hydrateFromCache, fetchAdmin, logout } = useAdminAuth();

  const rawTab = searchParams.get("tab");
  const urlTab = (ADMIN_TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as AdminTab) : null;
  const urlSub = searchParams.get("sub") as
    | "fitment"
    | "vehicles"
    | "brands"
    | "maintenance"
    | null;

  const [activeTab, setActiveTab] = useState<AdminTab>(urlTab || "analytics");
  const [vehicleSubTab, setVehicleSubTab] = useState<
    "fitment" | "vehicles" | "brands" | "maintenance"
  >(urlSub || "fitment");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(false);
  const [ordersPage, setOrdersPage] = useState<number>(1);
  const [ordersTotal, setOrdersTotal] = useState<number>(0);
  const [ordersTotalPages, setOrdersTotalPages] = useState<number>(1);
  const [smsAvailable, setSmsAvailable] = useState(false);
  const [featureFlags, setFeatureFlags] = useState<Record<string, boolean>>({});

  // Set during render so child screens already call the right routes when they first load.
  setManagePortal(admin?.role === "SELLER" ? "seller" : "admin");

  useEffect(() => {
    if (!admin) return;
    // Sellers read the public settings; the admin route is closed to them.
    if (admin.role === "SELLER")
      fetch(`${getApiUrl()}/settings`)
        .then((res) => res.json())
        .then((res) => {
          setFeatureFlags(res?.settings?.feature_flags ?? {});
          setSmsAvailable(res?.settings?.sms_available === true);
        })
        .catch(() => {});
    if (admin.role === "ADMIN") adminSettingsApi
      .getSettings()
      .then((res) => {
        if (res?.settings?.feature_flags) {
          setFeatureFlags(res.settings.feature_flags);
          setSmsAvailable(res.settings.sms_available === true);
        }
      })
      .catch(() => {});
    adminInventoryApi
      .getProducts({ limit: 100 })
      .then((res) => {
        if (res?.products) {
          setParts(
            res.products.map((p) => ({
              id: p.id,
              oem: p.oem_number,
              name: p.name,
              brand: p.brand_name || "",
              compatible: "",
              location: p.warehouse_location || "",
              stock: p.stock_quantity,
              minThreshold: p.min_stock_threshold,
              price: p.retail_price,
            }))
          );
        }
      })
      .catch(() => {});
  }, [admin]);
  const [parts, setParts] = useState<InventoryPart[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  useEffect(() => {
    if (!admin || admin.role !== "ADMIN") return;
    adminOrdersApi
      .getOrders({ status: "DANG_XU_LY", limit: 1 })
      .then((res) => setPendingOrdersCount(res?.total ?? 0))
      .catch(() => {});
  }, [admin, orders]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  useEffect(() => {
    if (admin?.role !== "SELLER") return;
    sellerPortalApi
      .orderSummary()
      .then((res) => setPendingOrdersCount(res.pending))
      .catch(() => {});
  }, [admin, activeTab, notifications]);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const activeTabRef = useRef<AdminTab>(activeTab);

  const [printingOrder, setPrintingOrder] = useState<AdminOrder | null>(null);

  // Collapsible sidebar state persisted in localStorage
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const refreshUnreadChatCount = () => {
    adminChatApi
      .listConversations({ filter: "UNREAD" })
      .then((res) => {
        const sum = (res.conversations || []).reduce((acc, c) => acc + (c.unread_admin_count || 0), 0);
        setUnreadChatCount(sum);
      })
      .catch(() => {});
  };

  const inbox = notificationsApi(admin?.role === "SELLER" ? "seller" : "admin");

  const reloadNotifications = async (announce: boolean) => {
    try {
      const items = await inbox.list();
      setNotifications(items);
      const newest = items[0];
      if (announce && newest && !newest.is_read) {
        toast.info(`${newest.title}. ${newest.message}`);
        showBrowserNotification(newest.title, newest.message);
      }
    } catch {
      // The bell keeps its last list until the next event.
    }
  };

  useEffect(() => {
    if (admin) void reloadNotifications(false);
  }, [admin?.id, admin?.role]);

  // Sellers hear about new messages and orders on every tab, not only inside the chat.
  useEffect(() => {
    if (!admin || admin.role !== "SELLER") return;
    return openStream(`${getApiUrl()}/seller/chat/stream`, (event) => {
      const data = JSON.parse(event.data);
      if (data?.type === "notification") return void reloadNotifications(true);
      const msg = data?.message;
      if (msg?.sender_role !== "USER") return;
      const title = `${dict.chat.newMessageToast} ${data.conversation?.user_name ?? ""}`;
      const body = msg.content || dict.alerts.imageMessage;
      if (activeTabRef.current !== "seller-chat") toast.info(`${title}: ${body}`);
      if (document.hidden || activeTabRef.current !== "seller-chat") showBrowserNotification(title, body);
    });
  }, [admin?.id, admin?.role]);

  useEffect(() => {
    if (!admin || admin.role !== "ADMIN") return;
    refreshUnreadChatCount();

    const close = openStream(`${getApiUrl()}/admin/chat/stream`, (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data?.type === "seller_update" && data?.seller_update?.message) {
          toast.info(data.seller_update.message);
          void reloadNotifications(false);
          return;
        }
        if (data?.type === "notification") {
          void reloadNotifications(true);
          return;
        }
        if (data?.type !== "message" || !data?.message) return;
        const msg = data.message;
        const conv = data.conversation;
        if (msg.sender_role !== "ADMIN") {
          refreshUnreadChatCount();
          const senderLabel = conv?.partner_code
            ? `${conv.user_name} (${conv.partner_code})`
            : conv?.user_name || "";
          const prefix =
            msg.message_type === "ORDER_CARD" ? dict.chat.newOrderCardToast : dict.chat.newMessageToast;
          const bodyPreview =
            msg.message_type === "ORDER_CARD" ? `#${msg.order_code}` : msg.content || dict.alerts.imageMessage;
          if (activeTabRef.current !== "chat") {
            toast.info(`${prefix} ${senderLabel}: ${bodyPreview}`);
          }
          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted" &&
            (document.hidden || activeTabRef.current !== "chat")
          ) {
            new Notification(`${prefix} ${senderLabel}`, { body: bodyPreview });
          }
        }
      } catch {
        // Ignore malformed SSE frame
      }
    });
    return close;
  }, [admin?.id]);

  useEffect(() => {
    if (urlTab && urlTab !== activeTab) {
      setActiveTab(urlTab);
    }
    if (urlSub && urlSub !== vehicleSubTab) {
      setVehicleSubTab(urlSub);
    }
  }, [urlTab, urlSub]);

  const handleTabChange = (newTab: AdminTab) => {
    setActiveTab(newTab);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", newTab);
    if (newTab !== "vehicles") {
      sp.delete("sub");
    }
    router.push(`/?${sp.toString()}`);
  };

  const handleSubTabChange = (newSub: "fitment" | "vehicles" | "brands" | "maintenance") => {
    setVehicleSubTab(newSub);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", "vehicles");
    sp.set("sub", newSub);
    router.push(`/?${sp.toString()}`);
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem("kv_admin_sidebar_collapsed");
      if (saved !== null) {
        setIsSidebarCollapsed(saved === "true");
      }
    } catch {
      // Ignore
    }
  }, []);

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("kv_admin_sidebar_collapsed", String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  // The dashboard is shared with admin, so the seller tab title is set after sign-in.
  // Next rewrites the title on each client navigation, so the seller title is re-applied when it changes.
  useEffect(() => {
    if (admin?.role !== "SELLER") return;
    const apply = () => {
      if (document.title !== dict.sellerPortal.tabTitle) document.title = dict.sellerPortal.tabTitle;
    };
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    apply();
    return () => observer.disconnect();
  }, [admin?.role, dict]);

  useEffect(() => {
    if (!admin) return;
    if (admin.role === "SELLER") {
      if (!SHARED_TABS.includes(activeTab) && !(SELLER_TABS as readonly string[]).includes(activeTab)) {
        setActiveTab("seller-dashboard");
      }
      return;
    }
    if ((SELLER_TABS as readonly string[]).includes(activeTab)) {
      setActiveTab("analytics");
    }
  }, [admin, activeTab]);

  useEffect(() => {
    hydrateFromCache();
    const signIn = signInPath();
    fetchAdmin().then((res) => {
      if (!res) {
        window.location.replace(signIn);
      }
    });
  }, [fetchAdmin]);

  // Fetch overview analytics data only after admin session is verified
  useEffect(() => {
    if (!admin || admin.role !== "ADMIN") return;
    if (activeTab === "analytics") {
      adminOverviewApi
        .getOverview()
        .then((res) => {
          if (res) setOverview(res);
        })
        .catch(() => {});
    }
  }, [admin, activeTab]);

  // Fetch paginated orders (50/page) only after admin session is verified
  useEffect(() => {
    if (!admin || admin.role !== "ADMIN") return;
    if (activeTab === "orders") {
      setOrdersLoading(true);
      adminOrdersApi
        .getOrders({ page: ordersPage, limit: 50 })
        .then((res) => {
          if (res?.orders) {
            setOrders(res.orders as AdminOrder[]);
            setOrdersTotal(res.total ?? res.orders.length);
            setOrdersTotalPages(res.totalPages ?? 1);
          }
        })
        .catch(() => {})
        .finally(() => setOrdersLoading(false));
    }
  }, [admin, activeTab, ordersPage]);

  const handleLogout = async () => {
    const wasSeller = admin?.role === "SELLER";
    await logout();
    toast.info(dict.toast.logoutInfo);
    router.push(wasSeller ? "/seller/dang-nhap" : "/dang-nhap");
  };

  const handleMarkAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: !n.is_read } : n)));
    try {
      await inbox.toggleRead(id);
      toast.info(dict.toast.notificationsUpdated);
    } catch {
      // Revert silently if failed
    }
  };

  const handleMarkAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await inbox.markAllRead();
      toast.success(dict.toast.notificationsUpdated);
    } catch {}
  };

  const handleDeleteNotification = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await inbox.deleteOne(id);
    } catch {}
  };

  const handleDeleteAllNotifications = async () => {
    setNotifications([]);
    try {
      await inbox.deleteAll();
      toast.info(dict.toast.notificationsUpdated);
    } catch {}
  };

  const handleUpdateOrderStatus = async (orderCode: string, newStatus: AdminOrder["status"]) => {
    try {
      await adminOrdersApi.updateOrderStatus(orderCode, newStatus);
      toast.success(`${dict.toast.orderStatusUpdated} (#${orderCode})`);
    } catch {
      toast.error(dict.toast.orderStatusFailed);
      return;
    }
    const updated = orders.map((o) => (o.orderCode === orderCode ? { ...o, status: newStatus } : o));
    setOrders(updated);
  };

  const handleAdjustStock = (partId: string, delta: number) => {
    setParts((prev) =>
      prev.map((p) => (p.id === partId ? { ...p, stock: Math.max(0, p.stock + delta) } : p))
    );
    toast.info(dict.toast.stockAdjusted);
  };


  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-400 text-xs antialiased">
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-lg shadow-lg text-center max-w-xs w-full space-y-4">
          <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-white tracking-wide">{dict.brand.title}</p>
            <p className="text-xs text-slate-400">{dict.auth.loading}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 p-4">
        <Lock className="h-10 w-10 text-amber-500 mb-3" />
        <h2 className="text-base font-bold text-white mb-2">{dict.auth.loginRequired}</h2>
        <Link
          href="/dang-nhap"
          className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 transition"
        >
          {dict.auth.loginButton}
        </Link>
      </div>
    );
  }

  const unreadNotificationsCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="flex h-screen bg-slate-100 text-slate-900 overflow-hidden">
      <AdminSidebar
        dict={dict}
        admin={admin}
        activeTab={activeTab}
        featureFlags={featureFlags}
        onTabChange={handleTabChange}
        pendingOrdersCount={pendingOrdersCount}
        unreadNotificationsCount={unreadNotificationsCount}
        unreadChatCount={unreadChatCount}
        onLogout={handleLogout}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <AdminTopHeader
          dict={dict}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleSidebarCollapse}
          onOpenMobile={() => setIsMobileSidebarOpen(true)}
          pendingOrdersCount={pendingOrdersCount}
          unreadNotificationsCount={unreadNotificationsCount}
          onOpenNotifications={() => handleTabChange("notifications")}
          orders={orders}
          parts={parts}
          onNavigateTab={(tab, subTab) => {
            handleTabChange(tab);
            if (subTab && tab === "vehicles") {
              handleSubTabChange(subTab as any);
            }
          }}
          onSelectOrder={(ord) => setPrintingOrder(ord)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {activeTab === "orders" && (
            <OrdersTable
              dict={dict}
              orders={orders}
              isLoading={ordersLoading}
              page={ordersPage}
              totalPages={ordersTotalPages}
              total={ordersTotal}
              onPageChange={setOrdersPage}
              onUpdateStatus={handleUpdateOrderStatus}
              onPrintSlip={(ord) => setPrintingOrder(ord)}
              onOrderCreated={(created) => {
                setOrders((prev) => [created, ...prev]);
                setOrdersTotal((prev) => prev + 1);
              }}
              onOrderUpdated={(updated) => {
                setOrders((prev) =>
                  prev.map((item) => (item.orderCode === updated.orderCode ? updated : item))
                );
              }}
              onOrderDeleted={(code) => {
                setOrders((prev) => prev.filter((item) => item.orderCode !== code));
                setOrdersTotal((prev) => Math.max(0, prev - 1));
              }}
            />
          )}

          {activeTab === "notifications" && (
            <NotificationsManager
              dict={admin?.role === "SELLER" ? { ...dict, notifications: { ...dict.notifications, ...dict.alerts.sellerPage } } : dict}
              notifications={notifications}
              onMarkAsRead={handleMarkAsRead}
              onMarkAllAsRead={handleMarkAllAsRead}
              onDeleteNotification={handleDeleteNotification}
              onDeleteAll={handleDeleteAllNotifications}
              onNavigateTab={handleTabChange}
            />
          )}

          {activeTab === "vehicles" && (
            <div className="space-y-6">
              <select
                aria-label={dict.fitment.tabFitment}
                value={vehicleSubTab}
                onChange={(e) => handleSubTabChange(e.target.value as typeof vehicleSubTab)}
                className="sm:hidden w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
              >
                <option value="fitment">{dict.fitment.tabFitment}</option>
                <option value="vehicles">{dict.fitment.tabVehicles}</option>
                {!managingAsSeller() && <option value="brands">{dict.fitment.tabBrands}</option>}
                {!managingAsSeller() && <option value="maintenance">{dict.fitment.tabMaintenance}</option>}
              </select>
              <div className="hidden sm:flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => handleSubTabChange("fitment")}
                  className={`shrink-0 px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                    vehicleSubTab === "fitment"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {dict.fitment.tabFitment}
                </button>
                <button
                  type="button"
                  onClick={() => handleSubTabChange("vehicles")}
                  className={`shrink-0 px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                    vehicleSubTab === "vehicles"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {dict.fitment.tabVehicles}
                </button>
                {!managingAsSeller() && (
                <button
                  type="button"
                  onClick={() => handleSubTabChange("brands")}
                  className={`shrink-0 px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                    vehicleSubTab === "brands"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {dict.fitment.tabBrands}
                </button>
                )}
                {!managingAsSeller() && (
                <button
                  type="button"
                  onClick={() => handleSubTabChange("maintenance")}
                  className={`shrink-0 px-4 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                    vehicleSubTab === "maintenance"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {dict.fitment.tabMaintenance}
                </button>
                )}
              </div>

              {vehicleSubTab === "fitment" && (
                <FitmentMatrixTable
                  dict={dict}
                  parts={parts}
                />
              )}
              {vehicleSubTab === "vehicles" && <VehiclesManager dict={dict} />}
              {vehicleSubTab === "brands" && <BrandsManager dict={dict} />}
              {vehicleSubTab === "maintenance" && <MaintenanceScheduleManager dict={dict} />}
            </div>
          )}

          {activeTab === "categories" && <CategoriesManager dict={dict} />}

          {(activeTab === "inventory" || activeTab === "seller-products") && <InventoryTable dict={dict} />}
          {activeTab === "reviews" && <ReviewsManager />}
          {activeTab === "seller-profile" && (
            <>
              <ShopProfile />
              <ShopVerification />
              <ChangePasswordForm />
            </>
          )}
          {activeTab === "seller-posts" && featureFlags.forum === true && <SellerPostsTab />}
          {activeTab === "seller-activity" && <ActivityHistory dict={dict} />}

          {activeTab === "b2b" && <GaragesTable dict={dict} />}

          {activeTab === "sellers" && <SellersManager dict={dict} />}

          {activeTab === "users" && <UsersManager dict={dict} smsAvailable={smsAvailable} />}
          {activeTab === "quotes" && <QuotesManager dict={dict} />}

          {activeTab === "chat" && (
            <ConversationsManager
              dict={dict}
              onNavigateToOrder={() => handleTabChange("orders")}
              onUnreadChange={refreshUnreadChatCount}
            />
          )}

          {activeTab === "banners" && <BannersManager dict={dict} />}

          {activeTab === "community" && <CommunityPostsManager dict={dict} />}

          {activeTab === "analytics" && (
            <AnalyticsView
              dict={dict}
              initialOverview={overview}
              onNavigateToOrders={() => handleTabChange("orders")}
            />
          )}

          {activeTab === "audit" && <AuditLogsView dict={dict} />}
          {activeTab === "warranty" && <WarrantyClaimsManager dict={dict} />}

          {activeTab === "coupons" && <CouponsManager dict={dict} />}

          {activeTab === "settings" && (
            <SiteSettingsManager
              dict={dict}
              onSettingsSaved={(updated) => {
                if (updated.feature_flags) setFeatureFlags(updated.feature_flags);
              }}
            />
          )}

          {activeTab === "seller-dashboard" && (
            <div className="space-y-4">
              <SellerDashboardTab dict={dict} />
              <FeeStatements />
            </div>
          )}
          
          {activeTab === "seller-orders" && <SellerOrdersTab dict={dict} />}
          {activeTab === "seller-chat" && <SellerChatTab dict={dict} />}
          {activeTab === "seller-coupons" && <SellerCouponsTab dict={dict} />}
        </main>
      </div>

      {admin.role === "SELLER" && smsAvailable && featureFlags.sms_activation === true && admin.activated === false && (
        <PhoneVerifyDialog onSignOut={handleLogout} onVerified={() => void fetchAdmin()} />
      )}

      <PackingSlipModal
        dict={dict}
        order={printingOrder}
        onClose={() => setPrintingOrder(null)}
      />

    </div>
  );
}
