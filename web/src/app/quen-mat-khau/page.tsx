"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, ArrowRight, ChevronLeft, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "@/components/ui/ToastProvider";
import { getDictionary } from "@/lib/i18n";
import { authApi } from "@/lib/api";
import { authErrorMessage } from "@/features/auth/authErrors";
import AuthShowcase from "@/features/auth/AuthShowcase";
import OtpField from "@/features/auth/OtpField";

// QuenMatKhauPage handles 2-step OTP password recovery at /quen-mat-khau.
export default function QuenMatKhauPage() {
  const dict = getDictionary("vi");
  const fm = dict.auth.forgotModal;

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"REQUEST" | "VERIFY" | "DONE">("REQUEST");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleResendOtp = async () => {
    if (await sendOtp()) toast.success(fm.resent);
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtp();
  };

  const sendOtp = async (): Promise<boolean> => {
    if (!email.trim()) return false;
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await authApi.forgotPassword(email.trim());
      setDevOtp(res.dev_otp ?? null);
      setStep("VERIFY");
      return true;
    } catch (err) {
      setErrorMsg(authErrorMessage(err, dict.auth.errors));
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setErrorMsg(dict.auth.errors.weakPassword);
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      await authApi.resetPassword({
        email: email.trim(),
        otp: otp.trim(),
        new_password: newPassword,
      });
      setStep("DONE");
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      setErrorMsg(code === "INVALID_OTP" ? fm.invalidOtp : authErrorMessage(err, dict.auth.errors));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:grid lg:grid-cols-12 text-slate-100 antialiased">
      <AuthShowcase />
      <div className="flex-1 lg:col-span-7 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/dang-nhap"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-400 transition mb-6"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>{fm.backToLogin}</span>
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-sky-600/20 text-sky-400 border border-sky-500/30">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white">
              {fm.title}
            </h1>
            <p className="text-xs text-slate-400">
              {fm.desc}
            </p>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 sm:p-8 shadow-lg">
          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/80 border border-rose-800 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === "DONE" ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-800 text-xs text-emerald-200 leading-relaxed flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{fm.resetSuccess}</span>
              </div>
              <Link
                href="/dang-nhap"
                className="w-full min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center transition"
              >
                {fm.goToLogin}
              </Link>
            </div>
          ) : step === "VERIFY" ? (
            <form onSubmit={handleVerifyReset} className="space-y-4">
              <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-800/80 text-xs text-emerald-200 leading-relaxed">
                {fm.sentSuccess}
                {devOtp && (
                  <div className="mt-2 font-mono text-sky-300 font-bold">
                    {fm.devOtpHint} {devOtp}
                  </div>
                )}
              </div>

              <OtpField label={fm.otpLabel} value={otp} onChange={setOtp} />

              <div>
                <label htmlFor="field-2" className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  {fm.newPasswordLabel}
                </label>
                <input id="field-2"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={fm.newPasswordPlaceholder}
                  className="w-full min-h-[46px] rounded-xl bg-slate-950 border border-slate-700 px-4 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-sky-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
              >
                <span>{fm.resetBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <div className="flex justify-between text-xs font-bold text-sky-400">
                <button type="button" disabled={submitting} onClick={handleResendOtp} className="min-h-[44px] disabled:opacity-60">
                  {fm.resendBtn}
                </button>
                <button type="button" onClick={() => { setStep("REQUEST"); setOtp(""); setErrorMsg(""); }} className="min-h-[44px]">
                  {fm.changeEmailBtn}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label htmlFor="field-3" className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  {dict.auth.emailLabel}
                </label>
                <input id="field-3"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={dict.auth.emailPlaceholder}
                  className="w-full min-h-[46px] rounded-xl bg-slate-950 border border-slate-700 px-4 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-sky-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
              >
                <span>{fm.submit}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
