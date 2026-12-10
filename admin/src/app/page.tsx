"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAdminAuth } from "@/features/auth/useAdminAuth";
import { adminOrdersApi, adminOverviewApi, adminNotificationsApi, adminChatApi, getApiUrl, AdminOverview } from "@/lib/api";
import AdminSidebar, { AdminTab } from "@/components/layout/AdminSidebar";
import AdminTopHeader from "@/components/layout/AdminTopHeader";
import OrdersTable from "@/features/orders/OrdersTable";
import QuotesManager from "@/features/quotes/QuotesManager";
import PackingSlipModal, { AdminOrder } from "@/features/orders/PackingSlipModal";
import FitmentMatrixTable, { InventoryPart } from "@/features/fitment/FitmentMatrixTable";
import AddPartModal from "@/features/fitment/AddPartModal";
import MaintenanceScheduleManager from "@/features/maintenance/MaintenanceScheduleManager";
import VehiclesManager from "@/features/vehicles/VehiclesManager";
import BrandsManager from "@/features/brands/BrandsManager";
import InventoryTable from "@/features/inventory/InventoryTable";
import GaragesTable from "@/features/b2b/GaragesTable";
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
import NotificationsManager, { AdminNotification } from "@/features/notifications/NotificationsManager";
import { toast } from "@/components/ui/ToastProvider";

const DEFAULT_ORDERS: AdminOrder[] = [
  {
    orderCode: "KV-2026-9812",
    createdAt: "2026-11-15T10:30:00Z",
    customerName: "Nguyễn Văn Khách (Gara AutoCare)",
    phone: "097 3333 217",
    address: "467 An Dương Vương, P. Chợ Quán, Q.5, TP.HCM",
    vinNote: "Toyota Vios 1.5L (2021) - VIN: RL4BA12E0J1234567",
    items: [
      { name: "Bộ má phanh trước Denso Japan", oem: "04465-0D150", quantity: 2, price: 370000 },
      { name: "Bugi Iridium Chân Dài Denso SC20HR11", oem: "90919-01253", quantity: 4, price: 175000 },
    ],
    totalAmount: 1440000,
    paymentMethod: "VIETQR",
    status: "DANG_XU_LY",
  },
  {
    orderCode: "KV-2026-9450",
    createdAt: "2026-11-15T14:15:00Z",
    customerName: "Trần Văn Bình",
    phone: "091 8888 920",
    address: "88 Tam Trinh, Q. Hoàng Mai, Hà Nội",
    vinNote: "Toyota Corolla Cross 1.8L (2022)",
    items: [
      { name: "Cặp Phuộc Nhún Giảm Xóc Trước KYB Excel-G", oem: "48510-0D590", quantity: 1, price: 1650000 },
    ],
    totalAmount: 1650000,
    paymentMethod: "COD",
    status: "DANG_GIAO_2H",
  },
  {
    orderCode: "KV-2026-9110",
    createdAt: "2026-11-14T09:00:00Z",
    customerName: "Gara Quang Vũ",
    phone: "090 9999 112",
    address: "235 Quốc Lộ 13, TP. Thủ Đức, TP.HCM",
    vinNote: "Mazda 3 (2020) 1.5L",
    items: [
      { name: "Lốc Lạnh Điều Hòa Denso 10S11C Chuẩn Hãng", oem: "88310-0D330", quantity: 1, price: 4100000 },
    ],
    totalAmount: 4100000,
    paymentMethod: "VIETQR",
    status: "HOAN_THANH",
  },
];

const INITIAL_PARTS: InventoryPart[] = [
  {
    id: "p1",
    oem: "04465-0D150",
    name: "Bộ má phanh đĩa trước chuẩn OEM",
    brand: "Denso Japan",
    compatible: "Toyota Vios 2014-2023, Yaris",
    location: "HCM-A2-K03",
    stock: 45,
    minThreshold: 10,
    price: 450000,
  },
  {
    id: "p2",
    oem: "90919-01253",
    name: "Bugi Iridium Chân Dài Denso SC20HR11",
    brand: "Denso Japan",
    compatible: "Toyota Vios, Altis, Corolla Cross",
    location: "HCM-B1-K08",
    stock: 120,
    minThreshold: 20,
    price: 220000,
  },
  {
    id: "p3",
    oem: "17801-0Y040",
    name: "Lọc gió động cơ High-Flow chống ẩm",
    brand: "Bosch Germany",
    compatible: "Toyota Vios, Altis (2016-2023)",
    location: "HN-C3-K12",
    stock: 8,
    minThreshold: 15,
    price: 180000,
  },
  {
    id: "p4",
    oem: "88310-0D330",
    name: "Lốc lạnh máy nén điều hòa Denso 10S11C",
    brand: "Denso Japan",
    compatible: "Toyota Vios, Yaris (2018-2022)",
    location: "HCM-D1-K02",
    stock: 15,
    minThreshold: 5,
    price: 4850000,
  },
  {
    id: "p5",
    oem: "48510-0D590",
    name: "Cặp phuộc nhún giảm xóc trước KYB Excel-G",
    brand: "KYB Japan",
    compatible: "Toyota Vios 2018-2023",
    location: "HN-A1-K05",
    stock: 6,
    minThreshold: 8,
    price: 1650000,
  },
];

const DEFAULT_NOTIFICATIONS: AdminNotification[] = [
  {
    id: "notif-1",
    type: "order",
    title: "Đơn hàng mới KV-2026-9812 cần đối soát số VIN",
    message: "Gara AutoCare đặt bộ má phanh trước Denso cho Toyota Vios 2021 (VIN: RL4BA12E0J1234567).",
    created_at: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    is_read: false,
    link_tab: "orders",
  },
  {
    id: "notif-2",
    type: "inventory",
    title: "Cảnh báo tồn kho: Bugi Iridium Denso SC20HR11",
    message: "Số lượng tồn kho thực tế chỉ còn 4 chiếc, dưới ngưỡng an toàn tối thiểu (10 chiếc).",
    created_at: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    is_read: false,
    link_tab: "inventory",
  },
  {
    id: "notif-3",
    type: "b2b",
    title: "Yêu cầu cấp hạn mức công nợ từ Gara Auto Spa Hà Nội",
    message: "Gara gửi hồ sơ đăng ký mạng lưới B2B và xin hạn mức công nợ ban đầu 50 triệu đồng.",
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    is_read: false,
    link_tab: "b2b",
  },
  {
    id: "notif-4",
    type: "maintenance",
    title: "Lịch nhắc bảo dưỡng định kỳ: Toyota Fortuner 2.4L Diesel",
    message: "Khách hàng Nguyễn Văn Khách sắp đến mốc bảo dưỡng cấp lớn 40.000 km.",
    created_at: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
    is_read: true,
    link_tab: "vehicles",
  },
  {
    id: "notif-5",
    type: "system",
    title: "Đã cập nhật cấu hình website & chân trang",
    message: "Hotline và 4 trụ cột cam kết dịch vụ đã được cập nhật thành công lên hệ thống.",
    created_at: new Date(Date.now() - 1000 * 60 * 720).toISOString(),
    is_read: true,
    link_tab: "settings",
  },
];

// AdminDashboard composes decoupled operation modules for warehouse, fitment, and orders.
export default function AdminDashboard() {
  const dict = getDictionary("vi");
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-400 text-xs antialiased">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-2xl text-center max-w-xs w-full space-y-4">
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

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dict = getDictionary("vi");
  const { admin, isLoading, hydrateFromCache, fetchAdmin, logout } = useAdminAuth();

  const urlTab = searchParams.get("tab") as AdminTab | null;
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
  const [parts, setParts] = useState<InventoryPart[]>(INITIAL_PARTS);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const activeTabRef = useRef<AdminTab>(activeTab);

  const [printingOrder, setPrintingOrder] = useState<AdminOrder | null>(null);
  const [showAddPartModal, setShowAddPartModal] = useState(false);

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

  useEffect(() => {
    if (!admin) return;
    refreshUnreadChatCount();

    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    const es = new EventSource(`${getApiUrl()}/admin/chat/stream`, { withCredentials: true });
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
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
            msg.message_type === "ORDER_CARD" ? `#${msg.order_code}` : msg.content;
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
    };
    return () => es.close();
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

  useEffect(() => {
    hydrateFromCache();
    fetchAdmin().then((res) => {
      if (!res) {
        window.location.replace("/dang-nhap");
      } else {
        adminNotificationsApi
          .list()
          .then((r) => {
            if (r?.notifications) setNotifications(r.notifications as AdminNotification[]);
          })
          .catch(() => {});
      }
    });
  }, [fetchAdmin]);

  // Fetch overview analytics data only after admin session is verified
  useEffect(() => {
    if (!admin) return;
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
    if (!admin) return;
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
    await logout();
    toast.info(dict.toast.logoutInfo);
    router.push("/dang-nhap");
  };

  const handleMarkAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: !n.is_read } : n)));
    try {
      await adminNotificationsApi.toggleRead(id);
      toast.info(dict.toast.notificationsUpdated);
    } catch {
      // Revert silently if failed
    }
  };

  const handleMarkAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await adminNotificationsApi.markAllRead();
      toast.success(dict.toast.notificationsUpdated);
    } catch {}
  };

  const handleDeleteNotification = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await adminNotificationsApi.deleteOne(id);
    } catch {}
  };

  const handleDeleteAllNotifications = async () => {
    setNotifications([]);
    try {
      await adminNotificationsApi.deleteAll();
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

  const handleAddPart = (newPart: InventoryPart) => {
    setParts([newPart, ...parts]);
    toast.success(dict.toast.partAdded);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-slate-400 text-xs antialiased">
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-2xl text-center max-w-xs w-full space-y-4">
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
        onTabChange={handleTabChange}
        pendingOrdersCount={orders.filter((o) => o.status === "DANG_XU_LY").length}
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
          pendingOrdersCount={orders.filter((o) => o.status === "DANG_XU_LY").length}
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
            />
          )}

          {activeTab === "notifications" && (
            <NotificationsManager
              dict={dict}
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
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => handleSubTabChange("fitment")}
                  className={`px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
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
                  className={`px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                    vehicleSubTab === "vehicles"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {dict.fitment.tabVehicles}
                </button>
                <button
                  type="button"
                  onClick={() => handleSubTabChange("brands")}
                  className={`px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                    vehicleSubTab === "brands"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {dict.fitment.tabBrands}
                </button>
                <button
                  type="button"
                  onClick={() => handleSubTabChange("maintenance")}
                  className={`px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer ${
                    vehicleSubTab === "maintenance"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200"
                  }`}
                >
                  {dict.fitment.tabMaintenance}
                </button>
              </div>

              {vehicleSubTab === "fitment" && (
                <FitmentMatrixTable
                  dict={dict}
                  parts={parts}
                  onOpenAddModal={() => setShowAddPartModal(true)}
                />
              )}
              {vehicleSubTab === "vehicles" && <VehiclesManager dict={dict} />}
              {vehicleSubTab === "brands" && <BrandsManager dict={dict} />}
              {vehicleSubTab === "maintenance" && <MaintenanceScheduleManager dict={dict} />}
            </div>
          )}

          {activeTab === "categories" && <CategoriesManager dict={dict} />}

          {activeTab === "inventory" && <InventoryTable dict={dict} />}

          {activeTab === "b2b" && <GaragesTable dict={dict} />}

          {activeTab === "users" && <UsersManager dict={dict} />}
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

          {activeTab === "settings" && <SiteSettingsManager dict={dict} />}
        </main>
      </div>

      <PackingSlipModal
        dict={dict}
        order={printingOrder}
        onClose={() => setPrintingOrder(null)}
      />

      <AddPartModal
        dict={dict}
        isOpen={showAddPartModal}
        onClose={() => setShowAddPartModal(false)}
        onAddPart={handleAddPart}
      />
    </div>
  );
}
