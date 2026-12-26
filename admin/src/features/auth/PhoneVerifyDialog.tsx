"use client";

import { FormEvent, useEffect, useState } from "react";
import { authFetch, getApiUrl } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import OtpField from "./OtpField";

const primary = "h-11 w-full rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50";
const secondary = "h-11 w-full text-sm font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50";

// PhoneVerifyDialog activates the seller account by phone; it cannot be skipped, only signed out of.
export default function PhoneVerifyDialog({ onSignOut, onVerified }: { onSignOut: () => void; onVerified: () => void }) {
  const t = getDictionary("vi").phoneVerify;
  const errors: Record<string, string> = t.errors;
  const [phone, setPhone] = useState("");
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

  // Returns the parsed body on success, null after showing the error.
  const post = async (path: string, body: object): Promise<{ dev_otp?: string } | null> => {
    setBusy(true);
    setError("");
    const res = await authFetch(`${getApiUrl()}/seller/auth/phone/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) return data ?? {};
    setError(errors[data?.error?.code] ?? errors.default);
    return null;
  };

  const send = async () => {
    const res = await post("request-code", { phone });
    if (!res) return;
    setDevCode(res.dev_otp ?? "");
    setCode("");
    setSent(true);
    setWait(60);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sent) await send();
    else if (await post("verify", { phone, code })) onVerified();
  };

  return (
    <ModalOverlay onClose={() => {}} dismissOnBackdrop={false} className="z-[200] bg-slate-950/90">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">{t.hint}</p>
        </div>
        <label className="block text-sm font-medium">
          <span className="mb-1.5 block">{t.phone}</span>
          <input type="tel" inputMode="tel" autoComplete="tel" required readOnly={sent} value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm read-only:bg-slate-50 focus:border-slate-900 focus:outline-none" />
        </label>
        {sent && <OtpField label={t.code} value={code} onChange={setCode} />}
        {devCode && <p className="text-xs text-amber-800">{t.devCode.replace("{code}", devCode)}</p>}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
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
    </ModalOverlay>
  );
}
