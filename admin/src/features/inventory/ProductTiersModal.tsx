"use client";

import { useB2B } from "@/features/settings/useB2B";
import { useEffect, useState } from "react";
import { X, Plus, Trash2, Save, Layers } from "lucide-react";
import { adminInventoryApi, AdminProduct, ProductTier } from "@/lib/api";
import type { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";

interface ProductTiersModalProps {
  product: AdminProduct | null;
  onClose: () => void;
  dict: ReturnType<typeof getDictionary>;
}

const EMPTY_FORM = {
  tier_key: "OEM_GENUINE",
  name: "",
  badge: "",
  brand_name: "",
  country: "",
  retail_price: 0,
  wholesale_price: 0,
  original_price: 0,
  stock_quantity: 10,
  warranty_months: 12,
  durability: "99%",
  description: "",
  is_recommended: false,
  sort_order: 1,
};

// ProductTiersModal lets admins add, edit, and remove quality/price tiers for a spare part.
export default function ProductTiersModal({ product, onClose, dict }: ProductTiersModalProps) {
  const b2b = useB2B();
  const td = dict.inventory;
  const [tiers, setTiers] = useState<ProductTier[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadTiers = async (productId: string) => {
    setLoading(true);
    try {
      const res = await adminInventoryApi.listTiers(productId);
      setTiers(res.tiers || []);
    } catch {
      setTiers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (product) {
      loadTiers(product.id);
      setEditingId(null);
      setForm({
        ...EMPTY_FORM,
        brand_name: product.brand_name || "",
        retail_price: product.retail_price,
        wholesale_price: product.wholesale_price,
        original_price: product.original_price || 0,
        stock_quantity: product.stock_quantity,
      });
    }
  }, [product]);

  if (!product) return null;

  const startEdit = (t: ProductTier) => {
    setEditingId(t.id);
    setForm({
      tier_key: t.tier_key,
      name: t.name,
      badge: t.badge,
      brand_name: t.brand_name,
      country: t.country,
      retail_price: t.retail_price,
      wholesale_price: t.wholesale_price,
      original_price: t.original_price,
      stock_quantity: t.stock_quantity,
      warranty_months: t.warranty_months,
      durability: t.durability,
      description: t.description,
      is_recommended: t.is_recommended,
      sort_order: t.sort_order,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const payload = b2b ? form : { ...form, wholesale_price: Math.min(form.wholesale_price, form.retail_price) };
    try {
      if (editingId) {
        await adminInventoryApi.updateTier(editingId, payload);
      } else {
        await adminInventoryApi.createTier(product.id, payload);
      }
      toast.success(td.tierSaved);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadTiers(product.id);
    } catch {
      toast.error(td.errorToast);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tierId: string) => {
    try {
      await adminInventoryApi.deleteTier(tierId);
      toast.success(td.tierDeleted);
      await loadTiers(product.id);
    } catch {
      toast.error(td.errorToast);
    }
  };

  const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN").format(n) + "\u00a0đ";

  return (
    <ModalOverlay onClose={onClose}>
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 border border-slate-200 shadow-lg space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-sky-600" />
            <div>
              <h3 className="text-base font-black text-slate-900">{td.tiersTitle}</h3>
              <p className="text-xs text-slate-500">
                {product.name} • OEM: {product.oem_number}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Existing Tiers */}
        <div className="space-y-2">
          {loading ? (
            <p className="text-xs text-slate-400 py-4 text-center">{dict.auth.loading}</p>
          ) : (
            tiers.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-black text-slate-900">{t.name}</span>
                    {t.badge && (
                      <span className="whitespace-nowrap px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                        {t.badge}
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-slate-400">{t.tier_key}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {t.brand_name} • {td.tierRetail}: <strong>{formatVnd(t.retail_price)}</strong> •{" "}
                    {b2b && (<>{td.tierWholesale}: <strong>{formatVnd(t.wholesale_price)}</strong> • </>)}{td.tierStock}:{" "}
                    <strong>{t.stock_quantity}</strong>
                    {(t.reserved_quantity ?? 0) > 0 && (
                      <span className="ml-1.5 text-sky-700 font-bold">
                        ({td.reservedBadge.replace("{qty}", String(t.reserved_quantity))})
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEdit(t)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-sky-50 text-slate-700 font-bold"
                  >
                    {dict.banners.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(t.id)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Add / Edit Tier Form */}
        <form onSubmit={handleSave} className="border-t border-slate-100 pt-4 space-y-3 text-xs">
          <h4 className="font-black text-slate-900 flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-sky-600" />
            <span>{editingId ? dict.banners.edit : td.tierAdd}</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierName}</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierBadge}</label>
              <input
                type="text"
                value={form.badge}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Key</label>
              <select
                value={form.tier_key}
                onChange={(e) => setForm({ ...form, tier_key: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="GENUINE">GENUINE</option>
                <option value="OEM_GENUINE">OEM_GENUINE</option>
                <option value="AFTERMARKET_PREMIUM">AFTERMARKET_PREMIUM</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierBrand}</label>
              <input
                type="text"
                value={form.brand_name}
                onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierCountry}</label>
              <input
                type="text"
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierDurability}</label>
              <input
                type="text"
                value={form.durability}
                onChange={(e) => setForm({ ...form, durability: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierRetail}</label>
              <input
                type="number"
                min={0}
                value={form.retail_price}
                onChange={(e) => setForm({ ...form, retail_price: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </div>
            {b2b && (
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierWholesale}</label>
              <input
                type="number"
                min={0}
                value={form.wholesale_price}
                onChange={(e) => setForm({ ...form, wholesale_price: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </div>
            )}
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierOriginal}</label>
              <input
                type="number"
                min={0}
                value={form.original_price}
                onChange={(e) => setForm({ ...form, original_price: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierStock}</label>
              <input
                type="number"
                min={0}
                value={form.stock_quantity}
                onChange={(e) => setForm({ ...form, stock_quantity: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{td.tierWarranty}</label>
              <input
                type="number"
                min={0}
                value={form.warranty_months}
                onChange={(e) => setForm({ ...form, warranty_months: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_recommended}
                  onChange={(e) => setForm({ ...form, is_recommended: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600"
                />
                <span>{td.tierRecommended}</span>
              </label>
            </div>
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">{td.tierDesc}</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 font-bold text-slate-600"
              >
                {dict.banners.cancel}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{dict.banners.save}</span>
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
}
