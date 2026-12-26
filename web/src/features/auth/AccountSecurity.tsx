"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { getDictionary } from "@/lib/i18n";
import { accountApi } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";

const card = "bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 space-y-4";
const input = "min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-sky-600 outline-none";

export function accountError(err: unknown, errors: Record<string, string>): string {
  const code = (err as { code?: string } | null)?.code;
  return (code && errors[code]) || errors.default;
}

// AccountSecurity changes the password and closes the account.
export default function AccountSecurity({ dict }: { dict: ReturnType<typeof getDictionary> }) {
  const t = dict.account;
  const router = useRouter();
  const logout = useAuth((s) => s.logout);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [password, setPassword] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setPasswordMsg(null);
    try {
      await accountApi.changePassword({ current_password: current, new_password: next });
      setCurrent("");
      setNext("");
      setPasswordMsg({ ok: true, text: t.passwordChanged });
    } catch (err) {
      setPasswordMsg({ ok: false, text: accountError(err, t.errors) });
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setDeleteError("");
    try {
      await accountApi.deleteAccount(password);
      await logout().catch(() => {});
      router.replace("/");
    } catch (err) {
      setDeleteError(accountError(err, t.errors));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 mt-6">
      <form onSubmit={changePassword} className={card}>
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.passwordTitle}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.passwordHint}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span>{t.currentPassword}</span>
            <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
          </label>
          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span>{t.newPassword}</span>
            <input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} className={input} />
          </label>
        </div>
        {passwordMsg && (
          <p role="status" className={`text-sm ${passwordMsg.ok ? "text-emerald-700" : "text-rose-700"}`}>{passwordMsg.text}</p>
        )}
        <button type="submit" disabled={busy} className="min-h-[44px] rounded-lg bg-sky-600 hover:bg-sky-500 px-5 text-sm font-bold text-white disabled:opacity-50">
          {t.changePassword}
        </button>
      </form>

      <form onSubmit={deleteAccount} className={`${card} border-rose-200`}>
        <div>
          <h2 className="text-base font-bold text-rose-800">{t.deleteTitle}</h2>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{t.deleteHint}</p>
        </div>
        <label className="block max-w-sm space-y-1 text-xs font-bold text-slate-700">
          <span>{t.currentPassword}</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
        </label>
        <label className="flex min-h-[44px] items-center gap-3 text-sm text-slate-700">
          <input type="checkbox" required checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="h-5 w-5 shrink-0" />
          {t.deleteConfirm}
        </label>
        {deleteError && <p role="alert" className="text-sm text-rose-700">{deleteError}</p>}
        <button type="submit" disabled={busy || !understood} className="min-h-[44px] rounded-lg bg-rose-700 hover:bg-rose-600 px-5 text-sm font-bold text-white disabled:opacity-50">
          {t.deleteButton}
        </button>
      </form>
    </div>
  );
}
