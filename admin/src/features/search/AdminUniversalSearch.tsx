"use client";

import { useState, useEffect, useRef } from "react";
import {
  Search,
  X,
  Boxes,
  ClipboardCheck,
  Car,
  Compass,
  ArrowRight,
  Loader2,
  Tag,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { AdminTab } from "@/components/layout/AdminSidebar";
import type { AdminOrder } from "@/features/orders/PackingSlipModal";
import type { InventoryPart } from "@/features/fitment/FitmentMatrixTable";
import {
  adminProductApi,
  adminVehicleApi,
  AdminProduct,
  AdminVehicle,
} from "@/lib/api";

interface AdminUniversalSearchProps {
  dict: ReturnType<typeof getDictionary>;
  orders: AdminOrder[];
  parts: InventoryPart[];
  onNavigateTab: (tab: AdminTab, subTab?: string) => void;
  onSelectOrder?: (order: AdminOrder) => void;
}

// AdminUniversalSearch provides debounced live API search across products, vehicles, orders, and navigation.
export default function AdminUniversalSearch({
  dict,
  orders,
  parts,
  onNavigateTab,
  onSelectOrder,
}: AdminUniversalSearchProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const [liveProducts, setLiveProducts] = useState<AdminProduct[]>([]);
  const [liveVehicles, setLiveVehicles] = useState<AdminVehicle[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global hotkey listener for Cmd+K and Ctrl+K shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      } else if (e.key === "Escape") {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Dismiss dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced API query execution to avoid backend traffic spikes
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLiveProducts([]);
      setLiveVehicles([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const [prodRes, vehRes] = await Promise.allSettled([
          adminProductApi.getProducts({ search: trimmed, limit: 6 }),
          adminVehicleApi.getVehicles(trimmed),
        ]);

        if (prodRes.status === "fulfilled" && prodRes.value.products) {
          setLiveProducts(prodRes.value.products);
        } else {
          setLiveProducts([]);
        }

        if (vehRes.status === "fulfilled" && vehRes.value.vehicles) {
          setLiveVehicles(vehRes.value.vehicles.slice(0, 4));
        } else {
          setLiveVehicles([]);
        }
      } catch {
        // Fallback to empty live results
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  const normalized = query.trim().toLowerCase();

  // Filter local memory orders by code, customer, phone, or VIN
  const matchedOrders = normalized
    ? orders
        .filter(
          (o) =>
            o.orderCode.toLowerCase().includes(normalized) ||
            o.customerName.toLowerCase().includes(normalized) ||
            o.phone.toLowerCase().includes(normalized) ||
            o.vinNote.toLowerCase().includes(normalized) ||
            o.address.toLowerCase().includes(normalized)
        )
        .slice(0, 4)
    : [];

  // Filter memory inventory parts if live products returned empty
  const fallbackMatchedParts =
    normalized && liveProducts.length === 0
      ? parts
          .filter(
            (p) =>
              p.name.toLowerCase().includes(normalized) ||
              p.oem.toLowerCase().includes(normalized) ||
              p.brand.toLowerCase().includes(normalized) ||
              p.location.toLowerCase().includes(normalized) ||
              p.compatible.toLowerCase().includes(normalized)
          )
          .slice(0, 5)
      : [];

  // Administrative route shortcuts based on localized navigation labels
  const navigationItems = [
    { key: "orders" as AdminTab, label: dict.nav.orders },
    { key: "notifications" as AdminTab, label: dict.nav.notifications },
    { key: "vehicles" as AdminTab, label: dict.nav.vehicles },
    { key: "inventory" as AdminTab, label: dict.nav.inventory },
    { key: "b2b" as AdminTab, label: dict.nav.b2b },
    { key: "banners" as AdminTab, label: dict.nav.banners },
    { key: "analytics" as AdminTab, label: dict.nav.analytics },
    { key: "settings" as AdminTab, label: dict.nav.settings },
  ];

  const matchedNavigation = normalized
    ? navigationItems
        .filter((n) => n.label.toLowerCase().includes(normalized))
        .slice(0, 3)
    : [];

  const totalMatches =
    liveProducts.length +
    fallbackMatchedParts.length +
    matchedOrders.length +
    liveVehicles.length +
    matchedNavigation.length;

  const handleSelectNav = (tab: AdminTab, subTab?: string) => {
    onNavigateTab(tab, subTab);
    setIsOpen(false);
  };

  const handleSelectOrder = (order: AdminOrder) => {
    onNavigateTab("orders");
    if (onSelectOrder) onSelectOrder(order);
    setIsOpen(false);
  };

  const handleQuickTagClick = (tag: string) => {
    setQuery(tag);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Search Input Container */}
      <div className="relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={dict.topbar.searchPlaceholder}
          className="w-full pl-9 pr-9 xl:pr-16 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white transition"
        />

        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {isSearching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
              title={dict.topbar.clearSearch}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="hidden xl:inline px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-400 border border-slate-200 bg-white">
              ⌘K
            </span>
          )}
        </div>
      </div>

      {/* Autocomplete Dropdown Attached Directly Below Input */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-lg shadow-md border border-slate-200 overflow-hidden max-h-[460px] overflow-y-auto divide-y divide-slate-100">
          {!normalized ? (
            /* Quick Suggestions When Empty */
            <div className="p-4 space-y-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                {dict.topbar.searchHint}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {parts.slice(0, 4).map((part) => (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => handleQuickTagClick(part.oem)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 transition cursor-pointer"
                  >
                    <Tag className="h-3 w-3 text-slate-400" />
                    <span>{part.oem}</span>
                  </button>
                ))}
                {orders.slice(0, 2).map((ord) => (
                  <button
                    key={ord.orderCode}
                    type="button"
                    onClick={() => handleQuickTagClick(ord.orderCode)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-700 transition cursor-pointer"
                  >
                    <ClipboardCheck className="h-3 w-3 text-slate-400" />
                    <span>{ord.orderCode}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : isSearching ? (
            /* Loading State */
            <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              <span>{dict.topbar.searching}</span>
            </div>
          ) : totalMatches === 0 ? (
            /* Empty State */
            <div className="p-8 text-center text-xs text-slate-500">
              <p className="font-bold text-slate-700 mb-1">
                {dict.topbar.noResults} &ldquo;{query}&rdquo;
              </p>
              <p className="text-[11px] text-slate-400">
                {dict.topbar.searchInstruction}
              </p>
            </div>
          ) : (
            /* Grouped Results */
            <div className="p-2 space-y-3">
              {/* Group 1: Products & Spare Parts from Live API */}
              {(liveProducts.length > 0 || fallbackMatchedParts.length > 0) && (
                <div>
                  <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Boxes className="h-3.5 w-3.5 text-sky-600" />
                    <span>
                      {dict.topbar.groupParts} (
                      {liveProducts.length > 0 ? liveProducts.length : fallbackMatchedParts.length}
                      )
                    </span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {liveProducts.length > 0
                      ? liveProducts.map((prod) => (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => handleSelectNav("inventory")}
                            className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-slate-900 group-hover:text-sky-700 truncate">
                                  {prod.name}
                                </span>
                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-100 shrink-0">
                                  {prod.oem_number}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-0.5">
                                <span>{prod.brand_name || prod.grade}</span>
                                <span>•</span>
                                <span className="font-semibold text-emerald-700">
                                  {dict.topbar.stockCount}: {prod.stock_quantity}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-xs text-slate-900">
                                {new Intl.NumberFormat("vi-VN").format(prod.retail_price)} đ
                              </div>
                              <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-600 ml-auto mt-0.5" />
                            </div>
                          </button>
                        ))
                      : fallbackMatchedParts.map((part) => (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => handleSelectNav("inventory")}
                            className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition cursor-pointer group"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-slate-900 group-hover:text-sky-700 truncate">
                                  {part.name}
                                </span>
                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-100 shrink-0">
                                  {part.oem}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-0.5">
                                <span>{part.brand}</span>
                                <span>•</span>
                                <span>
                                  {dict.topbar.binLocation}: {part.location}
                                </span>
                                <span>•</span>
                                <span className="font-semibold text-emerald-700">
                                  {dict.topbar.stockCount}: {part.stock}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-xs text-slate-900">
                                {new Intl.NumberFormat("vi-VN").format(part.price)} đ
                              </div>
                              <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-600 ml-auto mt-0.5" />
                            </div>
                          </button>
                        ))}
                  </div>
                </div>
              )}

              {/* Group 2: Orders & VIN Numbers */}
              {matchedOrders.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{dict.topbar.groupOrders} ({matchedOrders.length})</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {matchedOrders.map((order) => (
                      <button
                        key={order.orderCode}
                        type="button"
                        onClick={() => handleSelectOrder(order)}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition cursor-pointer group"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-xs text-sky-700">
                              {order.orderCode}
                            </span>
                            <span className="font-bold text-xs text-slate-900">
                              {order.customerName}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              ({order.phone})
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {order.vinNote}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              order.status === "DANG_XU_LY"
                                ? "bg-amber-100 text-amber-800"
                                : order.status === "DANG_GIAO_2H"
                                ? "bg-sky-100 text-sky-800"
                                : order.status === "DA_HUY"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Group 3: Live Vehicles from Database */}
              {liveVehicles.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Car className="h-3.5 w-3.5 text-blue-600" />
                    <span>{dict.topbar.groupVehicles} ({liveVehicles.length})</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {liveVehicles.map((vehicle) => (
                      <button
                        key={vehicle.id}
                        type="button"
                        onClick={() => handleSelectNav("vehicles", "fitment")}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition cursor-pointer group"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-xs text-slate-900 group-hover:text-sky-700">
                            {vehicle.make} {vehicle.model}
                          </span>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            {dict.topbar.yearPrefix} {vehicle.year_from} - {vehicle.year_to} •{" "}
                            {dict.topbar.enginePrefix} {vehicle.engine}
                          </span>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-600" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Group 4: Navigation Shortcuts */}
              {matchedNavigation.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Compass className="h-3.5 w-3.5 text-slate-600" />
                    <span>{dict.topbar.groupNavigation} ({matchedNavigation.length})</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {matchedNavigation.map((nav) => (
                      <button
                        key={nav.key}
                        type="button"
                        onClick={() => handleSelectNav(nav.key)}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-3 transition cursor-pointer group"
                      >
                        <span className="font-bold text-xs text-slate-800 group-hover:text-sky-700">
                          {dict.topbar.openPagePrefix} {nav.label}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-600" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
