"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Package, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import type { getDictionary } from "@/lib/i18n";
import {
  sellerPortalApi,
  formatVnd,
  type SellerProduct,
  type UpsertSellerProductPayload,
  type RefOption,
} from "./sellerPortalApi";

type Dict = ReturnType<typeof getDictionary>;

interface Props {
  dict: Dict;
}

interface ProductFormState {
  oem_number: string;
  sku: string;
  name: string;
  brand_id: string;
  category_id: string;
  grade: "GENUINE" | "OEM" | "AFTERMARKET_PREMIUM";
  retail_price: string;
  stock_quantity: string;
  warranty_months: string;
  description: string;
  is_active: boolean;
}

const GRADES: Array<ProductFormState["grade"]> = ["GENUINE", "OEM", "AFTERMARKET_PREMIUM"];

function toFormState(product: SellerProduct | null, brands: RefOption[], categories: RefOption[]): ProductFormState {
  if (product) {
    return {
      oem_number: product.oem_number,
      sku: product.sku,
      name: product.name,
      brand_id: product.brand_id,
      category_id: product.category_id,
      grade: product.grade || "OEM",
      retail_price: String(product.retail_price),
      stock_quantity: String(product.stock_quantity),
      warranty_months: String(product.warranty_months),
      description: product.description || "",
      is_active: product.is_active,
    };
  }
  return {
    oem_number: "",
    sku: "",
    name: "",
    brand_id: brands[0]?.id || "",
    category_id: categories[0]?.id || "",
    grade: "OEM",
    retail_price: "0",
    stock_quantity: "0",
    warranty_months: "12",
    description: "",
    is_active: true,
  };
}

interface FormModalProps {
  dict: Dict;
  product: SellerProduct | null;
  onClose: () => void;
  onSaved: () => void;
}

function ProductFormModal({ dict, product, onClose, onSaved }: FormModalProps) {
  const s = dict.sellerPortal;
  const p = s.products;
  const [brands, setBrands] = useState<RefOption[]>([]);
  const [categories, setCategories] = useState<RefOption[]>([]);
  const [refsLoading, setRefsLoading] = useState(true);
  const [refsError, setRefsError] = useState("");
  const [form, setForm] = useState<ProductFormState>(() => toFormState(product, [], []));
  const [saving, setSaving] = useState(false);

  const loadRefs = useCallback(async () => {
    setRefsLoading(true);
    setRefsError("");
    try {
      const [bRes, cRes] = await Promise.all([
        sellerPortalApi.listBrands(),
        sellerPortalApi.listCategories(),
      ]);
      const nextBrands = bRes.brands || bRes.items || [];
      const nextCategories = cRes.categories || cRes.items || [];
      setBrands(nextBrands);
      setCategories(nextCategories);
      // Preselect first brand/category when creating so required selects stay valid.
      if (!product) {
        setForm((prev) => ({
          ...prev,
          brand_id: prev.brand_id || nextBrands[0]?.id || "",
          category_id: prev.category_id || nextCategories[0]?.id || "",
        }));
      }
    } catch (err) {
      setRefsError(err instanceof Error ? err.message : s.error);
    } finally {
      setRefsLoading(false);
    }
  }, [product, s.error]);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const payload: UpsertSellerProductPayload = {
      name: form.name.trim(),
      oem_number: form.oem_number.trim(),
      sku: form.sku.trim(),
      brand_id: form.brand_id,
      category_id: form.category_id,
      grade: form.grade,
      retail_price: Math.max(0, Number(form.retail_price) || 0),
      stock_quantity: Math.max(0, Math.floor(Number(form.stock_quantity) || 0)),
      warranty_months: Math.max(0, Math.floor(Number(form.warranty_months) || 0)),
      description: form.description.trim(),
      is_active: form.is_active,
    };

    setSaving(true);
    try {
      if (product) {
        await sellerPortalApi.updateProduct(product.id, payload);
      } else {
        await sellerPortalApi.createProduct(payload);
      }
      toast.success(p.savedOk);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : s.error);
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20";
  const labelCls = "mb-1 block text-xs font-semibold text-slate-700";

  return (
    <ModalOverlay onClose={() => { if (!saving) onClose(); }} dismissOnBackdrop={!saving}>
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <h3 className="text-base font-bold">
            {product ? p.editTitle : p.createTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={s.close}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {refsError && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
                <span>{refsError}</span>
                <button
                  type="button"
                  onClick={() => void loadRefs()}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {s.retry}
                </button>
              </div>
            )}

            <div>
              <label htmlFor="sp-name" className={labelCls}>{p.fieldName} *</label>
              <input
                id="sp-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sp-oem" className={labelCls}>{p.fieldOem} *</label>
                <input
                  id="sp-oem"
                  type="text"
                  required
                  value={form.oem_number}
                  onChange={(e) => setForm({ ...form, oem_number: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="sp-sku" className={labelCls}>{p.fieldSku} *</label>
                <input
                  id="sp-sku"
                  type="text"
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="sp-brand" className={labelCls}>{p.fieldBrand} *</label>
                <select
                  id="sp-brand"
                  required
                  disabled={refsLoading}
                  value={form.brand_id}
                  onChange={(e) => setForm({ ...form, brand_id: e.target.value })}
                  className={inputCls}
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sp-category" className={labelCls}>{p.fieldCategory} *</label>
                <select
                  id="sp-category"
                  required
                  disabled={refsLoading}
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  className={inputCls}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sp-grade" className={labelCls}>{p.fieldGrade}</label>
                <select
                  id="sp-grade"
                  value={form.grade}
                  onChange={(e) => setForm({ ...form, grade: e.target.value as ProductFormState["grade"] })}
                  className={inputCls}
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="sp-price" className={labelCls}>{p.fieldPrice} *</label>
                <input
                  id="sp-price"
                  type="number"
                  min={0}
                  required
                  value={form.retail_price}
                  onChange={(e) => setForm({ ...form, retail_price: e.target.value })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="sp-stock" className={labelCls}>{p.fieldStock} *</label>
                <input
                  id="sp-stock"
                  type="number"
                  min={0}
                  required
                  value={form.stock_quantity}
                  onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="sp-warranty" className={labelCls}>{p.fieldWarranty}</label>
                <input
                  id="sp-warranty"
                  type="number"
                  min={0}
                  value={form.warranty_months}
                  onChange={(e) => setForm({ ...form, warranty_months: e.target.value })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="sp-desc" className={labelCls}>{p.fieldDesc}</label>
              <textarea
                id="sp-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <span className="text-sm font-semibold text-slate-800">{p.colStatus}</span>
              <button
                type="button"
                role="switch"
                aria-checked={form.is_active}
                onClick={() => setForm({ ...form, is_active: !form.is_active })}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-xs font-bold transition ${
                  form.is_active
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-slate-300 bg-white text-slate-600"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${form.is_active ? "bg-emerald-500" : "bg-slate-400"}`}
                />
                {form.is_active ? p.active : p.hidden}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              {s.cancel}
            </button>
            <button
              type="submit"
              disabled={saving || refsLoading}
              className="min-h-[44px] rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-900 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {saving ? s.saving : s.save}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
}

interface DeleteModalProps {
  dict: Dict;
  product: SellerProduct;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function DeleteConfirmModal({ dict, product, deleting, onCancel, onConfirm }: DeleteModalProps) {
  const s = dict.sellerPortal;
  const p = s.products;

  return (
    <ModalOverlay onClose={() => { if (!deleting) onCancel(); }} dismissOnBackdrop={!deleting}>
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">{s.delete}</h3>
        </div>
        <div className="space-y-2 p-5">
          <p className="text-sm text-slate-700">{p.confirmDelete}</p>
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">
            {product.name}
            <span className="ml-2 font-mono text-xs font-normal text-slate-500">{product.sku}</span>
          </p>
        </div>
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            {s.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="min-h-[44px] rounded-lg bg-rose-600 px-4 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
          >
            {deleting ? s.saving : s.delete}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

// SellerProductsTab lets a seller view, create, edit, and delete their own products.
export function SellerProductsTab({ dict }: Props) {
  const s = dict.sellerPortal;
  const p = s.products;
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SellerProduct | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<SellerProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await sellerPortalApi.listProducts();
      setProducts(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : s.error);
    } finally {
      setLoading(false);
    }
  }, [s.error]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleOpenCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (product: SellerProduct) => {
    setEditing(product);
    setFormOpen(true);
  };

  const handleSaved = () => {
    setFormOpen(false);
    setEditing(null);
    void loadProducts();
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await sellerPortalApi.deleteProduct(deletingTarget.id);
      toast.success(p.deletedOk);
      setDeletingTarget(null);
      await loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : s.error);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-amber-500">
            <Package className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">{p.title}</h2>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-900 transition hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          {p.addBtn}
        </button>
      </div>

      {loading ? (
        <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-500">
          {s.loading}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-white px-4 py-10 text-center">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm font-medium text-rose-700">{error || s.error}</p>
          <button
            type="button"
            onClick={() => void loadProducts()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
            {s.retry}
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-12 text-center">
          <Package className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">{p.empty}</p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-900 transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            {p.addBtn}
          </button>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-900 text-xs font-semibold uppercase tracking-wide text-slate-100">
                  <tr>
                    <th className="px-4 py-3">{p.colName}</th>
                    <th className="px-4 py-3">{p.colOem}</th>
                    <th className="px-4 py-3 text-right">{p.colPrice}</th>
                    <th className="px-4 py-3 text-right">{p.colStock}</th>
                    <th className="px-4 py-3">{p.colStatus}</th>
                    <th className="px-4 py-3 text-right">{p.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {products.map((item) => (
                    <tr key={item.id} className="transition hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900">{item.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        <div>{item.oem_number}</div>
                        <div className="text-slate-400">{item.sku}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatVnd(item.retail_price)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {item.stock_quantity}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                            item.is_active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.is_active ? p.active : p.hidden}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:border-amber-500 hover:bg-amber-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {s.edit}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTarget(item)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {s.delete}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {products.map((item) => (
              <article key={item.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900">{item.name}</h3>
                    <p className="mt-0.5 font-mono text-xs text-slate-500">
                      {item.oem_number} / {item.sku}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                      item.is_active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.is_active ? p.active : p.hidden}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 border-y border-slate-100 py-2 text-sm">
                  <div>
                    <div className="text-xs text-slate-500">{p.colPrice}</div>
                    <div className="font-bold tabular-nums text-slate-900">{formatVnd(item.retail_price)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">{p.colStock}</div>
                    <div className="font-semibold tabular-nums text-slate-800">{item.stock_quantity}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:border-amber-500 hover:bg-amber-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {s.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingTarget(item)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {s.delete}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {formOpen && (
        <ProductFormModal
          dict={dict}
          product={editing}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSaved={handleSaved}
        />
      )}

      {deletingTarget && (
        <DeleteConfirmModal
          dict={dict}
          product={deletingTarget}
          deleting={deleting}
          onCancel={() => setDeletingTarget(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </section>
  );
}
