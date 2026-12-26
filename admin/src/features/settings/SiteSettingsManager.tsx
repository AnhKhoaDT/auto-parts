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
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminSettingsApi, FooterLinkItem, SiteSettings, ValuePropItem } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";

interface SiteSettingsManagerProps {
  dict: ReturnType<typeof getDictionary>;
  onSettingsSaved?: (settings: SiteSettings) => void;
}

type TabKey = "general" | "company" | "footer" | "value_props" | "features";

type LinkListKey = "customer_support_links" | "about_links" | "legal_links";

// Keys must match legalInfoKeys in the backend settings validation.
const LEGAL_INFO_KEYS = [
  "legal_representative", "business_reg_number", "business_reg_date", "business_reg_place", "tax_code",
  "moit_registration", "data_protection_contact", "data_retention", "complaint_response_time",
  "complaint_resolve_time", "return_window", "refund_time", "delivery_estimate", "recruitment_info",
] as const;

const EMPTY_SETTINGS: SiteSettings = {
  id: "",
  hotline: "",
  zalo: "",
  working_hours: "",
  announcement: "",
  company_name: "",
  support_email: "",
  headquarters_address: "",
  warehouse_address: "",
  copyright_text: "",
  payment_desc: "",
  payment_methods: [],
  customer_support_links: [],
  about_links: [],
  legal_links: [],
  legal_info: {},
  value_props: [],
  express_shipping_fee: 45000,
  standard_shipping_fee: 25000,
  free_ship_threshold: 1000000,
  bank_code: "ICB",
  bank_name: "VietinBank (Ngân hàng Công Thương Việt Nam)",
  bank_account_number: "102876693333",
  bank_account_name: "CONG TY TNHH PHU TUNG O TO KV",
  warranty_policies: [],
  feature_flags: { b2b_garage: true, b2b_fast_quote: true },
  updated_at: "",
};

// SiteSettingsManager provides industrial CMS controls with pure PostgreSQL persistence and tabbed layout.
export default function SiteSettingsManager({ dict, onSettingsSaved }: SiteSettingsManagerProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("general");
  const [savedSettings, setSavedSettings] = useState<SiteSettings>(EMPTY_SETTINGS);
  const [formSettings, setFormSettings] = useState<SiteSettings>(EMPTY_SETTINGS);
  const [paymentMethodsStr, setPaymentMethodsStr] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingBanks, setIsLoadingBanks] = useState(true);
  const [bankOptions, setBankOptions] = useState<{ code: string; label: string; fullName?: string }[]>(
    () => dict.siteSettings.bankOptions
  );
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoadingBanks(true);
    fetch("https://api.vietqr.io/v2/banks")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { data?: Array<{ code: string; shortName: string; name: string }> } | null) => {
        if (!active || !payload?.data || payload.data.length === 0) return;
        setBankOptions(
          payload.data.map((b) => ({
            code: b.code,
            label: `${b.code} - ${b.shortName}`,
            fullName: `${b.shortName} (${b.name})`,
          }))
        );
      })
      .catch(() => {
        // Keep localized fallback bankOptions when external VietQR API is unreachable.
      })
      .finally(() => {
        if (active) setIsLoadingBanks(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    adminSettingsApi
      .getSettings()
      .then((res) => {
        if (isMounted && res.settings) {
          const loaded: SiteSettings = {
            ...EMPTY_SETTINGS,
            ...res.settings,
            payment_methods: res.settings.payment_methods || [],
            customer_support_links: res.settings.customer_support_links || [],
            about_links: res.settings.about_links || [],
            legal_links: res.settings.legal_links || [],
            legal_info: res.settings.legal_info || {},
            value_props: res.settings.value_props || [],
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
    listType: LinkListKey,
    index: number,
    field: keyof FooterLinkItem,
    val: string
  ) => {
    setFormSettings((prev) => {
      const nextList = [...(prev[listType] ?? [])];
      if (nextList[index]) {
        nextList[index] = { ...nextList[index], [field]: val };
      }
      return { ...prev, [listType]: nextList };
    });
  };

  const handleAddLink = (listType: LinkListKey) => {
    setFormSettings((prev) => ({
      ...prev,
      [listType]: [...(prev[listType] ?? []), { title: "", url: "#" }],
    }));
  };

  const handleDeleteLink = (listType: LinkListKey, index: number) => {
    setFormSettings((prev) => ({
      ...prev,
      [listType]: (prev[listType] ?? []).filter((_, idx) => idx !== index),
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
        onSettingsSaved?.(updated);
        toast.success(dict.toast.settingsSaved);
      }
    } catch (err: any) {
      setNotification({ type: "error", message: err?.message || dict.siteSettings.saveError });
      toast.error(dict.toast.settingsError);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center text-xs font-semibold text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
        <span>{dict.auth.loading}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header with Saved / Unsaved State Badges and Single Action Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Sliders className="h-5 w-5 text-sky-600" />
              <span>{dict.siteSettings.title}</span>
            </h2>

            {/* Real-time Saved vs Editing Status Badge */}
            {isDirty ? (
              <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                <span>{dict.siteSettings.unsavedStatus}</span>
              </span>
            ) : (
              <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{dict.siteSettings.undoButton}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-xs shadow-sm transition cursor-pointer ${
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
          className={`p-3.5 rounded-lg text-xs font-bold flex items-center gap-2 border ${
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

      <select
        aria-label={dict.siteSettings.title}
        value={activeTab}
        onChange={(e) => setActiveTab(e.target.value as TabKey)}
        className="sm:hidden w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
      >
        <option value="general">{dict.siteSettings.tabGeneral}</option>
        <option value="company">{dict.siteSettings.tabCompany}</option>
        <option value="footer">{dict.siteSettings.tabFooter}</option>
        <option value="value_props">{dict.siteSettings.tabValueProps}</option>
        <option value="features">{dict.siteSettings.tabFeatures}</option>
      </select>
      <div className="hidden sm:flex flex-wrap border-b border-slate-200 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("general")}
          className={`shrink-0 pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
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
          className={`shrink-0 pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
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
          className={`shrink-0 pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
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
          className={`shrink-0 pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === "value_props"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{dict.siteSettings.tabValueProps}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("features")}
          className={`shrink-0 pb-3 px-3 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
            activeTab === "features"
              ? "border-sky-600 text-sky-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Sliders className="h-4 w-4" />
          <span>{dict.siteSettings.tabFeatures}</span>
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {activeTab === "features" && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                {dict.siteSettings.featuresSection}
              </h3>
              <p className="text-xs text-slate-500 mt-1">{dict.siteSettings.featuresHint}</p>
            </div>

            <div className="divide-y divide-slate-100">
              {(
                [
                  {
                    key: "forum",
                    title: dict.siteSettings.featureForumTitle,
                    desc: dict.siteSettings.featureForumDesc,
                  },
                  {
                    key: "sms_activation",
                    title: dict.siteSettings.featureSmsTitle,
                    desc: dict.siteSettings.featureSmsDesc,
                  },
                  {
                    key: "b2b_garage",
                    title: dict.siteSettings.featureB2bGarageTitle,
                    desc: dict.siteSettings.featureB2bGarageDesc,
                  },
                  {
                    key: "b2b_fast_quote",
                    title: dict.siteSettings.featureB2bQuoteTitle,
                    desc: dict.siteSettings.featureB2bQuoteDesc,
                  },
                ] as const
              ).filter((item) => (item.key !== "sms_activation" || formSettings.sms_available) && (!item.key.startsWith("b2b_") || formSettings.b2b_available)).map((item) => {
                // The forum and SMS activation are opt-in; the older flags are on until switched off.
                const enabled = item.key === "forum" || item.key === "sms_activation"
                  ? formSettings.feature_flags?.[item.key] === true
                  : formSettings.feature_flags?.[item.key] !== false;
                return (
                  <label
                    key={item.key}
                    className="py-4 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">{item.desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() =>
                        setFormSettings({
                          ...formSettings,
                          feature_flags: {
                            ...(formSettings.feature_flags || {}),
                            [item.key]: !enabled,
                          },
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                        enabled ? "bg-sky-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                          enabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </label>
                );
              })}
            </div>
          </div>
        )}
        {/* Tab 1: Header & Contacts */}
        {activeTab === "general" && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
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
                  maxLength={50}
                  value={formSettings.hotline}
                  onChange={(e) => setFormSettings({ ...formSettings, hotline: e.target.value })}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  {dict.siteSettings.zalo}
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={formSettings.zalo}
                  onChange={(e) => setFormSettings({ ...formSettings, zalo: e.target.value })}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  {dict.siteSettings.workingHours}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={formSettings.working_hours}
                  onChange={(e) => setFormSettings({ ...formSettings, working_hours: e.target.value })}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  {dict.siteSettings.announcement}
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={formSettings.announcement}
                  onChange={(e) => setFormSettings({ ...formSettings, announcement: e.target.value })}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
                {dict.siteSettings.shippingSection}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.expressShippingFee}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={formSettings.express_shipping_fee ?? 45000}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, express_shipping_fee: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.standardShippingFee}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={formSettings.standard_shipping_fee ?? 25000}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, standard_shipping_fee: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.freeShipThreshold}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={formSettings.free_ship_threshold ?? 1000000}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, free_ship_threshold: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
                {dict.siteSettings.vietqrSection}
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-[11px] font-bold text-slate-700 uppercase">
                      {dict.siteSettings.bankCode}
                    </label>
                    {isLoadingBanks && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-600">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{dict.siteSettings.loadingBanks}</span>
                      </span>
                    )}
                  </div>
                  <select
                    value={formSettings.bank_code || "ICB"}
                    disabled={isLoadingBanks}
                    onChange={(e) => {
                      const nextCode = e.target.value;
                      const matched = bankOptions.find((b) => b.code === nextCode);
                      setFormSettings({
                        ...formSettings,
                        bank_code: nextCode,
                        bank_name: matched?.fullName || matched?.label || formSettings.bank_name,
                      });
                    }}
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition disabled:opacity-60"
                  >
                    {isLoadingBanks ? (
                      <option value={formSettings.bank_code || "ICB"}>
                        {dict.siteSettings.loadingBanks}
                      </option>
                    ) : (
                      bankOptions.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.label}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.bankName}
                  </label>
                  <input
                    type="text"
                    value={formSettings.bank_name || ""}
                    onChange={(e) => setFormSettings({ ...formSettings, bank_name: e.target.value })}
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.bankAccountNumber}
                  </label>
                  <input
                    type="text"
                    value={formSettings.bank_account_number || ""}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, bank_account_number: e.target.value })
                    }
                    className="w-full text-xs font-mono font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    {dict.siteSettings.bankAccountName}
                  </label>
                  <input
                    type="text"
                    value={formSettings.bank_account_name || ""}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, bank_account_name: e.target.value.toUpperCase() })
                    }
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition uppercase"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  {dict.siteSettings.warrantyPolicySection}
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setFormSettings({
                      ...formSettings,
                      warranty_policies: [...(formSettings.warranty_policies || []), ""],
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{dict.siteSettings.addWarrantyPolicy}</span>
                </button>
              </div>
              <div className="space-y-2">
                {(formSettings.warranty_policies || []).map((policy, idx) => (
                  <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <span className="w-5 text-xs text-slate-400 text-right shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={policy}
                      onChange={(e) => {
                        const next = [...(formSettings.warranty_policies || [])];
                        next[idx] = e.target.value;
                        setFormSettings({ ...formSettings, warranty_policies: next });
                      }}
                      placeholder={dict.siteSettings.warrantyPolicyPlaceholder}
                      className="flex-1 min-w-0 basis-[calc(100%-28px)] sm:basis-0 text-xs px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...(formSettings.warranty_policies || [])];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        setFormSettings({ ...formSettings, warranty_policies: next });
                      }}
                      aria-label={dict.siteSettings.moveWarrantyPolicyUp}
                      title={dict.siteSettings.moveWarrantyPolicyUp}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer shrink-0"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === (formSettings.warranty_policies || []).length - 1}
                      onClick={() => {
                        const next = [...(formSettings.warranty_policies || [])];
                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                        setFormSettings({ ...formSettings, warranty_policies: next });
                      }}
                      aria-label={dict.siteSettings.moveWarrantyPolicyDown}
                      title={dict.siteSettings.moveWarrantyPolicyDown}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition cursor-pointer shrink-0"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = (formSettings.warranty_policies || []).filter((_, i) => i !== idx);
                        setFormSettings({ ...formSettings, warranty_policies: next });
                      }}
                      aria-label={dict.siteSettings.removeWarrantyPolicy}
                      title={dict.siteSettings.removeWarrantyPolicy}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Company & Locations */}
        {activeTab === "company" && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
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
                  maxLength={255}
                  value={formSettings.company_name}
                  onChange={(e) => setFormSettings({ ...formSettings, company_name: e.target.value })}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  {dict.siteSettings.supportEmail}
                </label>
                <input
                  type="email"
                  maxLength={100}
                  value={formSettings.support_email}
                  onChange={(e) => setFormSettings({ ...formSettings, support_email: e.target.value })}
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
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
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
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
                  className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Footer, Links & Policies */}
        {activeTab === "footer" && (
          <div className="space-y-6">
            {/* Column 2: Customer Support Links */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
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
                    <div key={idx} className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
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
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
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
                    <div key={idx} className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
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

            {/* Column 4: Legal Links */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                    {dict.siteSettings.legalSection}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddLink("legal_links")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{dict.siteSettings.addLink}</span>
                </button>
              </div>

              <div className="space-y-3">
                {(formSettings.legal_links ?? []).length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">{dict.siteSettings.noLinks}</p>
                ) : (
                  (formSettings.legal_links ?? []).map((link, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder={dict.siteSettings.linkTitle}
                          value={link.title}
                          onChange={(e) => handleLinkChange("legal_links", idx, "title", e.target.value)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600"
                        />
                        <input
                          type="text"
                          placeholder={dict.siteSettings.linkUrl}
                          value={link.url}
                          onChange={(e) => handleLinkChange("legal_links", idx, "url", e.target.value)}
                          className="text-xs font-mono px-3 py-1.5 rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-sky-600 text-slate-600"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteLink("legal_links", idx)}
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

            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                  {dict.siteSettings.legalInfoSection}
                </h3>
                <p className="text-xs text-slate-500 mt-1">{dict.siteSettings.legalInfoHint}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {LEGAL_INFO_KEYS.map((key) => (
                  <label key={key} className="block text-[11px] font-bold text-slate-700">
                    {dict.siteSettings.legalInfo[key]}
                    <input
                      type="text"
                      maxLength={500}
                      value={formSettings.legal_info?.[key] ?? ""}
                      onChange={(e) =>
                        setFormSettings({
                          ...formSettings,
                          legal_info: { ...formSettings.legal_info, [key]: e.target.value },
                        })
                      }
                      className="mt-1 w-full min-h-[44px] sm:min-h-0 text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Column 4: Payment Methods & Copyright */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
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
                    className="w-full text-xs font-medium px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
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
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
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
                    className="w-full text-xs font-semibold px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 focus:outline-none focus:border-sky-600 focus:bg-white transition"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: 4 Service Value Props */}
        {activeTab === "value_props" && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                {dict.siteSettings.valuePropsSection}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {formSettings.value_props.map((prop, idx) => (
                <div key={prop.id || idx} className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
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
