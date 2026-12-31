"use client";
import { useB2B } from "@/features/settings/useB2B";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  adminBrandApi,
  adminCategoryApi,
  adminInventoryApi,
  AdminBrand,
  AdminCategory,
} from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import { apiErrorMessage } from "../inventory/apiErrorMessage";
import type { InventoryPart } from "./FitmentMatrixTable";

interface AddPartModalProps {
  dict: ReturnType<typeof getDictionary>;
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
  onAddPart?: (part: InventoryPart) => void;
}

const inputCls = "w-full h-9 px-3 rounded-lg border border-slate-300 bg-white";

// AddPartModal creates a real catalog product through the admin API.
export default function AddPartModal({ dict, isOpen, onClose, onCreated }: AddPartModalProps) {
  const b2b = useB2B();
  const t = dict.fitment.addForm;
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [oem, setOem] = useState("");
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [brandId, setBrandId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [location, setLocation] = useState("HCM-A1-K01");
  const [stock, setStock] = useState("0");
  const [retail, setRetail] = useState("0");
  const [wholesale, setWholesale] = useState("0");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    adminBrandApi.getBrands().then((r) => setBrands(r.brands || [])).catch(() => {});
    adminCategoryApi.getCategories().then((r) => setCategories(r.categories || [])).catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nums = [Number(stock), Number(retail), Number(wholesale)];
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      toast.error(t.invalid);
      return;
    }
    setSaving(true);
    try {
      await adminInventoryApi.createProduct({
        oem_number: oem.trim(),
        sku: sku.trim(),
        name: name.trim(),
        brand_id: brandId,
        category_id: categoryId,
        warehouse_location: location.trim(),
        stock_quantity: Math.round(nums[0]),
        retail_price: Math.round(nums[1]),
        wholesale_price: Math.round(nums[2]),
        min_stock_threshold: 10,
        warranty_months: 12,
      } as never);
      toast.success(t.created);
      setOem("");
      setSku("");
      setName("");
      onCreated?.();
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, dict.inventory.apiErrors, t.createError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose}>
      <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-lg border border-slate-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">{t.title}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="my-4 space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.oem}</span>
              <input required maxLength={64} value={oem} onChange={(e) => setOem(e.target.value)} className={inputCls + " font-mono"} />
            </label>
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.sku}</span>
              <input required maxLength={64} value={sku} onChange={(e) => setSku(e.target.value)} className={inputCls + " font-mono"} />
            </label>
          </div>
          <label className="block font-bold text-slate-700">
            <span className="block mb-1">{t.name}</span>
            <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.brand}</span>
              <select required value={brandId} onChange={(e) => setBrandId(e.target.value)} className={inputCls}>
                <option value="">{t.selectPlaceholder}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.category}</span>
              <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>
                <option value="">{t.selectPlaceholder}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.location}</span>
              <input maxLength={32} value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls + " font-mono"} />
            </label>
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.stock}</span>
              <input type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} className={inputCls} />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.retail}</span>
              <input type="number" min={0} step={1000} value={retail} onChange={(e) => setRetail(e.target.value)} className={inputCls} />
            </label>
            {b2b && (
            <label className="block font-bold text-slate-700">
              <span className="block mb-1">{t.wholesale}</span>
              <input type="number" min={0} step={1000} value={wholesale} onChange={(e) => setWholesale(e.target.value)} className={inputCls} />
            </label>
            )}
          </div>
          <div className="pt-3 border-t border-slate-100 flex gap-2">
            <button type="submit" disabled={saving} className="flex-1 min-h-[40px] rounded-lg bg-sky-600 hover:bg-sky-800 text-white font-bold text-xs disabled:opacity-50 cursor-pointer">
              {t.save}
            </button>
            <button type="button" onClick={onClose} className="px-4 min-h-[40px] rounded-lg border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer">
              {t.cancel}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  );
}
