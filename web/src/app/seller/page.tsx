"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ClipboardList,
  ExternalLink,
  Loader2,
  MessageCircle,
  Package,
  ShieldAlert,
  Store,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import {
  createSellerProduct,
  deleteSellerProduct,
  getMySeller,
  listSellerOrders,
  listSellerProducts,
  SellerApiError,
  updateSellerOrderStatus,
  updateSellerProduct,
  type Seller,
  type SellerOrder,
  type SellerProduct,
  type UpsertSellerProductPayload,
} from "@/lib/sellerApi";
import { toast } from "@/components/ui/ToastProvider";
import SellerShell from "@/features/seller/SellerShell";
import SellerProductsTab from "@/features/seller/SellerProductsTab";
import SellerOrdersTab from "@/features/seller/SellerOrdersTab";
import SellerChatTab from "@/features/seller/SellerChatTab";

type PortalTab = "products" | "orders" | "chat";

// SellerPortalPage provides approved sellers with product CRUD and order fulfillment workflows.
export default function SellerPortalPage() {
  const dict = getDictionary("vi");
  const t = dict.seller;
  const p = t.portal;

  const [tab, setTab] = useState<PortalTab>("products");
  const [seller, setSeller] = useState<Seller | null>(null);
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [orderStatus, setOrderStatus] = useState<string>("ALL");

  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState("");

  const fetchProducts = useCallback(async () => {
    setLoadingProducts(true);
    setError("");
    try {
      const res = await listSellerProducts();
      setProducts(res.items || []);
      setForbidden(false);
    } catch (err) {
      if (err instanceof SellerApiError && (err.status === 401 || err.status === 403)) {
        setForbidden(true);
      } else {
        setError(err instanceof Error ? err.message : t.common.errorGeneric);
      }
    } finally {
      setLoadingProducts(false);
    }
  }, [t.common.errorGeneric]);

  const fetchOrders = useCallback(
    async (status: string) => {
      setLoadingOrders(true);
      setError("");
      try {
        const res = await listSellerOrders(status);
        setOrders(res.items || []);
        setForbidden(false);
      } catch (err) {
        if (err instanceof SellerApiError && (err.status === 401 || err.status === 403)) {
          setForbidden(true);
        } else {
          setError(err instanceof Error ? err.message : t.common.errorGeneric);
        }
      } finally {
        setLoadingOrders(false);
      }
    },
    [t.common.errorGeneric]
  );

  useEffect(() => {
    getMySeller()
      .then((s) => setSeller(s))
      .catch(() => {
        // Seller summary header is optional; product call handles access gating.
      });
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    if (tab === "orders" && !forbidden) {
      fetchOrders(orderStatus);
    }
  }, [tab, orderStatus, forbidden, fetchOrders]);

  const handleSaveProduct = async (payload: UpsertSellerProductPayload, id?: string) => {
    if (id) {
      await updateSellerProduct(id, payload);
      toast.success(p.saveSuccess);
    } else {
      await createSellerProduct(payload);
      toast.success(p.createSuccess);
    }
    await fetchProducts();
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await deleteSellerProduct(id);
      toast.success(p.deleteSuccess);
      await fetchProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.common.errorGeneric);
    }
  };

  const handleOrderTransition = async (code: string, nextStatus: string) => {
    try {
      await updateSellerOrderStatus(code, nextStatus);
      toast.success(p.orderStatusSuccess);
      await fetchOrders(orderStatus);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.common.errorGeneric);
    }
  };

  return (
    <SellerShell breadcrumbs={[{ label: p.breadcrumb }]}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-900 p-6 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <Store className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {seller?.shop_name || p.title}
              </h1>
              <p className="text-sm text-slate-300">{p.subtitle}</p>
            </div>
          </div>
          {seller?.slug && !forbidden && (
            <Link
              href={`/shop/${seller.slug}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-600 px-4 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <ExternalLink className="h-4 w-4" />
              {p.viewShopLink}
            </Link>
          )}
        </header>

        {forbidden ? (
          <div className="rounded-xl border border-amber-200 bg-white p-8 text-center">
            <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-amber-600" />
            <h2 className="text-lg font-bold text-slate-900">{p.forbiddenTitle}</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">{p.forbiddenDesc}</p>
            <Link
              href="/ban-hang/dang-ky"
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {p.goToOnboarding}
            </Link>
          </div>
        ) : loadingProducts && !products.length && tab === "products" ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-600">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-slate-500" />
            {t.common.loading}
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div
              role="tablist"
              aria-label={p.breadcrumb}
              className="flex gap-2 border-b border-slate-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "products"}
                onClick={() => setTab("products")}
                className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  tab === "products"
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Package className="h-4 w-4" />
                {p.tabProducts}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "orders"}
                onClick={() => setTab("orders")}
                className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  tab === "orders"
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <ClipboardList className="h-4 w-4" />
                {p.tabOrders}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "chat"}
                onClick={() => setTab("chat")}
                className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  tab === "chat"
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                {dict.multiChat.tabSeller}
              </button>
            </div>

            {tab === "products" ? (
              <SellerProductsTab
                products={products}
                loading={loadingProducts}
                onRefresh={fetchProducts}
                onSave={handleSaveProduct}
                onDelete={handleDeleteProduct}
              />
            ) : tab === "orders" ? (
              <SellerOrdersTab
                orders={orders}
                loading={loadingOrders}
                statusFilter={orderStatus}
                onFilterChange={setOrderStatus}
                onRefresh={() => fetchOrders(orderStatus)}
                onTransition={handleOrderTransition}
              />
            ) : (
              <SellerChatTab />
            )}
          </>
        )}
      </div>
    </SellerShell>
  );
}
