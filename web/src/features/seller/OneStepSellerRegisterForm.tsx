"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, Store } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl } from "@/lib/api";

interface BankOption {
  code: string;
  shortName: string;
  name: string;
}

interface OneStepSellerRegisterFormProps {
  bankOptions: BankOption[];
  loadingBanks: boolean;
}

const ADMIN_SELLER_LOGIN = `${process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001"}/seller/dang-nhap`;
const inputClass =
  "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10";

// OneStepSellerRegisterForm lets new merchants create a user account and PENDING shop together.
export default function OneStepSellerRegisterForm({
  bankOptions,
  loadingBanks,
}: OneStepSellerRegisterFormProps) {
  const dict = getDictionary("vi");
  const t = dict.seller;
  const o = t.onboarding;
  const r = dict.sellerRegister;

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [shopName, setShopName] = useState("");
  const [address, setAddress] = useState("");
  const [province, setProvince] = useState("");
  const [description, setDescription] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccNo, setBankAccNo] = useState("");
  const [bankAccName, setBankAccName] = useState("");
  const [supportsCod, setSupportsCod] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch(`${getApiUrl()}/sellers/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          phone: phone.trim(),
          shop_name: shopName.trim(),
          address: address.trim(),
          province: province.trim(),
          description: description.trim(),
          bank_code: bankCode.trim().toUpperCase(),
          bank_name: bankName.trim(),
          bank_account_number: bankAccNo.trim(),
          bank_account_name: bankAccName.trim(),
          supports_cod: supportsCod,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (data?.error?.code === "ERR_EMAIL_EXISTS" || res.status === 409) {
          setErrorMsg(r.emailExistsError);
        } else {
          setErrorMsg(data?.error?.message || t.common.errorGeneric);
        }
        return;
      }
      setDone(true);
    } catch {
      setErrorMsg(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <section className="rounded-xl border border-emerald-200 bg-white p-8 text-center">
        <CheckCircle2 className="mx-auto mb-3 h-11 w-11 text-emerald-600" />
        <h2 className="text-xl font-bold text-slate-900">{r.successTitle}</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">{r.successDesc}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href={ADMIN_SELLER_LOGIN}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-slate-900 px-5 text-sm font-semibold text-amber-400 hover:bg-slate-800"
          >
            {r.sellerLoginLink}
          </a>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {r.backHome}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      autoComplete="off"
      className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
          <Store className="h-4 w-4 text-amber-600" />
          {o.formSectionShop}
        </span>
        <span>
          {r.alreadyHaveAccount}{" "}
          <Link href="/dang-nhap?redirect=/ban-hang/dang-ky" className="font-bold text-slate-900 underline">
            {r.loginExisting}
          </Link>
        </span>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <fieldset className="space-y-4">
        <legend className="w-full border-b border-slate-200 pb-2 text-base font-bold text-slate-900">
          {r.sectionAccount}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg_full_name" className="mb-1 block text-xs font-semibold text-slate-700">
              {r.fullName}
            </label>
            <input id="reg_full_name" type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="reg_email" className="mb-1 block text-xs font-semibold text-slate-700">
              {r.email}
            </label>
            <input id="reg_email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="reg_password" className="mb-1 block text-xs font-semibold text-slate-700">
              {r.password}
            </label>
            <input id="reg_password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="reg_phone" className="mb-1 block text-xs font-semibold text-slate-700">
              {o.phone}
            </label>
            <input id="reg_phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="w-full border-b border-slate-200 pb-2 text-base font-bold text-slate-900">
          {o.formSectionShop}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg_shop_name" className="mb-1 block text-xs font-semibold text-slate-700">
              {o.shopName}
            </label>
            <input id="reg_shop_name" type="text" required value={shopName} onChange={(e) => setShopName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="reg_province" className="mb-1 block text-xs font-semibold text-slate-700">
              {o.province}
            </label>
            <input id="reg_province" type="text" value={province} onChange={(e) => setProvince(e.target.value)} className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="reg_address" className="mb-1 block text-xs font-semibold text-slate-700">
            {o.address}
          </label>
          <input id="reg_address" type="text" required value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="reg_desc" className="mb-1 block text-xs font-semibold text-slate-700">
            {o.description}
          </label>
          <textarea id="reg_desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10" />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="w-full border-b border-slate-200 pb-2 text-base font-bold text-slate-900">
          {o.formSectionBank}
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg_bank_code" className="mb-1 block text-xs font-semibold text-slate-700">
              {o.bankCode}
            </label>
            {bankOptions.length > 0 ? (
              <select
                id="reg_bank_code"
                value={bankCode}
                onChange={(e) => {
                  const code = e.target.value;
                  const found = bankOptions.find((b) => b.code === code);
                  setBankCode(code);
                  setBankName(found ? `${found.shortName} (${found.name})` : "");
                }}
                className={inputClass}
              >
                <option value="">{loadingBanks ? t.common.loading : o.bankCodePlaceholder}</option>
                {bankOptions.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code} - {b.shortName}
                  </option>
                ))}
              </select>
            ) : (
              <input id="reg_bank_code" type="text" value={bankCode} onChange={(e) => setBankCode(e.target.value)} className={`${inputClass} uppercase`} />
            )}
          </div>
          <div>
            <label htmlFor="reg_bank_name" className="mb-1 block text-xs font-semibold text-slate-700">
              {o.bankName}
            </label>
            <input id="reg_bank_name" type="text" readOnly={bankOptions.length > 0} value={bankName} onChange={(e) => setBankName(e.target.value)} className={`${inputClass} ${bankOptions.length > 0 ? "bg-slate-50 text-slate-600" : ""}`} />
          </div>
          <div>
            <label htmlFor="reg_bank_acc" className="mb-1 block text-xs font-semibold text-slate-700">
              {o.bankAccountNumber}
            </label>
            <input id="reg_bank_acc" type="text" inputMode="numeric" value={bankAccNo} onChange={(e) => setBankAccNo(e.target.value)} className={`${inputClass} font-mono`} />
          </div>
          <div>
            <label htmlFor="reg_bank_holder" className="mb-1 block text-xs font-semibold text-slate-700">
              {o.bankAccountName}
            </label>
            <input id="reg_bank_holder" type="text" value={bankAccName} onChange={(e) => setBankAccName(e.target.value)} className={`${inputClass} uppercase`} />
          </div>
        </div>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-800">
          <input type="checkbox" checked={supportsCod} onChange={(e) => setSupportsCod(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-slate-900" />
          <span>{o.supportsCod}</span>
        </label>
      </fieldset>

      <div className="flex justify-end border-t border-slate-200 pt-5">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 text-sm font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{submitting ? o.submitting : r.submitOneStep}</span>
        </button>
      </div>
    </form>
  );
}
