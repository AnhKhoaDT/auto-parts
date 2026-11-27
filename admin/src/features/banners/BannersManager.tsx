"use client";

import { useEffect, useState, useTransition } from "react";
import { Plus, Edit2, Trash2, CheckCircle2, XCircle, Megaphone, X, ShieldCheck, Search } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminBannerApi, MarketingBanner } from "@/lib/api";

interface BannersManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

// BannersManager provides marketing banner CMS controls with live storefront preview.
export default function BannersManager({ dict }: BannersManagerProps) {
  const [banners, setBanners] = useState<MarketingBanner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [editingBanner, setEditingBanner] = useState<MarketingBanner | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [formBadge, setFormBadge] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formSubtitle, setFormSubtitle] = useState("");
  const [formLinkUrl, setFormLinkUrl] = useState("/phu-tung");
  const [formOrder, setFormOrder] = useState(1);
  const [formIsActive, setFormIsActive] = useState(true);

  const fetchBanners = async () => {
    try {
      setIsLoading(true);
      const res = await adminBannerApi.getBanners();
      setBanners(res.banners || []);
    } catch {
      // Keep existing banners on network or authorization failure
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBanners();
  }, []);

  const handleOpenCreateModal = () => {
    setEditingBanner(null);
    setFormBadge("100% Phụ tùng chuẩn mã OEM & Bảo hành điện tử");
    setFormTitle("");
    setFormSubtitle("");
    setFormLinkUrl("/phu-tung");
    setFormOrder(banners.length + 1);
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (b: MarketingBanner) => {
    setEditingBanner(b);
    setFormBadge(b.badge);
    setFormTitle(b.title);
    setFormSubtitle(b.subtitle);
    setFormLinkUrl(b.link_url);
    setFormOrder(b.display_order);
    setFormIsActive(b.is_active);
    setIsModalOpen(true);
  };

  const handleToggleActive = async (b: MarketingBanner) => {
    try {
      const nextActive = !b.is_active;
      await adminBannerApi.updateBanner(b.id, { is_active: nextActive });
      setBanners((prev) =>
        prev.map((item) => (item.id === b.id ? { ...item, is_active: nextActive } : item))
      );
    } catch {
      // Toggle failure handled silently
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(dict.banners.deleteConfirm)) return;
    try {
      await adminBannerApi.deleteBanner(id);
      setBanners((prev) => prev.filter((b) => b.id !== id));
    } catch {
      // Deletion error handled silently
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;

    startTransition(async () => {
      try {
        if (editingBanner) {
          const res = await adminBannerApi.updateBanner(editingBanner.id, {
            badge: formBadge.trim(),
            title: formTitle.trim(),
            subtitle: formSubtitle.trim(),
            link_url: formLinkUrl.trim(),
            display_order: Number(formOrder) || 1,
            is_active: formIsActive,
          });
          setBanners((prev) =>
            prev.map((b) => (b.id === editingBanner.id ? res.banner : b))
          );
        } else {
          const res = await adminBannerApi.createBanner({
            badge: formBadge.trim(),
            title: formTitle.trim(),
            subtitle: formSubtitle.trim(),
            link_url: formLinkUrl.trim(),
            image_url: "",
            gradient_style: "from-slate-900 via-slate-800 to-sky-950",
            display_order: Number(formOrder) || 1,
            is_active: formIsActive,
          });
          setBanners((prev) => [...prev, res.banner]);
        }
        setIsModalOpen(false);
      } catch {
        // Submission failure handled silently
      }
    });
  };

  const filteredBanners = banners.filter((b) => {
    if (statusFilter === "ACTIVE" && !b.is_active) return false;
    if (statusFilter === "INACTIVE" && b.is_active) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      if (!b.title.toLowerCase().includes(q) && !b.badge.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-sky-600" />
            {dict.banners.title}
          </h2>
          <p className="text-xs text-slate-500 mt-1">{dict.banners.subtitle}</p>
        </div>
        <button
          onClick={handleOpenCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition shadow-xs shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {dict.banners.addBanner}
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

      {/* Banners Content: Responsive Table on Desktop + Adaptive Cards on Mobile */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Mobile View (< 640px) */}
        <div className="block sm:hidden divide-y divide-slate-100">
          {isLoading ? (
            <div className="py-12 text-center text-slate-400">...</div>
          ) : filteredBanners.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs px-4">
              {dict.banners.empty}
            </div>
          ) : (
            filteredBanners.map((b) => (
              <div key={b.id} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                      #{b.display_order}
                    </span>
                    <button
                      onClick={() => handleToggleActive(b)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                        b.is_active
                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      {b.is_active ? (
                        <>
                          <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                          <span>{dict.banners.active}</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3 w-3 text-slate-400 shrink-0" />
                          <span>{dict.banners.inactive}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEditModal(b)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                      title={dict.banners.edit}
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(b.id)}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title={dict.banners.delete}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-900 leading-snug">{b.title}</h4>
                  {b.subtitle && (
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                      {b.subtitle}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {b.badge && (
                    <span className="px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md whitespace-nowrap">
                      {b.badge}
                    </span>
                  )}
                  {b.link_url && (
                    <span className="font-mono text-[10px] text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                      {b.link_url}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop View (>= 640px) with Horizontal Scroll Safety */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[760px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 w-20 whitespace-nowrap">{dict.banners.displayOrder}</th>
                <th className="py-3 px-4 whitespace-nowrap">{dict.banners.bannerTitle}</th>
                <th className="py-3 px-4 whitespace-nowrap">{dict.banners.badge}</th>
                <th className="py-3 px-4 whitespace-nowrap">{dict.banners.linkUrl}</th>
                <th className="py-3 px-4 w-36 whitespace-nowrap">{dict.banners.status}</th>
                <th className="py-3 px-4 w-24 text-right whitespace-nowrap">{dict.banners.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    ...
                  </td>
                </tr>
              ) : filteredBanners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    {dict.banners.empty}
                  </td>
                </tr>
              ) : (
                filteredBanners.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                      #{b.display_order}
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <div className="font-bold text-slate-900 line-clamp-1">{b.title}</div>
                      {b.subtitle && (
                        <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                          {b.subtitle}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="inline-block px-2.5 py-1 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md whitespace-nowrap">
                        {b.badge || "—"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {b.link_url}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        onClick={() => handleToggleActive(b)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                          b.is_active
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                        }`}
                      >
                        {b.is_active ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>{dict.banners.active}</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>{dict.banners.inactive}</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditModal(b)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title={dict.banners.edit}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(b.id)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title={dict.banners.delete}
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
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black uppercase text-slate-900 tracking-wider flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-sky-600" />
                {editingBanner ? dict.banners.editBanner : dict.banners.addBanner}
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
                <label className="block font-bold text-slate-700 mb-1">{dict.banners.badge}</label>
                <input
                  type="text"
                  value={formBadge}
                  onChange={(e) => setFormBadge(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.banners.bannerTitle} *</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.banners.subtitleLabel}</label>
                <textarea
                  rows={2}
                  value={formSubtitle}
                  onChange={(e) => setFormSubtitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.banners.linkUrl}</label>
                  <input
                    type="text"
                    value={formLinkUrl}
                    onChange={(e) => setFormLinkUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{dict.banners.displayOrder}</label>
                  <input
                    type="number"
                    min={1}
                    value={formOrder}
                    onChange={(e) => setFormOrder(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 bg-slate-50/50 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="bannerActiveCheckbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                />
                <label htmlFor="bannerActiveCheckbox" className="font-bold text-slate-700 cursor-pointer">
                  {dict.banners.active}
                </label>
              </div>

              {/* Live Preview */}
              <div className="mt-4 pt-3 border-t border-slate-100">
                <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                  {dict.banners.preview}
                </div>
                <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950 text-white shadow-md">
                  {formBadge && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-emerald-950/80 text-emerald-400 border border-emerald-500/30 mb-3">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{formBadge}</span>
                    </div>
                  )}
                  <h4 className="text-base sm:text-lg font-black tracking-tight text-white mb-1.5">
                    {formTitle || "..."}
                  </h4>
                  <p className="text-xs text-slate-300 line-clamp-2">
                    {formSubtitle || "..."}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold rounded-xl transition cursor-pointer"
                >
                  {dict.banners.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isPending || !formTitle.trim()}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-xl transition cursor-pointer shadow-xs"
                >
                  {dict.banners.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
