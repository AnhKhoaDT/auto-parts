"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl } from "@/lib/api";
import AuthShell, { Field, FormAlert, linkClass, PasswordField, SubmitButton } from "./AuthShell";
import BankFields from "./BankFields";

const EMPTY = {
  email: "",
  password: "",
  full_name: "",
  phone: "",
  shop_name: "",
  address: "",
  province: "",
  description: "",
  bank_code: "",
  bank_name: "",
  bank_account_number: "",
  bank_account_name: "",
  supports_cod: true,
};

export type SellerApplication = typeof EMPTY;

const storefront = process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000";

export default function SellerRegisterForm() {
  const dict = getDictionary("vi");
  const t = dict.sellerPortal.sellerRegister;
  const [form, setForm] = useState(EMPTY);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const steps = [t.stepAccount, t.stepShop, t.stepBank];

  const bind = (key: Exclude<keyof SellerApplication, "supports_cod">) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const send = async () => {
    setBusy(true);
    try {
      const res = await fetch(`${getApiUrl()}/sellers/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, accept_terms: accepted }),
      });
      if (res.ok) return setDone(true);
      const code = (await res.json().catch(() => null))?.error?.code;
      const errors: Record<string, string> = {
        ERR_EMAIL_EXISTS: t.emailExistsError,
        ERR_SELLER_ALREADY_APPLIED: t.alreadyAppliedError,
        ERR_INVALID_INPUT: t.invalidError,
        ERR_RATE_LIMIT: t.tooManyError,
      };
      setError(errors[code] ?? t.networkError);
      if (code === "ERR_EMAIL_EXISTS") setStep(0);
    } catch {
      setError(t.networkError);
    } finally {
      setBusy(false);
    }
  };

  // Each step is a real form submit, so the browser validates that step's fields.
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (step < steps.length - 1) setStep(step + 1);
    else void send();
  };

  const loginLink = (
    <Link href="/seller/dang-nhap" className={linkClass}>
      {t.loginLink}
    </Link>
  );

  if (done) {
    return (
      <AuthShell portal="seller" title={t.doneTitle} hint={t.doneBody}>
        {loginLink}
      </AuthShell>
    );
  }

  return (
    <AuthShell portal="seller" title={t.title} footer={<p>{t.hasShop} {loginLink}</p>}>
      <ol className="mb-6 grid grid-cols-3 gap-2 text-xs font-medium">
        {steps.map((label, i) => (
          <li
            key={label}
            aria-current={i === step ? "step" : undefined}
            className={`border-t-[3px] pt-2 ${i <= step ? "border-slate-900" : "border-slate-200 text-slate-500"}`}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>
      <form key={step} onSubmit={handleSubmit} className="space-y-4">
        <FormAlert message={error} />
        {step === 0 && (
          <>
            <p className="text-sm text-slate-600">{t.existingHint}</p>
            <Field label={dict.auth.emailLabel} type="email" required autoComplete="email" {...bind("email")} />
            <PasswordField label={dict.auth.passwordLabel} note={t.passwordHint} required minLength={8} maxLength={72} {...bind("password")} />
            <Field label={t.fullName} required minLength={2} maxLength={100} autoComplete="name" {...bind("full_name")} />
            <Field label={t.phone} type="tel" required minLength={8} maxLength={20} autoComplete="tel" {...bind("phone")} />
          </>
        )}
        {step === 1 && (
          <>
            <Field label={t.shopName} required minLength={2} maxLength={120} {...bind("shop_name")} />
            <Field label={t.address} required {...bind("address")} />
            <Field label={t.province} note={t.optional} {...bind("province")} />
            <Field label={t.description} note={t.optional} {...bind("description")} />
          </>
        )}
        {step === 2 && <BankFields form={form} setForm={setForm} bind={bind} />}
        {step === 2 && (
          <label className="flex min-h-[44px] items-start gap-3 text-sm leading-relaxed text-slate-700">
            <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              {dict.account.consentPrefix}{" "}
              <a href={`${storefront}/chinh-sach/dieu-khoan`} target="_blank" rel="noreferrer" className={linkClass}>{dict.account.consentTerms}</a>{" "}
              {dict.account.consentAnd}{" "}
              <a href={`${storefront}/chinh-sach/bao-mat`} target="_blank" rel="noreferrer" className={linkClass}>{dict.account.consentPrivacy}</a>
            </span>
          </label>
        )}
        <SubmitButton busy={busy}>{step < 2 ? t.next : busy ? t.submitting : t.submit}</SubmitButton>
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} className="h-11 w-full text-sm font-medium text-slate-600 hover:text-slate-900">
            {t.back}
          </button>
        )}
      </form>
    </AuthShell>
  );
}
