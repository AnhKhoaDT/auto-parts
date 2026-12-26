"use client";

import { useB2B } from "@/features/settings/useB2B";
import ModerationQueue from "@/features/compliance/ModerationQueue";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { useEffect, useState } from "react";
import { Boxes, Minus, Plus, Download, Search, X, Save, Filter, Upload } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  adminInventoryApi,
  adminCategoryApi,
  adminBrandApi,
  adminMediaApi,
  AdminProduct,
  AdminCategory,
  AdminBrand,
} from "@/lib/api";
import ProductTiersModal from "./ProductTiersModal";
import ImportProductsModal from "../fitment/ImportProductsModal";
import { exportToCsv } from "@/lib/exportCsv";
import { apiErrorMessage } from "./apiErrorMessage";
import Pagination from "@/components/ui/Pagination";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import { listShops, managingAsSeller } from "@/lib/api";

interface InventoryTableProps {
  dict: ReturnType<typeof getDictionary>;
}

// InventoryTable manages real PostgreSQL warehouse inventory, bin locations, filtering, and CRUD.
export default function InventoryTable({ dict }: InventoryTableProps) {
  const b2b = useB2B();
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [shopFilter, setShopFilter] = useState("");
  const [shops, setShops] = useState<Array<{ id: string; shop_name: string }>>([]);
  const [brandFilter, setBrandFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [tierModalProduct, setTierModalProduct] = useState<AdminProduct | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const [formOem, setFormOem] = useState("");
  const [formSku, setFormSku] = useState("");
  const [formName, setFormName] = useState("");
  const [formBrandId, setFormBrandId] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formLocation, setFormLocation] = useState("HCM-A1-K01");
  const [formRetailPrice, setFormRetailPrice] = useState(0);
  const [formWholesalePrice, setFormWholesalePrice] = useState(0);
  const [formOriginalPrice, setFormOriginalPrice] = useState(0);
  const [formStock, setFormStock] = useState(0);
  const [formMinThreshold, setFormMinThreshold] = useState(10);
  const [formWarrantyMonths, setFormWarrantyMonths] = useState(12);
  const [formImageUrl, setFormImageUrl] = useState("");
  const [formVideoUrl, setFormVideoUrl] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<{ url: string; title: string } | null>(null);


  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  const resolveVideoSource = (
    rawUrl: string
  ): { kind: "embed" | "video" | "external"; src: string } => {
    const clean = rawUrl.trim();
    try {
      const u = new URL(clean);
      const host = u.hostname.replace(/^www\./, "");
      if (host === "youtu.be") {
        const id = u.pathname.slice(1).split("/")[0];
        if (id) return { kind: "embed", src: `https://www.youtube.com/embed/${id}` };
      } else if (host === "youtube.com" || host === "m.youtube.com") {
        const id =
          u.pathname === "/watch"
            ? u.searchParams.get("v") || ""
            : u.pathname.startsWith("/shorts/") || u.pathname.startsWith("/embed/")
            ? u.pathname.split("/")[2] || ""
            : "";
        if (id) return { kind: "embed", src: `https://www.youtube.com/embed/${id}` };
      } else if (host === "tiktok.com" || host === "m.tiktok.com") {
        const match = u.pathname.match(/\/video\/(\d+)/);
        if (match?.[1]) return { kind: "embed", src: `https://www.tiktok.com/embed/v2/${match[1]}` };
      } else if (host === "vt.tiktok.com" || host === "vm.tiktok.com") {
        return { kind: "external", src: clean };
      } else if (host === "facebook.com" || host === "m.facebook.com" || host === "fb.watch") {
        return {
          kind: "embed",
          src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(clean)}&show_text=false`,
        };
      }
    } catch {
      // Fall back to HTML5 video tag
    }
    return { kind: "video", src: clean };
  };

  const loadProducts = (targetPage = page) => {
    setLoading(true);
    setLoadFailed(false);
    adminInventoryApi
      .getProducts({
        sellerId: shopFilter || undefined,
        categoryId: categoryFilter || undefined,
        stockStatus: stockFilter !== "ALL" ? stockFilter : undefined,
        search: search.trim() || undefined,
        page: targetPage,
        limit: 50,
      })
      .then((res) => {
        setProducts(res.products || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    adminCategoryApi.getCategories().then((r) => setCategories(r.categories || [])).catch(() => {});
    adminBrandApi.getBrands().then((r) => setBrands(r.brands || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadProducts(page);
  }, [page, categoryFilter, stockFilter, shopFilter]);

  // Only admin can look across shops; a shop is already limited to its own stock.
  useEffect(() => {
    if (!managingAsSeller()) listShops().then(setShops).catch(() => {});
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) setPage(1);
    else loadProducts(1);
  };

  const handleAdjustStock = async (product: AdminProduct, delta: number) => {
    try {
      const res = await adminInventoryApi.adjustStock(product.id, { delta });
      if (res.product) {
        setProducts((prev) => prev.map((p) => (p.id === product.id ? res.product : p)));
        toast.info(dict.toast.stockAdjusted);
      }
    } catch {
      toast.error(dict.inventory.errorToast);
    }
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormOem("");
    setFormSku("");
    setFormName("");
    setFormBrandId(brands[0]?.id || "");
    setFormCategoryId(categories[0]?.id || "");
    setFormLocation("HCM-A1-K01");
    setFormRetailPrice(0);
    setFormWholesalePrice(0);
    setFormOriginalPrice(0);
    setFormStock(10);
    setFormMinThreshold(10);
    setFormWarrantyMonths(12);
    setFormImageUrl("");
    setFormVideoUrl("");
    setIsModalOpen(true);
  };

  const openEditModal = (p: AdminProduct) => {
    setEditingProduct(p);
    setFormOem(p.oem_number);
    setFormSku(p.sku);
    setFormName(p.name);
    setFormBrandId(p.brand_id);
    setFormCategoryId(p.category_id);
    setFormLocation(p.warehouse_location || "HCM-A1-K01");
    setFormRetailPrice(p.retail_price);
    setFormWholesalePrice(p.wholesale_price);
    setFormOriginalPrice(p.original_price || 0);
    setFormStock(p.stock_quantity);
    setFormMinThreshold(p.min_stock_threshold ?? 10);
    setFormWarrantyMonths(p.warranty_months ?? 12);
    setFormImageUrl(p.image_url || "");
    setFormVideoUrl(p.video_url || "");
    setIsModalOpen(true);
  };

  const handleMediaUpload = async (file: File, target: "image" | "video") => {
    setUploadingMedia(true);
    try {
      const res = await adminMediaApi.upload(file, "products");
      if (target === "image") setFormImageUrl(res.url);
      else setFormVideoUrl(res.url);
      toast.success(dict.inventory.uploadSuccess);
    } catch {
      toast.error(dict.inventory.uploadError);
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formOem.trim() || !formSku.trim()) return;
    setSaving(true);
    try {
      const payload = {
        oem_number: formOem.trim(),
        sku: formSku.trim(),
        name: formName.trim(),
        brand_id: formBrandId,
        category_id: formCategoryId,
        warehouse_location: formLocation.trim(),
        retail_price: Number(formRetailPrice) || 0,
        wholesale_price: b2b ? Number(formWholesalePrice) || 0 : Math.min(Number(formWholesalePrice) || 0, Number(formRetailPrice) || 0),
        original_price: Number(formOriginalPrice) || 0,
        // An untouched stock field is left out so sales made meanwhile are not undone.
        stock_quantity: editingProduct && formStock === editingProduct.stock_quantity ? undefined : formStock,
        min_stock_threshold: Number(formMinThreshold),
        warranty_months: Number(formWarrantyMonths),
        image_url: editingProduct ? formImageUrl.trim() : formImageUrl.trim() || undefined,
        video_url: editingProduct ? formVideoUrl.trim() : formVideoUrl.trim() || undefined,
      };
      if (editingProduct) {
        await adminInventoryApi.updateProduct(editingProduct.id, payload);
      } else {
        await adminInventoryApi.createProduct(payload);
      }
      toast.success(dict.inventory.savedToast);
      setIsModalOpen(false);
      loadProducts(page);
    } catch (err) {
      toast.error(apiErrorMessage(err, dict.inventory.apiErrors, dict.inventory.errorToast));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm(dict.inventory.deleteConfirm)) return;
    try {
      await adminInventoryApi.deleteProduct(id);
      toast.success(dict.inventory.deletedToast);
      loadProducts(page);
    } catch {
      toast.error(dict.inventory.errorToast);
    }
  };

  const fetchAllForExport = async () => {
    const all: AdminProduct[] = [];
    for (let at = 1, pages = 1; at <= pages; at++) {
      const res = await adminInventoryApi.getProducts({
        sellerId: shopFilter || undefined,
        categoryId: categoryFilter || undefined,
        stockStatus: stockFilter !== "ALL" ? stockFilter : undefined,
        search: search.trim() || undefined,
        page: at,
        limit: 100,
      });
      all.push(...(res.products || []));
      pages = res.totalPages || 1;
    }
    return all.filter((p) => !brandFilter || p.brand_id === brandFilter);
  };

  const handleExportInventory = async () => {
    let all: AdminProduct[];
    try {
      all = await fetchAllForExport();
    } catch {
      toast.error(dict.inventory.loadError);
      return;
    }
    const headers = [
      dict.inventory.fieldOem,
      dict.inventory.fieldSku,
      dict.inventory.fieldName,
      dict.inventory.fieldCategory,
      dict.inventory.fieldLocation,
      dict.inventory.fieldStock,
      dict.inventory.fieldMinThreshold,
      dict.inventory.fieldRetailPrice,
    ];
    const rows = all.map((p) => [
      p.oem_number,
      p.sku,
      p.name,
      p.category_name || "",
      p.warehouse_location,
      p.stock_quantity,
      p.min_stock_threshold,
      p.retail_price,
    ]);
    const dateStr = new Date().toISOString().split("T")[0];
    exportToCsv(`KV-Ton-Kho-${dateStr}`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>{dict.inventory.title}</span>
          </h1>
          <p className="text-xs text-slate-500">{dict.inventory.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{dict.fitment.importExcel}</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.inventory.addPart}</span>
          </button>
          <button
            type="button"
            onClick={handleExportInventory}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-500 text-slate-700 hover:text-emerald-800 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            <span>{dict.orders.exportInventory}</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-3.5 rounded-lg border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-0 lg:min-w-[320px] max-w-md">
          <div className="flex items-center gap-2 flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.inventory.searchPlaceholder}
              className="w-full bg-transparent outline-hidden text-xs text-slate-800"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
          >
            {dict.audit.searchBtn}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 outline-hidden"
          >
            <option value="">{dict.inventory.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="">{dict.filters.allBrands}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {shops.length > 0 && (
            <select
              aria-label={dict.inventory.colShop}
              value={shopFilter}
              onChange={(e) => {
                setPage(1);
                setShopFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 outline-hidden"
            >
              <option value="">{dict.inventory.allShops}</option>
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shop_name}
                </option>
              ))}
            </select>
          )}

          <select
            value={stockFilter}
            onChange={(e) => {
              setPage(1);
              setStockFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 outline-hidden"
          >
            <option value="ALL">{dict.inventory.allStock}</option>
            <option value="LOW">{dict.inventory.stockLow}</option>
            <option value="OUT">{dict.inventory.stockOut}</option>
            <option value="NORMAL">{dict.inventory.stockNormal}</option>
          </select>
        </div>
      </div>

      <ModerationQueue onDecided={() => loadProducts(page)} />

      {/* Paginated Inventory Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{dict.inventory.colOem}</th>
                <th className="py-3 px-4">{dict.inventory.colName}</th>
                <th className="py-3 px-4">{dict.inventory.colCategory}</th>
                <th className="py-3 px-4">{dict.inventory.colShop}</th>
                <th className="py-3 px-4">{dict.inventory.colLocation}</th>
                <th className="py-3 px-4">{dict.inventory.colPrice}</th>
                <th className="py-3 px-4 text-center">{dict.inventory.colStock}</th>
                <th className="py-3 px-4 text-right">{dict.inventory.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                      <span>{dict.auth.loading}</span>
                    </div>
                  </td>
                </tr>
              ) : loadFailed ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-rose-600">
                    {dict.inventory.loadError}{" "}
                    <button type="button" onClick={() => loadProducts(page)} className="font-bold underline cursor-pointer">
                      {dict.analytics.refresh}
                    </button>
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    {dict.inventory.empty}
                  </td>
                </tr>
              ) : (
                products
                  .filter((p) => !brandFilter || p.brand_id === brandFilter)
                  .map((p) => {
                  return (
                  <tr
                    key={p.id}
                    className={`transition ${
                      p.stock_quantity <= 0
                        ? "bg-rose-50/60 hover:bg-rose-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-sky-700 block">{p.oem_number}</span>
                      <span className="font-mono text-[10px] text-slate-400">{p.sku}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {p.image_url ? (
                          <button
                            type="button"
                            onClick={() => setPreviewMedia({ url: p.image_url!, title: p.name })}
                            className="h-9 w-9 rounded-lg overflow-hidden border border-slate-200 hover:border-sky-500 hover:ring-2 hover:ring-sky-500/30 shrink-0 bg-slate-50 cursor-zoom-in transition"
                          >
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="h-9 w-9 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 text-slate-300">
                            <Boxes className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 text-left">
                          <span className="font-bold text-slate-900 block break-words max-w-[240px]">{p.name}</span>
                          <span className="text-[10px] text-slate-400">{p.brand_name}</span>
                          {p.moderation_status && p.moderation_status !== "APPROVED" && (
                            <span
                              className={`block text-[10px] font-bold ${p.moderation_status === "REJECTED" ? "text-rose-700" : "text-amber-700"}`}
                            >
                              {dict.compliance.productStatus[p.moderation_status]}
                              {p.moderation_reason && `: ${p.moderation_reason}`}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{p.category_name || "—"}</td>
                    <td className="py-3 px-4 text-slate-600">{p.seller_name || "—"}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                      {p.warehouse_location}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {formatVnd(p.retail_price)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1 border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(p, -1)}
                          aria-label={dict.inventory.stockDecrease}
                          className="p-1 hover:bg-slate-200 rounded text-slate-600 transition cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span
                          className={`w-8 text-center font-black text-xs ${
                            p.stock_quantity <= 0
                              ? "text-rose-600"
                              : p.stock_quantity <= p.min_stock_threshold
                              ? "text-amber-600"
                              : "text-emerald-600"
                          }`}
                        >
                          {p.stock_quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAdjustStock(p, 1)}
                          aria-label={dict.inventory.stockIncrease}
                          className="p-1 hover:bg-slate-200 rounded text-slate-600 transition cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      {(p.reserved_quantity ?? 0) > 0 && (
                        <span className="block text-[9px] text-sky-700 font-bold mt-0.5">
                          {dict.inventory.reservedBadge.replace("{qty}", String(p.reserved_quantity))}
                        </span>
                      )}
                      {p.stock_quantity <= 0 ? (
                        <span className="block text-[9px] text-rose-600 font-bold mt-0.5">
                          {dict.inventory.outWarning}
                        </span>
                      ) : (
                        p.stock_quantity <= p.min_stock_threshold && (
                          <span className="block text-[9px] text-amber-600 font-bold mt-0.5">
                            {dict.inventory.lowWarning}
                          </span>
                        )
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <RowActionMenu
                        actions={[
                          { key: "tiers", label: dict.inventory.manageTiersBtn, onClick: () => setTierModalProduct(p) },
                          { key: "edit", label: dict.inventory.editBtn, onClick: () => openEditModal(p) },
                          { key: "delete", label: dict.inventory.deleteBtn, danger: true, onClick: () => handleDeleteProduct(p.id) },
                        ]}
                      />
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          limit={50}
          onPageChange={setPage}
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>

      {/* Add / Edit Product & Shelf Modal */}
      {isModalOpen && (
        <ModalOverlay onClose={() => setIsModalOpen(false)}>
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-lg max-w-xl w-full p-6 sm:p-7 shadow-lg border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">
                {editingProduct ? dict.inventory.editPart : dict.inventory.addPart}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldOem}</label>
                <input
                  type="text"
                  required
                  value={formOem}
                  onChange={(e) => setFormOem(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldSku}</label>
                <input
                  type="text"
                  required
                  value={formSku}
                  onChange={(e) => setFormSku(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldName}</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldCategory}</label>
                <select
                  value={formCategoryId}
                  onChange={(e) => setFormCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldBrand}</label>
                <select
                  value={formBrandId}
                  onChange={(e) => setFormBrandId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldLocation}</label>
                <input
                  type="text"
                  required
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldWarrantyMonths}</label>
                <input
                  type="number"
                  min={0}
                  value={formWarrantyMonths}
                  onChange={(e) => setFormWarrantyMonths(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldRetailPrice}</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formRetailPrice}
                  onChange={(e) => setFormRetailPrice(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              {b2b && (
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldWholesalePrice}</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formWholesalePrice}
                  onChange={(e) => setFormWholesalePrice(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              )}
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldOriginalPrice}</label>
                <input
                  type="number"
                  min={0}
                  value={formOriginalPrice}
                  onChange={(e) => setFormOriginalPrice(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldStock}</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formStock}
                  onChange={(e) => setFormStock(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldMinThreshold}</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={formMinThreshold}
                  onChange={(e) => setFormMinThreshold(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldImageUrl}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                  <label className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer shrink-0">
                    <span>{uploadingMedia ? dict.inventory.uploading : dict.inventory.uploadBtn}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleMediaUpload(f, "image");
                      }}
                    />
                  </label>
                </div>
                {formImageUrl && (
                  <div className="mt-2 relative inline-block">
                    <a href={formImageUrl} target="_blank" rel="noopener noreferrer">
                      <img
                        src={formImageUrl}
                        alt={formName || "Preview"}
                        className="h-24 w-24 rounded-lg object-cover border border-slate-200 bg-slate-50 hover:ring-2 hover:ring-sky-500/30 transition"
                      />
                    </a>
                    <button
                      type="button"
                      onClick={() => setFormImageUrl("")}
                      className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldVideoUrl}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={formVideoUrl}
                    onChange={(e) => setFormVideoUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                  <label className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer shrink-0">
                    <span>{uploadingMedia ? dict.inventory.uploading : dict.inventory.uploadBtn}</span>
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleMediaUpload(f, "video");
                      }}
                    />
                  </label>
                </div>
                {formVideoUrl && (() => {
                  const resolved = resolveVideoSource(formVideoUrl);
                  return (
                    <div className="mt-2 relative max-w-xs">
                      {resolved.kind === "embed" ? (
                        <iframe
                          src={resolved.src}
                          title={formName || "Video Preview"}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-44 rounded-lg border border-slate-200 bg-black"
                        />
                      ) : resolved.kind === "external" ? (
                        <a
                          href={resolved.src}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block px-3 py-2 rounded-lg border border-sky-200 bg-sky-50 text-sky-700 font-bold text-xs truncate"
                        >
                          {resolved.src}
                        </a>
                      ) : (
                        <video
                          src={resolved.src}
                          controls
                          className="w-full max-h-36 rounded-lg border border-slate-200 bg-black"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setFormVideoUrl("")}
                        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                {dict.analytics.closeModal}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{dict.inventory.saveBtn}</span>
              </button>
            </div>
          </form>
        </ModalOverlay>
      )}
      <ProductTiersModal
        product={tierModalProduct}
        onClose={() => setTierModalProduct(null)}
        dict={dict}
      />

      {previewMedia && (
        <ModalOverlay onClose={() => setPreviewMedia(null)} className="z-[110] bg-slate-950/80 cursor-zoom-out">
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full bg-white rounded-lg overflow-hidden shadow-lg border border-slate-200 cursor-default"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <p className="text-xs font-bold text-slate-900 truncate pr-4">{previewMedia.title}</p>
              <button
                type="button"
                onClick={() => setPreviewMedia(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-50 p-4 flex items-center justify-center max-h-[75vh]">
              <img
                src={previewMedia.url}
                alt={previewMedia.title}
                className="max-h-[68vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </ModalOverlay>
      )}
      <ImportProductsModal
        dict={dict}
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImported={() => {
          loadProducts(1);
        }}
      />
    </div>
  );
}
