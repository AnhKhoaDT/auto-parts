"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl } from "@/lib/api";
import AuthShell, { FormAlert, linkClass, SubmitButton } from "./AuthShell";
import RegisterStepFields from "./RegisterStepFields";
import RegisterSteps from "./RegisterSteps";
import { EMPTY, ErrorKey, FieldName, toPayload, validateStep } from "./sellerRegisterRules";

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
  const [errors, setErrors] = useState<Partial<Record<FieldName, ErrorKey>>>({});
  const steps = [t.stepShop, t.stepShipping, t.stepIdentity, t.stepTax, t.stepDone];
  const last = steps.length - 2;

  const bind = (name: FieldName) => ({
    value: form[name],
    error: errors[name] && t.fieldErrors[errors[name]],
    onChange: (e: { target: { value: string } }) => {
      setForm((f) => ({ ...f, [name]: e.target.value }));
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    },
  });

  const send = async () => {
    setBusy(true);
    try {
      const res = await fetch(`${getApiUrl()}/sellers/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(form, accepted)),
      });
      if (res.ok) return setDone(true);
      const code = (await res.json().catch(() => null))?.error?.code;
      const messages: Record<string, string> = {
        ERR_EMAIL_EXISTS: t.emailExistsError,
        ERR_SELLER_ALREADY_APPLIED: t.alreadyAppliedError,
        ERR_INVALID_INPUT: t.invalidError,
        ERR_RATE_LIMIT: t.tooManyError,
      };
      setError(messages[code] ?? t.networkError);
      if (code === "ERR_EMAIL_EXISTS") {
        setStep(0);
        setErrors({ email: "email" });
      }
    } catch {
      setError(t.networkError);
    } finally {
      setBusy(false);
    }
  };

  // The terms checkbox stays native; every other field is checked here to show its own message.
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const found = validateStep(step, form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (step < last) setStep(step + 1);
    else void send();
  };

  const loginLink = (
    <Link href="/seller/dang-nhap" className={linkClass}>
      {t.loginLink}
    </Link>
  );

  if (done) {
    return (
      <AuthShell portal="seller" wide title={t.title}>
        <RegisterSteps labels={steps} current={steps.length - 1} />
        <div className="py-8 text-center">
          <h2 className="text-lg font-bold">{t.doneTitle}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{t.doneBody}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{t.verifyNotice}</p>
          <p className="mt-4 text-sm">{loginLink}</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell portal="seller" wide title={t.title} footer={<p>{t.hasShop} {loginLink}</p>}>
      <RegisterSteps labels={steps} current={step} />
      <form key={step} onSubmit={handleSubmit} noValidate={step < last} className="mx-auto mt-6 max-w-md space-y-4">
        <FormAlert message={error} />
        <RegisterStepFields step={step} form={form} setForm={setForm} bind={bind} />
        {step === last && (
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
        <SubmitButton busy={busy}>{step < last ? t.next : busy ? t.submitting : t.submit}</SubmitButton>
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} className="h-11 w-full text-sm font-medium text-slate-600 hover:text-slate-900">
            {t.back}
          </button>
        )}
      </form>
    </AuthShell>
  );
}
