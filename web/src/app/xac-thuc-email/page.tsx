"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authApi } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";

// XacThucEmailPage consumes the link from the sign-up mail.
export default function XacThucEmailPage() {
  const t = getDictionary("vi").auth.verify;
  const [message, setMessage] = useState(t.verifying);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    authApi.verifyEmail(token).then(
      () => setMessage(t.done),
      () => setMessage(t.failed),
    );
  }, [t]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <p role="status" className="text-base text-slate-900">{message}</p>
      <Link href="/dang-nhap" className="flex min-h-[44px] items-center font-bold text-sky-700 underline">
        {t.toLogin}
      </Link>
    </main>
  );
}
