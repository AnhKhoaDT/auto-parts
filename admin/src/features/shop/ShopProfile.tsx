"use client";

import { FormEvent, useEffect, useState } from "react";
import { authFetch, getApiUrl } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";

const FIELDS = ["shop_name", "phone", "address", "province", "logo_url", "description", "bank_code", "bank_name", "bank_account_number", "bank_account_name"] as const;
type Profile = Record<(typeof FIELDS)[number], string> & { supports_cod: boolean };

const input = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none";

const bankOf = (p: Record<(typeof FIELDS)[number], string>) =>
  [p.bank_code, p.bank_name, p.bank_account_number, p.bank_account_name].map((v) => v.trim()).join("|");

// ShopProfile lets a shop edit what buyers see and where it gets paid.
export default function ShopProfile() {
  const t = getDictionary("vi").shopProfile;
  const [form, setForm] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedBank, setSavedBank] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    authFetch(`${getApiUrl()}/seller/me`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((shop: Partial<Profile>) => {
        const values = Object.fromEntries(FIELDS.map((f) => [f, shop[f] ?? ""])) as Record<(typeof FIELDS)[number], string>;
        setForm({ ...values, supports_cod: shop.supports_cod ?? true });
        setSavedBank(bankOf(values));
      })
      .catch(() => toast.error(t.error));
  }, [t.error]);

  const upload = async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    const res = await authFetch(`${getApiUrl()}/seller/manage/upload`, { method: "POST", body }).catch(() => null);
    if (!res?.ok) return toast.error(t.error);
    const { url } = (await res.json()) as { url: string };
    setForm((f) => f && { ...f, logo_url: url });
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await authFetch(`${getApiUrl()}/seller/profile`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, current_password: password }) }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      setSavedBank(bankOf(form!));
      setPassword("");
      toast.success(t.saved);
    } else toast.error(res?.status === 403 ? t.wrongPassword : t.error);
  };

  if (!form) return null;
  return (
    <form onSubmit={save} className="max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <h1 className="text-xl font-bold text-slate-900">{t.title}</h1>
      <div className="flex items-center gap-4">
        {form.logo_url ? <img src={form.logo_url} alt="" className="h-16 w-16 rounded-lg border border-slate-200 object-cover" /> : <span className="h-16 w-16 rounded-lg bg-slate-100" />}
        <label className="flex h-11 cursor-pointer items-center rounded-lg border border-slate-300 px-3 text-sm font-medium">
          {t.changeLogo}
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.filter((f) => f !== "logo_url").map((field) => (
          <label key={field} className={`block text-sm font-medium ${field === "description" || field === "address" ? "sm:col-span-2" : ""}`}>
            <span className="mb-1 block">{t.fields[field]}</span>
            <input value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} required={["shop_name", "phone", "address"].includes(field)} className={input} />
          </label>
        ))}
      </div>
      {bankOf(form) !== savedBank && (
        <label className="block max-w-sm text-sm font-medium">
          <span className="mb-1 block">{t.currentPassword}</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required className={input} />
        </label>
      )}
      <label className="flex min-h-[44px] items-center gap-3 text-sm">
        <input type="checkbox" checked={form.supports_cod} onChange={(e) => setForm({ ...form, supports_cod: e.target.checked })} className="h-4 w-4" />
        {t.fields.supports_cod}
      </label>
      <button type="submit" disabled={saving} className="h-11 rounded-lg bg-slate-900 px-5 text-sm font-bold text-white disabled:opacity-50">
        {t.save}
      </button>
    </form>
  );
}
