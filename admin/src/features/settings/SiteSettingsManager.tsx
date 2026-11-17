"use client";

import { useEffect, useState } from "react";
import {
  Sliders,
  Save,
  CheckCircle2,
  AlertCircle,
  Building2,
  ShieldCheck,
  RotateCcw,
  Loader2,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminSettingsApi, SiteSettings } from "@/lib/api";

interface SiteSettingsManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

const DEFAULT_SETTINGS: SiteSettings = {
  id: "default",
  hotline: "097 3333 217",
  zalo: "097 3333 217",
  working_hours: "T2 - T7: 8:00 - 17:30",
  announcement: "100% Phụ tùng chính hãng & OEM chuẩn mã",
  headquarters_address: "467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh",
  warehouse_address: "Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội",
  copyright_text: "© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.",
  value_props: [
    { id: "vp1", title: "Chuẩn mã lắp vừa 100%", description: "Đối soát chéo dữ liệu EPC hãng trước khi giao", icon: "ShieldCheck" },
    { id: "vp2", title: "Giao hỏa tốc 2H", description: "Hỗ trợ gara nhận hàng nhanh kịp tiến độ sửa xe", icon: "Zap" },
    { id: "vp3", title: "Bảo hành QR điện tử", description: "Kích hoạt bằng mã QR dán trên từng chi tiết", icon: "CheckCircle2" },
    { id: "vp4", title: "Đổi trả 7 ngày", description: "Đổi mới lập tức nếu có bất kỳ sai lệch kích thước", icon: "Clock" },
  ],
  updated_at: new Date().toISOString(),
};

// SiteSettingsManager provides industrial CMS controls with explicit dirty and saved states.
export default function SiteSettingsManager({ dict }: SiteSettingsManagerProps) {
  const [savedSettings, setSavedSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [formSettings, setFormSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    let isMounted = true;

    // Check localStorage cache first for immediate responsiveness
    try {
      const local = localStorage.getItem("kv_site_settings");
      if (local) {
        const parsed = JSON.parse(local);
        setSavedSettings(parsed);
        setFormSettings(parsed);
      }
    } catch {}

    adminSettingsApi
      .getSettings()
      .then((res) => {
        if (isMounted && res.settings) {
          setSavedSettings(res.settings);
          setFormSettings(res.settings);
          try {
            localStorage.setItem("kv_site_settings", JSON.stringify(res.settings));
          } catch {}
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const isDirty = JSON.stringify(savedSettings) !== JSON.stringify(formSettings);

  const handleValuePropChange = (index: number, field: "title" | "description", val: string) => {
    setFormSettings((prev) => {
      const nextProps = [...prev.value_props];
      if (nextProps[index]) {
        nextProps[index] = { ...nextProps[index], [field]: val };
      }
      return { ...prev, value_props: nextProps };
    });
  };

  const handleUndo = () => {
    setFormSettings(savedSettings);
    setNotification(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDirty || isSaving) return;

    setIsSaving(true);
    setNotification(null);
    try {
      const res = await adminSettingsApi.updateSettings(formSettings);
      if (res.settings) {
        setSavedSettings(res.settings);
        setFormSettings(res.settings);
        try {
          localStorage.setItem("kv_site_settings", JSON.stringify(res.settings));
        } catch {}
        setNotification({ type: "success", message: dict.siteSettings.saveSuccess });
      }
    } catch (err: any) {
      // LocalStorage persistence fallback for offline dev
      try {
        localStorage.setItem("kv_site_settings", JSON.stringify(formSettings));
        setSavedSettings(formSettings);
        setNotification({ type: "success", message: dict.siteSettings.saveSuccess });
      } catch {
        setNotification({ type: "error", message: err?.message || dict.siteSettings.saveError });
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center text-xs font-semibold text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
        <span>Loading CMS settings...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header with Saved / Unsaved State Badges and Single Action Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Sliders className="h-5 w-5 text-sky-600" />
              <span>{dict.siteSettings.title}</span>
            </h2>

            {/* Real-time Saved vs Editing Status Badge */}
            {isDirty ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                <span>{dict.siteSettings.unsavedStatus}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>{dict.siteSettings.savedStatus}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">{dict.siteSettings.subtitle}</p>
        </div>

        {/* Action Controls: Undo and Save Button */}
        <div className="flex items-center gap-2 shrink-0">
          {isDirty && (
            <button
              type="button"
              onClick={handleUndo}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{dict.siteSettings.undoButton}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs shadow-sm transition cursor-pointer ${
              isDirty
                ? "bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20"
                : "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-70"
            }`}
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{isSaving ? dict.siteSettings.saving : dict.siteSettings.saveButton}</span>
          </button>
        </div>
      </div>

      {notification && (
        <div
          className={`p-3.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Section 1: Contact, Header & Locations */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building2 className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
              {dict.siteSettings.contactSection}
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                {dict.siteSettings.hotline}
              </label>
              <input
                type="text"
                value={formSettings.hotline}
                onChange={(e) => setFormSettings({ ...formSettings, hotline: e.target.value })}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                {dict.siteSettings.zalo}
              </label>
              <input
                type="text"
                value={formSettings.zalo}
                onChange={(e) => setFormSettings({ ...formSettings, zalo: e.target.value })}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                {dict.siteSettings.workingHours}
              </label>
              <input
                type="text"
                value={formSettings.working_hours}
                onChange={(e) => setFormSettings({ ...formSettings, working_hours: e.target.value })}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                {dict.siteSettings.announcement}
              </label>
              <input
                type="text"
                value={formSettings.announcement}
                onChange={(e) => setFormSettings({ ...formSettings, announcement: e.target.value })}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                {dict.siteSettings.headquartersAddress}
              </label>
              <input
                type="text"
                value={formSettings.headquarters_address}
                onChange={(e) => setFormSettings({ ...formSettings, headquarters_address: e.target.value })}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                {dict.siteSettings.warehouseAddress}
              </label>
              <input
                type="text"
                value={formSettings.warehouse_address}
                onChange={(e) => setFormSettings({ ...formSettings, warehouse_address: e.target.value })}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                {dict.siteSettings.copyrightText}
              </label>
              <input
                type="text"
                value={formSettings.copyright_text}
                onChange={(e) => setFormSettings({ ...formSettings, copyright_text: e.target.value })}
                className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
              />
            </div>
          </div>
        </div>

        {/* Section 2: 4 Service Value Props */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
              {dict.siteSettings.valuePropsSection}
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {formSettings.value_props.map((prop, idx) => (
              <div key={prop.id || idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-slate-900 text-[10px] font-black text-white shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Card #{idx + 1}
                  </span>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                    {dict.siteSettings.cardTitle}
                  </label>
                  <input
                    type="text"
                    value={prop.title}
                    onChange={(e) => handleValuePropChange(idx, "title", e.target.value)}
                    className="w-full text-xs font-bold px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600 transition"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                    {dict.siteSettings.cardDesc}
                  </label>
                  <input
                    type="text"
                    value={prop.description}
                    onChange={(e) => handleValuePropChange(idx, "description", e.target.value)}
                    className="w-full text-xs font-medium px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600 transition text-slate-600"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}
