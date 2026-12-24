"use client";

import { Dispatch, SetStateAction, useEffect, useState } from "react";
import { getDictionary } from "@/lib/i18n";
import { Field, inputClass } from "./AuthShell";
import type { SellerApplication } from "./SellerRegisterForm";

interface Bank {
  code: string;
  shortName: string;
  name: string;
}

interface BankFieldsProps {
  form: SellerApplication;
  setForm: Dispatch<SetStateAction<SellerApplication>>;
  bind: (key: "bank_code" | "bank_account_number" | "bank_account_name") => {
    value: string;
    onChange: (e: { target: { value: string } }) => void;
  };
}

export default function BankFields({ form, setForm, bind }: BankFieldsProps) {
  const t = getDictionary("vi").sellerPortal.sellerRegister;
  const [banks, setBanks] = useState<Bank[]>([]);

  useEffect(() => {
    fetch("https://api.vietqr.io/v2/banks")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { data?: Bank[] } | null) => setBanks(payload?.data ?? []))
      .catch(() => {
        // The bank code input below stays usable without the list.
      });
  }, []);

  const pickBank = (code: string) => {
    const bank = banks.find((b) => b.code === code);
    setForm((f) => ({ ...f, bank_code: code, bank_name: bank ? `${bank.shortName} (${bank.name})` : "" }));
  };

  return (
    <>
      <p className="text-sm text-slate-600">{t.bankHint}</p>
      {banks.length > 0 ? (
        <label className="block text-sm font-medium">
          <span className="mb-1.5 block">{t.bank}</span>
          <select value={form.bank_code} onChange={(e) => pickBank(e.target.value)} className={inputClass}>
            <option value="">{t.bankPlaceholder}</option>
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code} - {b.shortName}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <Field label={t.bank} {...bind("bank_code")} />
      )}
      <Field label={t.bankAccountNumber} inputMode="numeric" {...bind("bank_account_number")} />
      <Field label={t.bankAccountName} {...bind("bank_account_name")} />
      <label className="flex min-h-[44px] items-center gap-3 text-sm">
        <input type="checkbox" checked={form.supports_cod} onChange={(e) => setForm((f) => ({ ...f, supports_cod: e.target.checked }))} className="h-4 w-4" />
        {t.supportsCod}
      </label>
    </>
  );
}
