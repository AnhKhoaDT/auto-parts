"use client";

import { Dispatch, SetStateAction, useId } from "react";
import { getDictionary } from "@/lib/i18n";
import { Field, FieldError, inputClass, PasswordField } from "./AuthShell";
import BankFields from "./BankFields";
import type { FieldName, LegalType, SellerApplication } from "./sellerRegisterRules";

interface Props {
  step: number;
  form: SellerApplication;
  setForm: Dispatch<SetStateAction<SellerApplication>>;
  bind: (name: FieldName) => { value: string; error?: string; onChange: (e: { target: { value: string } }) => void };
}

const TYPES: Exclude<LegalType, "">[] = ["INDIVIDUAL", "HOUSEHOLD", "COMPANY"];

export default function RegisterStepFields({ step, form, setForm, bind }: Props) {
  const dict = getDictionary("vi");
  const t = dict.sellerPortal.sellerRegister;
  const legal = dict.compliance;
  const typeId = useId();
  const type = bind("legal_type");

  if (step === 0) {
    return (
      <>
        <p className="text-sm text-slate-600">{t.existingHint}</p>
        <Field label={t.shopName} note={`${Array.from(form.shop_name).length}/120`} maxLength={120} {...bind("shop_name")} />
        <Field label={dict.auth.emailLabel} type="email" autoComplete="email" {...bind("email")} />
        <PasswordField label={dict.auth.passwordLabel} note={t.passwordHint} autoComplete="new-password" {...bind("password")} />
        <Field label={t.fullName} maxLength={100} autoComplete="name" {...bind("full_name")} />
        <Field label={t.phone} type="tel" maxLength={12} autoComplete="tel" {...bind("phone")} />
        <Field label={t.description} note={t.optional} {...bind("description")} />
      </>
    );
  }
  if (step === 1) {
    return (
      <>
        <Field label={t.pickupAddress} autoComplete="street-address" {...bind("address")} />
        <Field label={t.province} note={t.optional} {...bind("province")} />
        <label className="flex min-h-[44px] items-center gap-3 text-sm">
          <input type="checkbox" checked={form.supports_cod} onChange={(e) => setForm((f) => ({ ...f, supports_cod: e.target.checked }))} className="h-4 w-4" />
          {t.supportsCod}
        </label>
      </>
    );
  }
  if (step === 2) {
    return (
      <>
        <div>
          <label htmlFor={typeId} className="mb-1.5 block text-sm font-medium">{legal.fields.legal_type}</label>
          <select id={typeId} value={type.value} onChange={type.onChange} aria-invalid={Boolean(type.error)} className={`${inputClass} ${type.error ? "border-red-500" : ""}`}>
            <option value="">{legal.choose}</option>
            {TYPES.map((v) => (
              <option key={v} value={v}>{legal.types[v]}</option>
            ))}
          </select>
          <FieldError id={typeId} message={type.error} />
        </div>
        <Field label={legal.fields.legal_name} maxLength={255} {...bind("legal_name")} />
        <Field label={legal.fields.id_number} maxLength={20} {...bind("id_number")} />
        <Field label={legal.fields.address} maxLength={500} {...bind("legal_address")} />
        <p className="text-xs text-slate-500">{legal.privacyNote}</p>
      </>
    );
  }
  return (
    <>
      <Field label={legal.fields.tax_code} inputMode="numeric" maxLength={14} {...bind("tax_code")} />
      <BankFields form={form} setForm={setForm} bind={bind} />
    </>
  );
}
