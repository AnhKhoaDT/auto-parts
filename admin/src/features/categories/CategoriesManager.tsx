"use client";

import { useEffect, useState, useTransition } from "react";
import { Plus, Edit2, Trash2, CheckCircle2, XCircle, Layers, X, Cog, Search } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminCategoryApi, AdminCategory } from "@/lib/api";

interface CategoriesManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

// CategoriesManager provides CRUD control for automotive mechanical operating systems.
export default function CategoriesManager({ dict }: CategoriesManagerProps) {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formSortOrder, setFormSortOrder] = useState(1);
  const [formIsActive, setFormIsActive] = useState(true);

  const fetchCategories = async () => {
    try {
      setIsLoading(true);
      const res = await adminCategoryApi.getCategories();
      setCategories(res.categories || []);
    } catch {
      // Retain existing category list
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleOpenCreateModal = () => {
    setEditingCategory(null);
    setFormCode("");
    setFormName("");
    setFormSlug("");
    setFormDesc("");
    setFormSortOrder(categories.length + 1);
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (c: AdminCategory) => {
    setEditingCategory(c);
    setFormCode(c.code);
    setFormName(c.name);
    setFormSlug(c.slug);
    setFormDesc(c.description || "");
    setFormSortOrder(c.sort_order);
    setFormIsActive(c.is_active);
    setIsModalOpen(true);
  };

  const handleToggleActive = async (c: AdminCategory) => {
    try {
      const nextActive = !c.is_active;
      await adminCategoryApi.updateCategory(c.id, { is_active: nextActive });
      setCategories((prev) =>
        prev.map((item) => (item.id === c.id ? { ...item, is_active: nextActive } : item))
      );
    } catch {
      // Toggle failure handled silently
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(dict.categories.deleteConfirm)) return;
    try {
      await adminCategoryApi.deleteCategory(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
    } catch {
      // Deletion error handled silently
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    startTransition(async () => {
      try {
        if (editingCategory) {
          const res = await adminCategoryApi.updateCategory(editingCategory.id, {
            name: formName.trim(),
            slug: formSlug.trim(),
            code: formCode.trim().toUpperCase(),
            description: formDesc.trim(),
            sort_order: Number(formSortOrder) || 1,
            is_active: formIsActive,
          });
          setCategories((prev) =>
            prev.map((c) => (c.id === editingCategory.id ? res.category : c))
          );
        } else {
          const res = await adminCategoryApi.createCategory({
            name: formName.trim(),
            slug: formSlug.trim(),
            code: formCode.trim().toUpperCase() || "SYS",
            description: formDesc.trim(),
            icon_name: "package",
            sort_order: Number(formSortOrder) || 1,
            is_active: formIsActive,
          });
          setCategories((prev) => [...prev, res.category]);
        }
        setIsModalOpen(false);
      } catch {
        // Submission failure handled silently
      }
    });
  };

  const filteredCategories = categories.filter((c) => {
    if (statusFilter === "ACTIVE" && !c.is_active) return false;
    if (statusFilter === "INACTIVE" && c.is_active) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      if (!c.name.toLowerCase().includes(q) && !(c.code || "").toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Layers className="h-5 w-5 text-sky-600" />
            {dict.categories.title}
          </h2>
          <p className="text-xs text-slate-500 mt-1">{dict.categories.subtitle}</p>
        </div>
        <button
          onClick={handleOpenCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition shadow-xs shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {dict.categories.addCategory}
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
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
        >
          <option value="ALL">{dict.filters.allStatuses}</option>
          <option value="ACTIVE">{dict.filters.active}</option>
          <option value="INACTIVE">{dict.filters.inactive}</option>
        </select>
      </div>

      {/* Categories Content: Mobile Card View + Desktop Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Mobile View (< 640px) */}
        <div className="block sm:hidden divide-y divide-slate-100">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400">...</div>
          ) : filteredCategories.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs px-4">
              {dict.categories.empty}
            </div>
          ) : (
            filteredCategories.map((c) => (
              <div key={c.id} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                      #{c.sort_order}
                    </span>
                    <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                      {c.code}
                    </span>
                    <button
                      onClick={() => handleToggleActive(c)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                        c.is_active
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      {c.is_active ? (
                        <>
                          <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                          <span>{dict.categories.active}</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3 w-3 text-slate-400 shrink-0" />
                          <span>{dict.categories.inactive}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditModal(c)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                      title={dict.categories.edit}
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(c.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title={dict.categories.delete}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-900 leading-snug">{c.name}</h4>
                  {c.description && (
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                      {c.description}
                    </p>
                  )}
                </div>

                <div className="pt-1">
                  <span className="font-mono text-[10px] text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                    /phu-tung?category={c.slug}
                  </span>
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
                <th className="py-3 px-4 w-20 whitespace-nowrap">{dict.categories.sortOrder}</th>
                <th className="py-3 px-4 w-28 whitespace-nowrap">{dict.categories.code}</th>
                <th className="py-3 px-4 whitespace-nowrap">{dict.categories.categoryName}</th>
                <th className="py-3 px-4 whitespace-nowrap">{dict.categories.slug}</th>
                <th className="py-3 px-4 w-36 whitespace-nowrap">{dict.categories.status}</th>
                <th className="py-3 px-4 w-24 text-right whitespace-nowrap">{dict.categories.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    ...
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    {dict.categories.empty}
                  </td>
                </tr>
              ) : (
                filteredCategories.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                      #{c.sort_order}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-black text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-md text-[11px]">
                        {c.code}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <div className="font-bold text-slate-900 line-clamp-1">{c.name}</div>
                      {c.description && (
                        <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                          {c.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {c.slug}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        onClick={() => handleToggleActive(c)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                          c.is_active
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        }`}
                      >
                        {c.is_active ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>{dict.categories.active}</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>{dict.categories.inactive}</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditModal(c)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title={dict.categories.edit}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(c.id)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title={dict.categories.delete}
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
                <Cog className="h-4 w-4 text-sky-600" />
                {editingCategory ? dict.categories.editCategory : dict.categories.addCategory}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.categories.code} *</label>
                  <input
                    type="text"
                    required
                    placeholder="ENG / BRK / SUS..."
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 uppercase font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.categories.sortOrder}</label>
                  <input
                    type="number"
                    min={1}
                    value={formSortOrder}
                    onChange={(e) => setFormSortOrder(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.categories.categoryName} *</label>
                <input
                  type="text"
                  required
                  placeholder="Hệ Thống Động Cơ & Máy"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.categories.slug}</label>
                <input
                  type="text"
                  placeholder="phu-tung-dong-co"
                  value={formSlug}
                  onChange={(e) => setFormSlug(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono text-slate-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.categories.description}</label>
                <textarea
                  rows={2}
                  placeholder="Bugi, cuộn đánh lửa, lọc nhớt, dây curoa..."
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="categoryActiveCheckbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <label htmlFor="categoryActiveCheckbox" className="font-bold text-slate-700 cursor-pointer">
                  {dict.categories.active}
                </label>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold rounded-xl transition cursor-pointer"
                >
                  {dict.categories.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isPending || !formName.trim()}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-xl transition cursor-pointer shadow-xs"
                >
                  {dict.categories.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
