"use client";

import { useState } from "react";
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  ClipboardCheck,
  Users,
  Wrench,
  Sliders,
  Trash2,
  CheckCheck,
  ArrowRight,
  Filter,
  X,
  Clock,
  Search,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AdminTab } from "@/components/layout/AdminSidebar";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  matchesDateRange,
} from "@/components/ui/DateRangeFilter";

export interface AdminNotification {
  id: string;
  type: "order" | "inventory" | "b2b" | "maintenance" | "system";
  title: string;
  message: string;
  created_at: string;
  is_read: boolean;
  link_tab?: AdminTab;
}

interface NotificationsManagerProps {
  dict: ReturnType<typeof getDictionary>;
  notifications: AdminNotification[];
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onDeleteNotification: (id: string) => void;
  onDeleteAll: () => void;
  onNavigateTab: (tab: AdminTab) => void;
}

// NotificationsManager delivers enterprise operations alerts with read/unread filtering.
export default function NotificationsManager({
  dict,
  notifications,
  onMarkAsRead,
  onMarkAllAsRead,
  onDeleteNotification,
  onDeleteAll,
  onNavigateTab,
}: NotificationsManagerProps) {
  const [filterStatus, setFilterStatus] = useState<"all" | "unread" | "read">("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [selectedNotif, setSelectedNotif] = useState<AdminNotification | null>(null);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const readCount = notifications.filter((n) => n.is_read).length;

  const filteredNotifications = notifications.filter((n) => {
    if (filterStatus === "unread" && n.is_read) return false;
    if (filterStatus === "read" && !n.is_read) return false;
    if (filterType !== "all" && n.type !== filterType) return false;
    if (!matchesDateRange(n.created_at, dateRange)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      if (!n.title.toLowerCase().includes(q) && !n.message.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  const getTypeIcon = (type: AdminNotification["type"]) => {
    switch (type) {
      case "order":
        return <ClipboardCheck className="h-4 w-4 text-sky-600" />;
      case "inventory":
        return <AlertTriangle className="h-4 w-4 text-amber-600" />;
      case "b2b":
        return <Users className="h-4 w-4 text-blue-600" />;
      case "maintenance":
        return <Wrench className="h-4 w-4 text-emerald-600" />;
      case "system":
        return <Sliders className="h-4 w-4 text-slate-600" />;
    }
  };

  const getTypeName = (type: AdminNotification["type"]) => {
    switch (type) {
      case "order":
        return dict.notifications.typeOrder;
      case "inventory":
        return dict.notifications.typeInventory;
      case "b2b":
        return dict.notifications.typeB2b;
      case "maintenance":
        return dict.notifications.typeMaintenance;
      case "system":
        return dict.notifications.typeSystem;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header controls with unread counter and bulk actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Bell className="h-5 w-5 text-sky-600" />
              <span>{dict.notifications.title}</span>
            </h2>

            {unreadCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                <span>{unreadCount} {dict.notifications.tabUnread.toLowerCase()}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>{dict.notifications.tabRead}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">{dict.notifications.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllAsRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs border border-slate-200 shadow-2xs transition cursor-pointer"
            >
              <CheckCheck className="h-4 w-4 text-sky-600" />
              <span>{dict.notifications.markAllAsRead}</span>
            </button>
          )}

          {notifications.length > 0 && (
            <button
              type="button"
              onClick={onDeleteAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 font-bold text-xs transition cursor-pointer"
              title={dict.notifications.deleteAll}
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">{dict.notifications.deleteAll}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs, Search & Date Range */}
      <div className="space-y-3 bg-white p-3 rounded-xl border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Status Tabs: All, Unread, Read */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setFilterStatus("all")}
              className={`px-3 py-1 text-xs font-bold rounded-md transition cursor-pointer ${
                filterStatus === "all"
                  ? "bg-white text-slate-900"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {dict.notifications.tabAll} ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus("unread")}
              className={`px-3 py-1 text-xs font-bold rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                filterStatus === "unread"
                  ? "bg-white text-slate-900"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{dict.notifications.tabUnread}</span>
              {unreadCount > 0 && (
                <span className="h-4 px-1.5 rounded-full bg-amber-500 text-[10px] font-black text-slate-950 flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus("read")}
              className={`px-3 py-1 text-xs font-bold rounded-md transition cursor-pointer ${
                filterStatus === "read"
                  ? "bg-white text-slate-900"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {dict.notifications.tabRead} ({readCount})
            </button>
          </div>

          {/* Search Keyword */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 py-1.5 sm:w-64 transition">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={dict.filters.searchKeyword}
              className="w-full text-xs bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-slate-800 placeholder-slate-400"
            />
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-slate-100">
          {/* Category Filters */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            <Filter className="h-3.5 w-3.5 text-slate-400 shrink-0 mr-1" />
            {[
              { id: "all", label: dict.notifications.filterAll },
              { id: "order", label: dict.notifications.typeOrder },
              { id: "inventory", label: dict.notifications.typeInventory },
              { id: "b2b", label: dict.notifications.typeB2b },
              { id: "maintenance", label: dict.notifications.typeMaintenance },
              { id: "system", label: dict.notifications.typeSystem },
            ].map((type) => (
              <button
                key={type.id}
                type="button"
                onClick={() => setFilterType(type.id)}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md shrink-0 transition cursor-pointer ${
                  filterType === type.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {type.label}
              </button>
            ))}
          </div>

          <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} />
        </div>
      </div>

      {/* Notifications List */}
      {filteredNotifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
            <Bell className="h-6 w-6" />
          </div>
          <p className="text-xs font-bold text-slate-600">{dict.notifications.emptyState}</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {filteredNotifications.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (!n.is_read) onMarkAsRead(n.id);
                setSelectedNotif(n);
              }}
              className={`px-4 sm:px-5 py-3.5 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                !n.is_read ? "bg-sky-50/35 hover:bg-sky-50/60" : "bg-white hover:bg-slate-50"
              }`}
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <span
                  className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                    !n.is_read ? "bg-sky-600" : "bg-slate-300"
                  }`}
                />

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <h3
                      className={`text-sm leading-snug ${
                        !n.is_read ? "font-semibold text-slate-900" : "font-medium text-slate-700"
                      }`}
                    >
                      {n.title}
                    </h3>
                    <span className="text-[11px] font-medium text-slate-500">
                      • {getTypeName(n.type)}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {new Date(n.created_at).toLocaleString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{n.message}</p>
                </div>
              </div>

              <div
                className="flex items-center gap-1 shrink-0 self-end sm:self-center"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!n.is_read) onMarkAsRead(n.id);
                    setSelectedNotif(n);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-sky-700 hover:bg-sky-50 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <span>{dict.notifications.viewDetails}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onMarkAsRead(n.id)}
                  title={n.is_read ? dict.notifications.markAsUnread : dict.notifications.markAsRead}
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    !n.is_read
                      ? "text-sky-700 hover:bg-sky-50"
                      : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteNotification(n.id)}
                  title={dict.notifications.deleteAll}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Notification Detail Modal */}
      {selectedNotif && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center shrink-0">
                  {getTypeIcon(selectedNotif.type)}
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    {getTypeName(selectedNotif.type)}
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1">
                    <Clock className="h-3 w-3" />
                    <span>
                      {new Date(selectedNotif.created_at).toLocaleString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-base font-black text-slate-900 leading-snug">
                {selectedNotif.title}
              </h3>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                {selectedNotif.message}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                {dict.notifications.closeDetail}
              </button>
              {selectedNotif.link_tab && (
                <button
                  type="button"
                  onClick={() => {
                    const tab = selectedNotif.link_tab!;
                    setSelectedNotif(null);
                    onNavigateTab(tab);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition cursor-pointer shadow-xs"
                >
                  <span>{dict.notifications.goToSection}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
