"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, X } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { catalogApi, type Brand, type Category } from "@/lib/api";
import type {
  SellerProduct,
  SellerProductGrade,
  UpsertSellerProductPayload,
} from "@/lib/sellerApi";
import { useModalDismiss } from "@/hooks/useModalDismiss";
import { PRODUCT_GRADES } from "@/features/seller/sellerFormat";

interface SellerProductModalProps {
  isOpen: boolean;
  editing: SellerProduct | null;
  onClose: () => void;
  onSubmit: (payload: UpsertSellerProductPayload, id?: string) => Promise<void>;
}

const EMPTY_FORM: UpsertSellerProductPayload = {
  oem_number: "",
  sku: "",
  name: "",
  brand_id: "",
  category_id: "",
  grade: "OEM",
  retail_price: 0,
  stock_quantity: 0,
  warranty_months: 12,
  image_url: "",
  description: "",
  is_active: true,
};

// SellerProductModal renders an accessible create/edit form dialog for seller products.
export default function SellerProductModal({
  isOpen,
  editing,
  onClose,
  onSubmit,
}: SellerProductModalProps) {
  const dict = getDictionary("vi");
  const t = dict.seller;
  const p = t.portal;

  const [form, setForm] = useState<UpsertSellerProductPayload>(EMPTY_FORM);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useModalDismiss(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    if (editing) {
      setForm({
        oem_number: editing.oem_number,
        sku: editing.sku,
        name: editing.name,
        brand_id: editing.brand_id,
        category_id: editing.category_id,
        grade: editing.grade || "OEM",
        retail_price: editing.retail_price,
        stock_quantity: editing.stock_quantity,
        warranty_months: editing.warranty_months,
        image_url: editing.image_url || "",
        description: editing.description || "",
        is_active: editing.is_active,
      });
    } else {
      setForm(EMPTY_FORM);
    }

    let cancelled = false;
    Promise.all([catalogApi.getBrands(), catalogApi.getCategories()])
      .then(([bRes, cRes]) => {
        if (cancelled) return;
        setBrands(bRes.brands || []);
        setCategories(cRes.categories || []);
      })
      .catch(() => {
        if (!cancelled) setError(t.common.errorGeneric);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, editing, t.common.errorGeneric]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (
      form.name.trim().length < 2 ||
      !form.oem_number.trim() ||
      !form.sku.trim() ||
      !form.brand_id ||
      !form.category_id ||
      form.retail_price <= 0
    ) {
      setError(p.productValidationError);
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSubmit(
        {
          ...form,
          name: form.name.trim(),
          oem_number: form.oem_number.trim(),
          sku: form.sku.trim(),
          image_url: form.image_url.trim(),
          description: form.description.trim(),
          retail_price: Math.round(Number(form.retail_price)),
          stock_quantity: Math.max(0, Math.round(Number(form.stock_quantity))),
          warranty_months: Math.max(0, Math.round(Number(form.warranty_months))),
        },
        editing?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seller-product-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <h2
            id="seller-product-modal-title"
            className="text-lg font-bold text-slate-900"
          >
            {editing ? p.editProductTitle : p.createProductTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={p.modalCloseLabel}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="sp-name" className="mb-1 block text-xs font-semibold text-slate-700">
              {p.fieldName} *
            </label>
            <input
              id="sp-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sp-oem" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldOem} *
              </label>
              <input
                id="sp-oem"
                type="text"
                required
                value={form.oem_number}
                onChange={(e) => setForm((prev) => ({ ...prev, oem_number: e.target.value }))}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="sp-sku" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldSku} *
              </label>
              <input
                id="sp-sku"
                type="text"
                required
                value={form.sku}
                onChange={(e) => setForm((prev) => ({ ...prev, sku: e.target.value }))}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sp-brand" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldBrand} *
              </label>
              <select
                id="sp-brand"
                required
                value={form.brand_id}
                onChange={(e) => setForm((prev) => ({ ...prev, brand_id: e.target.value }))}
                className={inputClass}
              >
                <option value="">{p.selectPlaceholder}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sp-category" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldCategory} *
              </label>
              <select
                id="sp-category"
                required
                value={form.category_id}
                onChange={(e) => setForm((prev) => ({ ...prev, category_id: e.target.value }))}
                className={inputClass}
              >
                <option value="">{p.selectPlaceholder}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sp-grade" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldGrade}
              </label>
              <select
                id="sp-grade"
                value={form.grade}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, grade: e.target.value as SellerProductGrade }))
                }
                className={inputClass}
              >
                {PRODUCT_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {t.grades[g]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sp-price" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldPrice} *
              </label>
              <input
                id="sp-price"
                type="number"
                min={1}
                required
                value={form.retail_price || ""}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, retail_price: Number(e.target.value) }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="sp-stock" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldStock}
              </label>
              <input
                id="sp-stock"
                type="number"
                min={0}
                value={form.stock_quantity}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, stock_quantity: Number(e.target.value) }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="sp-warranty" className="mb-1 block text-xs font-semibold text-slate-700">
                {p.fieldWarranty}
              </label>
              <input
                id="sp-warranty"
                type="number"
                min={0}
                value={form.warranty_months}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, warranty_months: Number(e.target.value) }))
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="sp-image" className="mb-1 block text-xs font-semibold text-slate-700">
              {p.fieldImageUrl}
            </label>
            <input
              id="sp-image"
              type="url"
              value={form.image_url}
              onChange={(e) => setForm((prev) => ({ ...prev, image_url: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="sp-desc" className="mb-1 block text-xs font-semibold text-slate-700">
              {p.fieldDescription}
            </label>
            <textarea
              id="sp-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((prev) => ({ ...prev, is_active: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
            />
            <span className="text-sm font-medium text-slate-800">{p.fieldIsActive}</span>
          </label>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? t.common.save : t.common.create}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
