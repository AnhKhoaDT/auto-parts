"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl, type AdminUser } from "@/lib/api";
import { useAdminAuth } from "@/features/auth/useAdminAuth";
import AuthShell, { Field, FormAlert, linkClass, PasswordField, SubmitButton } from "@/features/auth/AuthShell";
import { toast } from "@/components/ui/ToastProvider";

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000";

// SellerLoginPage provides a dedicated Seller Center sign-in separate from internal Admin login.
export default function SellerLoginPage() {
  const dict = getDictionary("vi");
  const t = dict.sellerPortal.sellerAuth;
  const setAdmin = useAdminAuth((s) => s.setAdmin);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/seller/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const errors: Record<string, string> = {
          INVALID_CREDENTIALS: t.invalidError,
          ERR_SELLER_PENDING: t.pendingError,
          ERR_SELLER_REJECTED: t.rejectedError,
          ERR_SELLER_SUSPENDED: t.suspendedError,
          ERR_SELLER_NONE: t.noShopError,
          ERR_RATE_LIMIT: t.tooManyError,
          EMAIL_NOT_VERIFIED: t.unverifiedError,
        };
        setErrorMsg(errors[data?.error?.code] ?? t.networkError);
        return;
      }
      setAdmin(data.user as AdminUser);
      toast.success(dict.toast.loginSuccess);
      // A full load keeps the seller tab title; a client push restores the admin one.
      window.location.assign("/?tab=seller-dashboard");
    } catch {
      setErrorMsg(t.networkError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      portal="seller"
      title={dict.auth.loginButton}
      hint={t.subtitle}
      footer={
        <>
          <p>
            {t.noShopPrompt}{" "}
            <Link href="/seller/dang-ky" className={linkClass}>
              {t.registerLink}
            </Link>
          </p>
          <p>
            <a href={WEB_URL} className={linkClass}>
              {t.backToStore}
            </a>
          </p>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormAlert message={errorMsg} />
        <Field label={t.emailLabel} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField label={t.passwordLabel} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="text-right text-sm">
          <Link href="/seller/quen-mat-khau" className={`${linkClass} inline-flex min-h-[44px] items-center`}>
            {dict.sellerPortal.sellerReset.forgot}
          </Link>
        </div>
        <SubmitButton busy={loading}>{loading ? t.submitting : t.submitBtn}</SubmitButton>
      </form>
    </AuthShell>
  );
}
