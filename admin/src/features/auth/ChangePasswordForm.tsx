"use client";

import { FormEvent, useState } from "react";
import { authFetch, getApiUrl } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";

const input = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-slate-900 focus:outline-none";

// ChangePasswordForm lets the signed-in seller replace their password.
export default function ChangePasswordForm() {
  const t = getDictionary("vi").account;
  const errors: Record<string, string> = t.errors;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const res = await authFetch(`${getApiUrl()}/seller/auth/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_password: current, new_password: next }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setCurrent("");
      setNext("");
      setMessage({ ok: true, text: t.passwordChanged });
      return;
    }
    const code: string = (await res?.json().catch(() => null))?.error?.code ?? "";
    setMessage({ ok: false, text: errors[code] ?? errors.default });
  };

  return (
    <form onSubmit={submit} className="mt-6 max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-base font-bold text-slate-900">{t.passwordTitle}</h2>
        <p className="text-xs text-slate-500">{t.passwordHint}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          <span className="mb-1 block">{t.currentPassword}</span>
          <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
        </label>
        <label className="block text-sm font-medium">
          <span className="mb-1 block">{t.newPassword}</span>
          <input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} className={input} />
        </label>
      </div>
      {message && <p role="status" className={`text-sm ${message.ok ? "text-emerald-700" : "text-rose-700"}`}>{message.text}</p>}
      <button type="submit" disabled={busy} className="h-11 rounded-lg bg-slate-900 px-5 text-sm font-bold text-white disabled:opacity-50">
        {t.changePassword}
      </button>
    </form>
  );
}
