"use client";

import { useState } from "react";
import { Loader2, Package, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import type { SellerProduct, UpsertSellerProductPayload } from "@/lib/sellerApi";
import { useModalDismiss } from "@/hooks/useModalDismiss";
import { formatVnd } from "@/features/seller/sellerFormat";
import SellerProductModal from "@/features/seller/SellerProductModal";

interface SellerProductsTabProps {
  products: SellerProduct[];
  loading: boolean;
  onRefresh: () => void;
  onSave: (payload: UpsertSellerProductPayload, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

// SellerProductsTab renders the seller product table, create/edit modal, and delete confirmation.
export default function SellerProductsTab({
  products,
  loading,
  onRefresh,
  onSave,
  onDelete,
}: SellerProductsTabProps) {
  const dict = getDictionary("vi");
  const t = dict.seller;
  const p = t.portal;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SellerProduct | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<SellerProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  useModalDismiss(Boolean(confirmTarget), () => setConfirmTarget(null));

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (product: SellerProduct) => {
    setEditing(product);
    setModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    try {
      await onDelete(confirmTarget.id);
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section aria-label={p.tabProducts} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-600 tabular-nums">
          {p.productsCount.replace("{count}", String(products.length))}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {p.refreshBtn}
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-950 hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            <Plus className="h-4 w-4" />
            {p.addProductBtn}
          </button>
        </div>
      </div>

      {loading && products.length === 0 ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-slate-500" />
          {t.common.loading}
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <Package className="mb-3 h-10 w-10 text-slate-400" />
          <p className="max-w-md text-sm text-slate-600">{p.emptyProducts}</p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            {p.addProductBtn}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="px-4 py-3">{p.colProduct}</th>
                <th className="px-4 py-3">{p.colCode}</th>
                <th className="px-4 py-3">{p.colGrade}</th>
                <th className="px-4 py-3 text-right">{p.colPrice}</th>
                <th className="px-4 py-3 text-right">{p.colStock}</th>
                <th className="px-4 py-3">{p.colStatus}</th>
                <th className="px-4 py-3 text-right">{p.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    <div className="text-xs text-slate-500">
                      {t.shop.warrantyMonths.replace("{months}", String(item.warranty_months))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    <div>{item.oem_number}</div>
                    <div className="text-slate-500">{item.sku}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {t.grades[item.grade] || item.grade}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                    {formatVnd(item.retail_price)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                    {item.stock_quantity}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        item.is_active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-300 bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.is_active ? p.activeLabel : p.inactiveLabel}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label={`${t.common.edit} ${item.name}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(item)}
                        aria-label={`${t.common.delete} ${item.name}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SellerProductModal
        isOpen={modalOpen}
        editing={editing}
        onClose={() => setModalOpen(false)}
        onSubmit={onSave}
      />

      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="seller-delete-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="seller-delete-title" className="text-lg font-bold text-slate-900">
              {p.deleteConfirmTitle}
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {p.deleteConfirmDesc.replace("{name}", confirmTarget.name)}
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                {t.common.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
