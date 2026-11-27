"use client";

import { useEffect, useState, useTransition } from "react";
import { Plus, Edit2, Trash2, Building2, X, ShieldCheck, Search } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminBrandApi, AdminBrand } from "@/lib/api";

interface BrandsManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

// BrandsManager provides administrative controls for car makes and parts manufacturers.
export default function BrandsManager({ dict }: BrandsManagerProps) {
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingBrand, setEditingBrand] = useState<AdminBrand | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [searchQuery, setSearchQuery] = useState("");
  const [oemFilter, setOemFilter] = useState<"ALL" | "OEM" | "AFTERMARKET">("ALL");

  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCountry, setFormCountry] = useState("Japan");
  const [formLogoUrl, setFormLogoUrl] = useState("");
  const [formIsOem, setFormIsOem] = useState(true);

  const fetchBrands = async () => {
    try {
      setIsLoading(true);
      const res = await adminBrandApi.getBrands();
      setBrands(res.brands || []);
    } catch {
      // Retain existing brands
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, []);

  const handleOpenCreateModal = () => {
    setEditingBrand(null);
    setFormName("");
    setFormSlug("");
    setFormCountry("Japan");
    setFormLogoUrl("");
    setFormIsOem(true);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (b: AdminBrand) => {
    setEditingBrand(b);
    setFormName(b.name);
    setFormSlug(b.slug);
    setFormCountry(b.country || "");
    setFormLogoUrl(b.logo_url || "");
    setFormIsOem(b.is_oem);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(dict.brandManager.deleteConfirm)) return;
    try {
      await adminBrandApi.deleteBrand(id);
      setBrands((prev) => prev.filter((b) => b.id !== id));
    } catch {
      // Deletion error handled silently
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    startTransition(async () => {
      try {
        if (editingBrand) {
          const res = await adminBrandApi.updateBrand(editingBrand.id, {
            name: formName.trim(),
            slug: formSlug.trim(),
            country: formCountry.trim(),
            logo_url: formLogoUrl.trim(),
            is_oem: formIsOem,
          });
          setBrands((prev) =>
            prev.map((b) => (b.id === editingBrand.id ? res.brand : b))
          );
        } else {
          const res = await adminBrandApi.createBrand({
            name: formName.trim(),
            slug: formSlug.trim(),
            country: formCountry.trim(),
            logo_url: formLogoUrl.trim(),
            is_oem: formIsOem,
          });
          setBrands((prev) => [...prev, res.brand]);
        }
        setIsModalOpen(false);
      } catch {
        // Submission failure handled silently
      }
    });
  };

  const filteredBrands = brands.filter((b) => {
    if (oemFilter === "OEM" && !b.is_oem) return false;
    if (oemFilter === "AFTERMARKET" && b.is_oem) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      if (!b.name.toLowerCase().includes(q) && !b.country.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-sky-600" />
            {dict.brandManager.title}
          </h2>
          <p className="text-xs text-slate-500 mt-1">{dict.brandManager.subtitle}</p>
        </div>
        <button
          onClick={handleOpenCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition shadow-xs shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {dict.brandManager.addBrand}
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 bg-white border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 py-1.5 flex-1 max-w-sm transition">
          <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={dict.filters.searchKeyword}
            className="w-full text-xs bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-slate-800 placeholder-slate-400"
          />
        </div>
        <select
          value={oemFilter}
          onChange={(e) => setOemFilter(e.target.value as "ALL" | "OEM" | "AFTERMARKET")}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
        >
          <option value="ALL">{dict.filters.allStatuses}</option>
          <option value="OEM">{dict.brandManager.isOemYes}</option>
          <option value="AFTERMARKET">{dict.brandManager.isOemNo}</option>
        </select>
      </div>

      {/* Brands Content: Mobile Cards + Desktop Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Mobile View (< 640px) */}
        <div className="block sm:hidden divide-y divide-slate-100">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400">...</div>
          ) : filteredBrands.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs px-4">
              {dict.brandManager.empty}
            </div>
          ) : (
            filteredBrands.map((b) => (
              <div key={b.id} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{b.name}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        b.is_oem
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {b.is_oem ? dict.brandManager.isOemYes : dict.brandManager.isOemNo}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditModal(b)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                      title={dict.brandManager.edit}
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(b.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title={dict.brandManager.delete}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{b.country || "—"}</span>
                  <span>•</span>
                  <span className="font-mono text-[11px] text-slate-400">{b.slug}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop View (>= 640px) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[760px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-52 whitespace-nowrap">{dict.brandManager.brandName}</th>
                <th className="py-3 px-4 w-36 whitespace-nowrap">{dict.brandManager.slug}</th>
                <th className="py-3 px-4 w-36 whitespace-nowrap">{dict.brandManager.country}</th>
                <th className="py-3 px-4 w-40 whitespace-nowrap">{dict.brandManager.isOem}</th>
                <th className="py-3 px-4 whitespace-nowrap">{dict.brandManager.logoUrl}</th>
                <th className="py-3 px-4 w-24 text-right whitespace-nowrap">{dict.brandManager.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    ...
                  </td>
                </tr>
              ) : filteredBrands.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    {dict.brandManager.empty}
                  </td>
                </tr>
              ) : (
                filteredBrands.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {b.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {b.slug}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                      {b.country || "—"}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          b.is_oem
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {b.is_oem && <ShieldCheck className="h-3 w-3 text-emerald-600" />}
                        <span>{b.is_oem ? dict.brandManager.isOemYes : dict.brandManager.isOemNo}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400 truncate max-w-[200px]">
                      {b.logo_url || "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditModal(b)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title={dict.brandManager.edit}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(b.id)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title={dict.brandManager.delete}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
                <Building2 className="h-4 w-4 text-sky-600" />
                {editingBrand ? dict.brandManager.editBrand : dict.brandManager.addBrand}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="my-4 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.brandManager.brandName} *</label>
                <input
                  type="text"
                  required
                  placeholder="Toyota / Denso Japan / Bosch..."
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.brandManager.slug}</label>
                  <input
                    type="text"
                    placeholder="toyota / denso"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono text-slate-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.brandManager.country}</label>
                  <input
                    type="text"
                    placeholder="Japan / Germany / Korea..."
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.brandManager.logoUrl}</label>
                <input
                  type="text"
                  placeholder="/brands/toyota.svg"
                  value={formLogoUrl}
                  onChange={(e) => setFormLogoUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono text-slate-600"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="brandOemCheckbox"
                  checked={formIsOem}
                  onChange={(e) => setFormIsOem(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <label htmlFor="brandOemCheckbox" className="font-bold text-slate-700 cursor-pointer">
                  {dict.brandManager.isOemYes} (OEM / Hãng Xe)
                </label>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold rounded-xl transition cursor-pointer"
                >
                  {dict.brandManager.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isPending || !formName.trim()}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-xl transition cursor-pointer shadow-xs"
                >
                  {dict.brandManager.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
