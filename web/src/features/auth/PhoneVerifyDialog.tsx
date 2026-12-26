"use client";

import { FormEvent, useEffect, useState } from "react";
import type { getDictionary } from "@/lib/i18n";
import { accountApi } from "@/lib/api";
import { accountError } from "@/features/auth/AccountSecurity";
import OtpField from "@/features/auth/OtpField";

interface Props {
  dict: ReturnType<typeof getDictionary>;
  initialPhone?: string;
  onSignOut: () => void;
  onVerified: () => void;
}

const primary = "min-h-[44px] w-full rounded-lg bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-50";
const secondary = "min-h-[44px] w-full text-sm font-semibold text-slate-300 hover:text-white disabled:opacity-50";

// PhoneVerifyDialog activates the account by phone; it cannot be skipped, only signed out of.
export default function PhoneVerifyDialog({ dict, initialPhone = "", onSignOut, onVerified }: Props) {
  const t = dict.phoneVerify;
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState("");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(accountError(err, t.errors));
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      const res = await accountApi.requestPhoneCode(phone);
      setDevCode(res.dev_otp ?? "");
      setCode("");
      setSent(true);
      setWait(60);
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!sent) void send();
    else
      void run(async () => {
        await accountApi.verifyPhone(phone, code);
        onVerified();
      });
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={t.title} className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/90 p-4 overflow-y-auto">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-5">
        <div>
          <h2 className="text-base font-bold text-white">{t.title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{t.hint}</p>
        </div>
        <label className="block space-y-2 text-xs font-bold uppercase tracking-wider text-slate-300">
          <span>{t.phone}</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            autoFocus
            readOnly={sent}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white read-only:text-slate-400 focus:border-sky-500 outline-none"
          />
        </label>
        {sent && <OtpField label={t.code} value={code} onChange={setCode} />}
        {devCode && <p className="text-xs text-amber-300">{t.devCode.replace("{code}", devCode)}</p>}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <button type="submit" disabled={busy || (sent && code.length < 6)} className={primary}>
          {sent ? t.confirm : t.sendCode}
        </button>
        {sent && (
          <div className="grid grid-cols-2">
            <button type="button" onClick={() => void send()} disabled={busy || wait > 0} className={secondary}>
              {wait > 0 ? t.resendIn.replace("{s}", String(wait)) : t.resend}
            </button>
            <button type="button" onClick={() => setSent(false)} className={secondary}>{t.changeNumber}</button>
          </div>
        )}
        <button type="button" onClick={onSignOut} className={secondary}>{t.signOut}</button>
      </form>
    </div>
  );
}
