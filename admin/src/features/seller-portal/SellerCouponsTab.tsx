"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "@/components/ui/ToastProvider";
import type { getDictionary } from "@/lib/i18n";
import {
  formatVnd,
  sellerPortalApi,
  type SellerCoupon,
  type UpsertSellerCouponPayload,
} from "./sellerPortalApi";

interface SellerCouponsTabProps {
  dict: ReturnType<typeof getDictionary>;
}

const EMPTY_FORM: UpsertSellerCouponPayload = {
  code: "",
  description: "",
  discount_type: "PERCENT",
  discount_value: 10,
  max_discount: 50000,
  min_order_amount: 0,
  usage_limit: 0,
  is_active: true,
};

function toPayload(coupon: SellerCoupon): UpsertSellerCouponPayload {
  return {
    code: coupon.code,
    description: coupon.description,
    discount_type: coupon.discount_type,
    discount_value: coupon.discount_value,
    max_discount: coupon.max_discount,
    min_order_amount: coupon.min_order_amount,
    usage_limit: coupon.usage_limit,
    expires_at: coupon.expires_at,
    is_active: coupon.is_active,
  };
}

// SellerCouponsTab manages vouchers scoped exclusively to the authenticated seller.
export default function SellerCouponsTab({ dict }: SellerCouponsTabProps) {
  const sp = dict.sellerPortal;
  const t = sp.coupons;

  const [coupons, setCoupons] = useState<SellerCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<UpsertSellerCouponPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await sellerPortalApi.listCoupons();
      setCoupons(res.items || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (coupon: SellerCoupon) => {
    setEditingId(coupon.id);
    setForm(toPayload(coupon));
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload: UpsertSellerCouponPayload = {
      ...form,
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      discount_value: Number(form.discount_value) || 0,
      max_discount: form.discount_type === "PERCENT" ? Number(form.max_discount) || 0 : 0,
      min_order_amount: Number(form.min_order_amount) || 0,
      usage_limit: Number(form.usage_limit) || 0,
    };
    if (!payload.code || payload.discount_value <= 0) return;

    setSaving(true);
    try {
      if (editingId) {
        const updated = await sellerPortalApi.updateCoupon(editingId, payload);
        setCoupons((prev) => prev.map((c) => (c.id === editingId ? updated : c)));
      } else {
        const created = await sellerPortalApi.createCoupon(payload);
        setCoupons((prev) => [created, ...prev]);
      }
      toast.success(t.savedOk);
      setModalOpen(false);
    } catch (err) {
      const duplicate = (err as { code?: string }).code === "DUPLICATE_COUPON";
      toast.error(duplicate ? t.duplicate : err instanceof Error ? err.message : sp.error);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (coupon: SellerCoupon) => {
    setTogglingId(coupon.id);
    try {
      const updated = await sellerPortalApi.updateCoupon(coupon.id, {
        ...toPayload(coupon),
        is_active: !coupon.is_active,
      });
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? updated : c)));
      toast.success(t.savedOk);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : sp.error);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await sellerPortalApi.deleteCoupon(confirmDeleteId);
      setCoupons((prev) => prev.filter((c) => c.id !== confirmDeleteId));
      toast.success(t.deletedOk);
      setConfirmDeleteId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : sp.error);
    } finally {
      setDeleting(false);
    }
  };

  const formatDiscountValue = (c: SellerCoupon) =>
    c.discount_type === "PERCENT" ? `${c.discount_value}%` : formatVnd(c.discount_value);

  const formatUsage = (c: SellerCoupon) =>
    c.usage_limit > 0 ? `${c.used_count} / ${c.usage_limit}` : `${c.used_count} / ∞`;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-900 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-900">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">{t.title}</h2>
            <p className="mt-0.5 text-sm text-slate-300">{t.subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-900 transition hover:bg-amber-400 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t.addBtn}
        </button>
      </div>

      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-amber-500" />
          {sp.loading}
        </div>
      ) : error ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-white p-8 text-center">
          <AlertCircle className="h-6 w-6 text-rose-600" />
          <p className="text-sm font-medium text-slate-800">{sp.error}</p>
          <button
            type="button"
            onClick={fetchCoupons}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            {sp.retry}
          </button>
        </div>
      ) : coupons.length === 0 ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-center">
          <Tag className="h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-600">{t.empty}</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {t.addBtn}
          </button>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">{t.codeLabel}</th>
                  <th className="px-4 py-3">{t.descLabel}</th>
                  <th className="px-4 py-3">{t.valueLabel}</th>
                  <th className="px-4 py-3">{t.minOrderLabel}</th>
                  <th className="px-4 py-3">{dict.coupons.usedCount}</th>
                  <th className="px-4 py-3">{t.active}</th>
                  <th className="px-4 py-3 text-right">{sp.edit}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coupons.map((coupon) => (
                  <tr key={coupon.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-amber-400">
                        {coupon.code}
                      </span>
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-3 text-slate-700">
                      {coupon.description || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{formatDiscountValue(coupon)}</p>
                      <p className="text-xs text-slate-500">
                        {coupon.discount_type === "PERCENT" ? t.typePercent : t.typeFixed}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {formatVnd(coupon.min_order_amount)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                      {formatUsage(coupon)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={coupon.is_active}
                        disabled={togglingId === coupon.id}
                        onClick={() => handleToggleActive(coupon)}
                        className={`inline-flex min-h-[36px] items-center gap-2 rounded-full px-3 text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                          coupon.is_active
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            coupon.is_active ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {coupon.is_active ? t.active : t.paused}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(coupon)}
                          aria-label={sp.edit}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(coupon.id)}
                          aria-label={sp.delete}
                          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-rose-200 text-rose-600 transition hover:bg-rose-50 cursor-pointer"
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

          <div className="grid gap-3 md:hidden">
            {coupons.map((coupon) => (
              <article
                key={coupon.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-amber-400">
                    {coupon.code}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={coupon.is_active}
                    disabled={togglingId === coupon.id}
                    onClick={() => handleToggleActive(coupon)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold cursor-pointer ${
                      coupon.is_active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        coupon.is_active ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                    {coupon.is_active ? t.active : t.paused}
                  </button>
                </div>

                {coupon.description && (
                  <p className="mt-2 text-sm text-slate-700">{coupon.description}</p>
                )}

                <dl className="mt-3 grid grid-cols-2 gap-2 border-y border-slate-100 py-3 text-xs">
                  <div>
                    <dt className="text-slate-500">{t.valueLabel}</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">
                      {formatDiscountValue(coupon)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.minOrderLabel}</dt>
                    <dd className="mt-0.5 font-semibold text-slate-800">
                      {formatVnd(coupon.min_order_amount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.typeLabel}</dt>
                    <dd className="mt-0.5 text-slate-700">
                      {coupon.discount_type === "PERCENT" ? t.typePercent : t.typeFixed}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{dict.coupons.usedCount}</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-800">
                      {formatUsage(coupon)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(coupon)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-800 cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                    {sp.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(coupon.id)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 text-sm font-semibold text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    {sp.delete}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {editingId ? sp.edit : t.addBtn}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label={sp.close}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t.codeLabel}
                </label>
                <input
                  type="text"
                  required
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm font-bold uppercase text-slate-900 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t.descLabel}
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t.typeLabel}
                  </label>
                  <select
                    value={form.discount_type}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        discount_type: e.target.value as "PERCENT" | "FIXED",
                      }))
                    }
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-amber-500"
                  >
                    <option value="PERCENT">{t.typePercent}</option>
                    <option value="FIXED">{t.typeFixed}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t.valueLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={form.discount_type === "PERCENT" ? 100 : undefined}
                    required
                    value={form.discount_value}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, discount_value: Number(e.target.value) }))
                    }
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t.maxLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={form.discount_type !== "PERCENT"}
                    value={form.discount_type === "PERCENT" ? form.max_discount : 0}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, max_discount: Number(e.target.value) }))
                    }
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-amber-500 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {t.minOrderLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.min_order_amount}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, min_order_amount: Number(e.target.value) }))
                    }
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t.limitLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.usage_limit}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, usage_limit: Number(e.target.value) }))
                  }
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label htmlFor="coupon-expiry" className="mb-1 block text-xs font-semibold text-slate-700">
                  {t.expiresLabel}
                </label>
                <input
                  id="coupon-expiry"
                  type="date"
                  value={form.expires_at ? new Date(form.expires_at).toLocaleDateString("en-CA") : ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      // The voucher stays valid through the whole chosen day.
                      expires_at: e.target.value ? new Date(`${e.target.value}T23:59:59`).toISOString() : undefined,
                    }))
                  }
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="h-4 w-4 accent-amber-500"
                />
                <span>{t.active}</span>
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {sp.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-5 text-sm font-bold text-slate-900 transition hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {saving ? sp.saving : sp.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDeleteId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <p className="text-sm font-semibold text-slate-900">{t.confirmDelete}</p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteId(null)}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {sp.cancel}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                {sp.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
