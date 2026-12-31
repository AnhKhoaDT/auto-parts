"use client";

import { useState } from "react";
import { authApi } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";

export default function VerifyNotice({ email }: { email: string }) {
  const t = getDictionary("vi").auth.verify;
  const errors = getDictionary("vi").auth.errors;
  const [status, setStatus] = useState("");

  const resend = () =>
    authApi.resendVerification(email).then(
      () => setStatus(t.resent),
      () => setStatus(errors.tooManyRequests),
    );

  return (
    <div role="status" className="mb-5 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
      <p className="font-bold text-slate-900">{t.checkTitle}</p>
      <p className="mt-1">{t.checkBody}</p>
      <button type="button" onClick={resend} className="mt-2 min-h-[44px] font-bold text-sky-700 underline">
        {t.resend}
      </button>
      {status && <p>{status}</p>}
    </div>
  );
}
