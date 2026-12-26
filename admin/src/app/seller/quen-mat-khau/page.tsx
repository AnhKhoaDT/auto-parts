"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl } from "@/lib/api";
import AuthShell, { Field, FormAlert, linkClass, PasswordField, SubmitButton } from "@/features/auth/AuthShell";
import OtpField from "@/features/auth/OtpField";

// SellerForgotPasswordPage resets the shop account password by emailed OTP, without leaving Seller Center.
export default function SellerForgotPasswordPage() {
  const dict = getDictionary("vi");
  const t = dict.sellerPortal.sellerReset;

  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [devOtp, setDevOtp] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const post = async (path: string, body: object) => {
    setError("");
    setNote("");
    setLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/auth/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) return data ?? {};
      const errors: Record<string, string> = {
        INVALID_EMAIL: t.invalidEmail,
        INVALID_OTP: t.invalidOtp,
        WEAK_PASSWORD: t.weakPassword,
        ERR_RATE_LIMIT: t.tooMany,
        ERR_EMAIL_SEND: t.sendFailed,
      };
      setError(errors[data?.error?.code] ?? t.networkError);
    } catch {
      setError(t.networkError);
    } finally {
      setLoading(false);
    }
    return null;
  };

  const sendCode = async () => {
    const data = await post("forgot-password", { email: email.trim() });
    if (!data) return false;
    setDevOtp(data.dev_otp ?? "");
    setStep("code");
    return true;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === "email") {
      await sendCode();
      return;
    }
    if (await post("reset-password", { email: email.trim(), otp: otp.trim(), new_password: password })) setStep("done");
  };

  const textButton = `${linkClass} inline-flex min-h-[44px] items-center`;

  return (
    <AuthShell
      portal="seller"
      title={t.title}
      hint={step === "email" ? t.emailHint : step === "code" ? t.codeHint : undefined}
      footer={
        <Link href="/seller/dang-nhap" className={textButton}>
          {t.backToLogin}
        </Link>
      }
    >
      {step === "done" ? (
        <p role="status" className="text-sm text-slate-700">{t.done}</p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormAlert message={error} />
          {note && <p role="status" className="text-sm text-emerald-700">{note}</p>}
          {step === "email" ? (
            <Field label={t.emailLabel} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          ) : (
            <>
              <OtpField label={t.otpLabel} note={devOtp || undefined} value={otp} onChange={setOtp} />
              <PasswordField label={t.newPassword} required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </>
          )}
          <SubmitButton busy={loading}>{step === "email" ? t.sendCode : t.submit}</SubmitButton>
          {step === "code" && (
            <div className="flex justify-between gap-3 text-sm">
              <button type="button" disabled={loading} className={textButton} onClick={async () => { if (await sendCode()) setNote(t.resent); }}>
                {t.resend}
              </button>
              <button type="button" className={textButton} onClick={() => { setStep("email"); setError(""); setOtp(""); }}>
                {t.changeEmail}
              </button>
            </div>
          )}
        </form>
      )}
    </AuthShell>
  );
}
