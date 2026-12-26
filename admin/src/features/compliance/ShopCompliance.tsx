"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "@/components/ui/ToastProvider";
import { getDictionary } from "@/lib/i18n";
import { complianceRequest, FeeState, formatDay, Verification } from "./api";

const FIELDS = ["legal_name", "id_number", "tax_code", "address"] as const;
const input = "mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none";

// ShopNotices warns an unverified shop and announces a scheduled commission increase.
export function ShopNotices() {
  const t = getDictionary("vi").compliance;
  const [verification, setVerification] = useState<Verification | null>(null);
  const [fee, setFee] = useState<FeeState | null>(null);

  useEffect(() => {
    complianceRequest<Verification>("/seller/verification").then(setVerification).catch(() => setVerification(null));
    complianceRequest<FeeState>("/seller/fee").then(setFee).catch(() => setFee(null));
  }, []);

  return (
    <>
      {verification && verification.status !== "VERIFIED" && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {verification.required ? t.unverifiedRequired : t.unverified}
        </p>
      )}
      {fee?.pending_rate !== undefined && fee.effective_at && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {t.pendingFee
            .replace("{current}", String(fee.current_rate))
            .replace("{next}", String(fee.pending_rate))
            .replace("{date}", formatDay(fee.effective_at))}
        </p>
      )}
    </>
  );
}

// ShopVerification is where the owner submits the shop's legal identity.
export default function ShopVerification() {
  const t = getDictionary("vi").compliance;
  const [form, setForm] = useState<Verification | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    complianceRequest<Verification>("/seller/verification")
      .then(setForm)
      .catch(() => toast.error(t.error));
  }, [t.error]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      setForm(await complianceRequest<Verification>("/seller/verification", "PUT", form));
      toast.success(t.submitted);
    } catch (err) {
      toast.error((err as Error).message === "400" ? t.invalid : t.error);
    } finally {
      setSaving(false);
    }
  };

  if (!form) return null;
  return (
    <form onSubmit={save} className="mt-4 max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-bold text-slate-900">{t.title}</h2>
      <p className="text-sm text-slate-600">{t.status[form.status]}</p>
      {form.reason && <p className="text-sm text-rose-700">{form.reason}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {t.fields.legal_type}
          <select required value={form.legal_type} onChange={(e) => setForm({ ...form, legal_type: e.target.value as Verification["legal_type"] })} className={input}>
            <option value="">{t.choose}</option>
            {(["INDIVIDUAL", "HOUSEHOLD", "COMPANY"] as const).map((type) => (
              <option key={type} value={type}>{t.types[type]}</option>
            ))}
          </select>
        </label>
        {FIELDS.map((field) => (
          <label key={field} className={`block text-sm font-medium ${field === "address" ? "sm:col-span-2" : ""}`}>
            {t.fields[field]}
            <input required value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} className={input} />
          </label>
        ))}
      </div>
      <p className="text-xs text-slate-500">{t.privacyNote}</p>
      <button type="submit" disabled={saving} className="h-11 rounded-lg bg-slate-900 px-5 text-sm font-bold text-white disabled:opacity-50">{t.submit}</button>
    </form>
  );
}
