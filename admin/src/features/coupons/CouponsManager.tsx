"use client";

import { formatDate } from "@/lib/formatDate";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { useEffect, useState } from "react";
import { Ticket, Plus, X, Save } from "lucide-react";
import { adminCouponsApi, Coupon } from "@/lib/api";
import type { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";

interface CouponsManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

const EMPTY_FORM = {
  code: "",
  description: "",
  discount_type: "PERCENT" as "PERCENT" | "FIXED",
  discount_value: 10,
  max_discount: 100000,
  min_order_amount: 0,
  usage_limit: 100,
  expires_at: "",
  is_active: true,
};

// CouponsManager handles admin CRUD for promotional voucher codes.
export default function CouponsManager({ dict }: CouponsManagerProps) {
  const cd = dict.coupons;
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadCoupons = async () => {
    setLoading(true);
    try {
      const res = await adminCouponsApi.list();
      setCoupons(res.coupons || []);
    } catch {
      setCoupons([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCoupons();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEdit = (c: Coupon) => {
    // A shop voucher shows a masked code, so admin can look but not overwrite it.
    if (c.shop_name) return toast.info(dict.shopProfile.shopCoupon);
    setEditing(c);
    setForm({
      code: c.code,
      description: c.description,
      discount_type: c.discount_type,
      discount_value: c.discount_value,
      max_discount: c.max_discount,
      min_order_amount: c.min_order_amount,
      usage_limit: c.usage_limit,
      expires_at: c.expires_at ? c.expires_at.slice(0, 10) : "",
      is_active: c.is_active,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim()) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        code: form.code.trim().toUpperCase(),
        expires_at: form.expires_at ? `${form.expires_at}T23:59:59Z` : null,
      };
      if (editing) {
        await adminCouponsApi.update(editing.id, payload);
      } else {
        await adminCouponsApi.create(payload);
      }
      toast.success(cd.savedToast);
      setIsModalOpen(false);
      await loadCoupons();
    } catch {
      toast.error(dict.inventory.errorToast);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (coupons.find((c) => c.id === id)?.shop_name) return toast.info(dict.shopProfile.shopCoupon);
    if (!confirm(cd.deleteConfirm)) return;
    try {
      await adminCouponsApi.delete(id);
      toast.success(cd.deletedToast);
      await loadCoupons();
    } catch {
      toast.error(dict.inventory.errorToast);
    }
  };

  const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + "\u00a0đ";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Ticket className="h-5 w-5 text-sky-600" />
            <span>{cd.title}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{cd.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{cd.addCoupon}</span>
        </button>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">{cd.code}</th>
                <th className="py-3 px-4">{cd.description}</th>
                <th className="py-3 px-4">{cd.discountValue}</th>
                <th className="py-3 px-4">{cd.minOrderAmount}</th>
                <th className="py-3 px-4">{cd.usedCount}</th>
                <th className="py-3 px-4">{cd.expiresAt}</th>
                <th className="py-3 px-4 text-right">{dict.inventory.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {dict.auth.loading}
                  </td>
                </tr>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {cd.empty}
                  </td>
                </tr>
              ) : (
                coupons.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <span className="inline-block whitespace-nowrap font-mono font-black text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-lg">
                        {c.code}
                      </span>
                      {c.shop_name && <span className="ml-2 inline-block text-[11px] font-bold text-amber-800">{c.shop_name}</span>}
                      <span
                        className={`inline-block whitespace-nowrap ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          c.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {c.is_active ? cd.active : cd.inactive}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-xs break-words">{c.description}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {c.discount_type === "PERCENT"
                        ? `${c.discount_value}%${c.max_discount > 0 ? ` (≤ ${formatVnd(c.max_discount)})` : ""}`
                        : formatVnd(c.discount_value)}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{formatVnd(c.min_order_amount)}</td>
                    <td className="py-3 px-4 font-mono">
                      {c.used_count} / {c.usage_limit === 0 ? "∞" : c.usage_limit}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {c.expires_at ? formatDate(c.expires_at) : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <RowActionMenu
                        actions={[
                          { key: "edit", label: cd.editCoupon, onClick: () => openEdit(c) },
                          { key: "delete", label: dict.coupons.deleteCoupon, danger: true, onClick: () => handleDelete(c.id) },
                        ]}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <ModalOverlay onClose={() => setIsModalOpen(false)}>
          <div className="bg-white rounded-lg max-w-lg w-full p-6 border border-slate-200 shadow-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900">
                {editing ? cd.editCoupon : cd.addCoupon}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{cd.code}</label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{cd.discountType}</label>
                  <select
                    value={form.discount_type}
                    onChange={(e) =>
                      setForm({ ...form, discount_type: e.target.value as "PERCENT" | "FIXED" })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="PERCENT">{cd.typePercent}</option>
                    <option value="FIXED">{cd.typeFixed}</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{cd.discountValue}</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.discount_value}
                    onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{cd.maxDiscount}</label>
                  <input
                    type="number"
                    min={0}
                    value={form.max_discount}
                    onChange={(e) => setForm({ ...form, max_discount: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{cd.minOrderAmount}</label>
                  <input
                    type="number"
                    min={0}
                    value={form.min_order_amount}
                    onChange={(e) => setForm({ ...form, min_order_amount: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{cd.usageLimit}</label>
                  <input
                    type="number"
                    min={0}
                    value={form.usage_limit}
                    onChange={(e) => setForm({ ...form, usage_limit: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{cd.expiresAt}</label>
                  <input
                    type="date"
                    value={form.expires_at}
                    onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-sky-600"
                    />
                    <span>{cd.isActive}</span>
                  </label>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{cd.description}</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-bold text-slate-600"
                >
                  {cd.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{cd.save}</span>
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
