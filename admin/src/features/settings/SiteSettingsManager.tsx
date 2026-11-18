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
  Phone,
  FileText,
  CreditCard,
  Plus,
  Trash2,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminSettingsApi, FooterLinkItem, SiteSettings, ValuePropItem } from "@/lib/api";

interface SiteSettingsManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

type TabKey = "general" | "company" | "footer" | "value_props";

const DEFAULT_SETTINGS: SiteSettings = {
  id: "default",
  hotline: "097 3333 217",
  zalo: "097 3333 217",
  working_hours: "T2 - T7: 8:00 - 17:30",
  announcement: "100% Phụ tùng chính hãng & OEM chuẩn mã",
  company_name: "CÔNG TY TNHH PHỤ TÙNG Ô TÔ KV",
  support_email: "hotro@phutungotokv.vn",
  headquarters_address: "467 An Dương Vương, Phường Chợ Quán, Quận 5, TP. Hồ Chí Minh",
  warehouse_address: "Chi nhánh kho Bắc: 88 Tam Trinh, Quận Hoàng Mai, Hà Nội",
  copyright_text: "© 2026 AutoParts Store. Toàn bộ bản quyền được bảo hộ. Thiết kế công thái học theo tiêu chuẩn phụ tùng ô tô.",
  payment_desc: "Hỗ trợ chuyển khoản VietQR, COD nhận hàng kiểm tra, thẻ tín dụng & bảo lãnh công nợ Gara.",
  payment_methods: ["VietQR", "COD", "Visa / Master"],
  customer_support_links: [
    { title: "Hướng dẫn tra 17 ký tự số khung VIN", url: "#" },
    { title: "Chính sách kích hoạt bảo hành QR", url: "/bao-hanh" },
    { title: "Chính sách đổi trả trong 7 ngày", url: "#" },
    { title: "Chính sách giao hỏa tốc 2H cho Gara", url: "#" },
  ],
  about_links: [
    { title: "Giới thiệu giải pháp số hóa phụ tùng", url: "#" },
    { title: "Cam kết phân cấp chuẩn OEM 100%", url: "#" },
    { title: "Mạng lưới Gara đối tác toàn quốc", url: "#" },
    { title: "Tuyển dụng kỹ sư phụ tùng", url: "#" },
  ],
  value_props: [
    { id: "vp1", title: "Chuẩn mã lắp vừa 100%", description: "Đối soát chéo dữ liệu EPC hãng trước khi giao", icon: "ShieldCheck" },
    { id: "vp2", title: "Giao hỏa tốc 2H", description: "Hỗ trợ gara nhận hàng nhanh kịp tiến độ sửa xe", icon: "Zap" },
    { id: "vp3", title: "Bảo hành QR điện tử", description: "Kích hoạt bằng mã QR dán trên từng chi tiết", icon: "CheckCircle2" },
    { id: "vp4", title: "Đổi trả 7 ngày", description: "Đổi mới lập tức nếu có bất kỳ sai lệch kích thước", icon: "Clock" },
  ],
  updated_at: new Date().toISOString(),
};

// SiteSettingsManager provides industrial CMS controls with pure PostgreSQL persistence and tabbed layout.
export default function SiteSettingsManager({ dict }: SiteSettingsManagerProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("general");
  const [savedSettings, setSavedSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [formSettings, setFormSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [paymentMethodsStr, setPaymentMethodsStr] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    let isMounted = true;
    adminSettingsApi
      .getSettings()
      .then((res) => {
        if (isMounted && res.settings) {
          const loaded: SiteSettings = {
            ...DEFAULT_SETTINGS,
            ...res.settings,
            payment_methods: res.settings.payment_methods || DEFAULT_SETTINGS.payment_methods,
            customer_support_links: res.settings.customer_support_links || DEFAULT_SETTINGS.customer_support_links,
            about_links: res.settings.about_links || DEFAULT_SETTINGS.about_links,
            value_props: res.settings.value_props || DEFAULT_SETTINGS.value_props,
          };
          setSavedSettings(loaded);
          setFormSettings(loaded);
          setPaymentMethodsStr(loaded.payment_methods.join(", "));
        }
      })
      .catch((err) => {
        if (isMounted) {
          setNotification({ type: "error", message: err?.message || dict.siteSettings.saveError });
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [dict.siteSettings.saveError]);

  const isDirty = JSON.stringify(savedSettings) !== JSON.stringify(formSettings);

  const handleUndo = () => {
    setFormSettings(savedSettings);
    setPaymentMethodsStr(savedSettings.payment_methods.join(", "));
    setNotification(null);
  };

  const handlePaymentMethodsChange = (val: string) => {
    setPaymentMethodsStr(val);
    const parsed = val
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    setFormSettings((prev) => ({ ...prev, payment_methods: parsed }));
  };

  const handleLinkChange = (
    listType: "customer_support_links" | "about_links",
    index: number,
    field: keyof FooterLinkItem,
    val: string
  ) => {
    setFormSettings((prev) => {
      const nextList = [...prev[listType]];
      if (nextList[index]) {
        nextList[index] = { ...nextList[index], [field]: val };
      }
      return { ...prev, [listType]: nextList };
    });
  };

  const handleAddLink = (listType: "customer_support_links" | "about_links") => {
    setFormSettings((prev) => ({
      ...prev,
      [listType]: [...prev[listType], { title: "", url: "#" }],
    }));
  };

  const handleDeleteLink = (listType: "customer_support_links" | "about_links", index: number) => {
    setFormSettings((prev) => ({
      ...prev,
      [listType]: prev[listType].filter((_, idx) => idx !== index),
    }));
  };

  const handleValuePropChange = (index: number, field: keyof ValuePropItem, val: string) => {
    setFormSettings((prev) => {
      const nextProps = [...prev.value_props];
      if (nextProps[index]) {
        nextProps[index] = { ...nextProps[index], [field]: val };
      }
      return { ...prev, value_props: nextProps };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDirty || isSaving) return;

    setIsSaving(true);
    setNotification(null);
    try {
      const res = await adminSettingsApi.updateSettings(formSettings);
      if (res.settings) {
        const updated: SiteSettings = {
          ...formSettings,
          ...res.settings,
        };
        setSavedSettings(updated);
        setFormSettings(updated);
        setPaymentMethodsStr(updated.payment_methods.join(", "));
        setNotification({ type: "success", message: dict.siteSettings.saveSuccess });
      }
    } catch (err: any) {
      setNotification({ type: "error", message: err?.message || dict.siteSettings.saveError });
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

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("general")}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === "general"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Phone className="h-4 w-4" />
          <span>{dict.siteSettings.tabGeneral}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("company")}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === "company"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>{dict.siteSettings.tabCompany}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("footer")}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === "footer"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>{dict.siteSettings.tabFooter}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("value_props")}
          className={`pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === "value_props"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{dict.siteSettings.tabValueProps}</span>
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Tab 1: Header & Contacts */}
        {activeTab === "general" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Phone className="h-4 w-4 text-sky-600" />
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
            </div>
          </div>
        )}

        {/* Tab 2: Company & Locations */}
        {activeTab === "company" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Building2 className="h-4 w-4 text-sky-600" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                {dict.siteSettings.companySection}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  {dict.siteSettings.companyName}
                </label>
                <input
                  type="text"
                  value={formSettings.company_name}
                  onChange={(e) => setFormSettings({ ...formSettings, company_name: e.target.value })}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  {dict.siteSettings.supportEmail}
                </label>
                <input
                  type="email"
                  value={formSettings.support_email}
                  onChange={(e) => setFormSettings({ ...formSettings, support_email: e.target.value })}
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
            </div>
          </div>
        )}

        {/* Tab 3: Footer, Links & Policies */}
        {activeTab === "footer" && (
          <div className="space-y-6">
            {/* Column 2: Customer Support Links */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-sky-600" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                    {dict.siteSettings.customerSupportSection}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddLink("customer_support_links")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{dict.siteSettings.addLink}</span>
                </button>
              </div>

              <div className="space-y-3">
                {formSettings.customer_support_links.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">{dict.siteSettings.noLinks}</p>
                ) : (
                  formSettings.customer_support_links.map((link, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder={dict.siteSettings.linkTitle}
                          value={link.title}
                          onChange={(e) => handleLinkChange("customer_support_links", idx, "title", e.target.value)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600"
                        />
                        <input
                          type="text"
                          placeholder={dict.siteSettings.linkUrl}
                          value={link.url}
                          onChange={(e) => handleLinkChange("customer_support_links", idx, "url", e.target.value)}
                          className="text-xs font-mono px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600 text-slate-600"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteLink("customer_support_links", idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title={dict.siteSettings.deleteLink}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Column 3: About Us Links */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                    {dict.siteSettings.aboutSection}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddLink("about_links")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{dict.siteSettings.addLink}</span>
                </button>
              </div>

              <div className="space-y-3">
                {formSettings.about_links.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">{dict.siteSettings.noLinks}</p>
                ) : (
                  formSettings.about_links.map((link, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder={dict.siteSettings.linkTitle}
                          value={link.title}
                          onChange={(e) => handleLinkChange("about_links", idx, "title", e.target.value)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600"
                        />
                        <input
                          type="text"
                          placeholder={dict.siteSettings.linkUrl}
                          value={link.url}
                          onChange={(e) => handleLinkChange("about_links", idx, "url", e.target.value)}
                          className="text-xs font-mono px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600 text-slate-600"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteLink("about_links", idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        title={dict.siteSettings.deleteLink}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Column 4: Payment Methods & Copyright */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <CreditCard className="h-4 w-4 text-sky-600" />
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                  {dict.siteSettings.paymentSection}
                </h3>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.paymentDesc}
                  </label>
                  <textarea
                    rows={2}
                    value={formSettings.payment_desc}
                    onChange={(e) => setFormSettings({ ...formSettings, payment_desc: e.target.value })}
                    className="w-full text-xs font-medium px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.paymentMethods}
                  </label>
                  <input
                    type="text"
                    placeholder={dict.siteSettings.paymentMethodsPlaceholder}
                    value={paymentMethodsStr}
                    onChange={(e) => handlePaymentMethodsChange(e.target.value)}
                    className="w-full text-xs font-semibold px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>

                <div>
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
          </div>
        )}

        {/* Tab 4: 4 Service Value Props */}
        {activeTab === "value_props" && (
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
        )}
      </form>
    </div>
  );
}
