"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ShieldAlert, ArrowRight, Loader2, ChevronLeft } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { authApi } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import { authErrorMessage, validateRegister } from "@/features/auth/authErrors";
import { safeRedirect } from "@/features/auth/safeRedirect";
import AuthShowcase from "@/features/auth/AuthShowcase";
import VerifyNotice from "@/features/auth/VerifyNotice";

// DangKyPage registers retail car owners and automotive repair garages at /dang-ky.
export default function DangKyPage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const setUser = useAuth((s) => s.setUser);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [redirectParam, setRedirectParam] = useState("");
  const [sentTo, setSentTo] = useState("");

  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search).get("redirect");
      if (p) setRedirectParam(p);
    } catch {
      // Ignore
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const invalid = validateRegister({ fullName, email, phone, password }, dict.auth.errors);
    if (invalid) {
      setErrorMsg(invalid);
      return;
    }
    if (!accepted) {
      setErrorMsg(dict.account.consentRequired);
      return;
    }

    setLoading(true);

    try {
      const res = await authApi.register({
        email,
        password,
        full_name: fullName.trim(),
        phone: phone.replace(/\s/g, "") || undefined,
        role: "CUSTOMER",
        accept_terms: accepted,
      });
      if (res.verification_required) {
        setSentTo(email);
        return;
      }
      setUser(res.user);
      const redirectUrl =
        typeof window !== "undefined"
          ? safeRedirect(new URLSearchParams(window.location.search).get("redirect"))
          : "/";
      router.push(redirectUrl);
    } catch (err: unknown) {
      setErrorMsg(authErrorMessage(err, dict.auth.errors));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-sky-600 flex flex-col lg:grid lg:grid-cols-12 text-slate-700 antialiased">
      <AuthShowcase />

      {/* Right Column: Ergonomic Form Workspace */}
      <div className="flex-1 lg:col-span-7 flex flex-col justify-center px-4 py-8 sm:px-8 lg:px-16 xl:px-24">
        {/* Mobile Header */}
        <div className="flex items-center justify-between mb-8 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sky-700 font-black text-xs">
              KV
            </span>
            <span className="font-black text-sm text-white">
              {dict.brand.name}
              <span>{dict.brand.extension}</span>
            </span>
          </Link>
          <Link
            href="/"
            className="text-xs text-white hover:text-white/75 flex items-center gap-1 transition"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>{dict.auth.backToHome}</span>
          </Link>
        </div>

        <div className="mx-auto w-full max-w-md bg-white p-6 shadow-lg sm:p-8">
          <div className="hidden lg:block mb-6">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-sky-800 transition"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{dict.auth.backToHome}</span>
            </Link>
          </div>

          <div className="mb-6">
            <h1 className="text-xl text-slate-900 mb-2">
              {dict.auth.registerTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              {dict.auth.registerSubtitle}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-center gap-3 text-xs text-red-700">
              <ShieldAlert className="h-4 w-4 text-red-700 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {sentTo && <VerifyNotice email={sentTo} />}

          <form className="space-y-4" onSubmit={handleSubmit} noValidate hidden={Boolean(sentTo)}>
            <div>
              <label htmlFor="field-1" className="block text-xs font-bold text-slate-700 mb-2">
                {dict.auth.fullNameLabel}
              </label>
              <input id="field-1"
                type="text"
                required
                maxLength={100}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={dict.auth.fullNamePlaceholder}
                className="w-full min-h-[46px] rounded-xl bg-white border border-slate-300 px-4 text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition"
              />
            </div>

            <div>
              <label htmlFor="field-2" className="block text-xs font-bold text-slate-700 mb-2">
                {dict.auth.emailLabel}
              </label>
              <input id="field-2"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value.trim())}
                placeholder={dict.auth.emailPlaceholder}
                className="w-full min-h-[46px] rounded-xl bg-white border border-slate-300 px-4 text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition"
              />
            </div>

            <div>
              <label htmlFor="field-3" className="block text-xs font-bold text-slate-700 mb-2">
                {dict.auth.phoneLabel}
              </label>
              <input id="field-3"
                type="tel"
                maxLength={15}
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={dict.auth.phonePlaceholder}
                className="w-full min-h-[46px] rounded-xl bg-white border border-slate-300 px-4 text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition"
              />
            </div>

            <div>
              <label htmlFor="field-4" className="block text-xs font-bold text-slate-700 mb-2">
                {dict.auth.passwordLabel}
              </label>
              {/* Password with Eye Visibility Toggle Button */}
              <div className="relative flex items-center">
                <input id="field-4"
                  type={showPassword ? "text" : "password"}
                  required
                  maxLength={72}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={dict.auth.passwordPlaceholder}
                  className="w-full min-h-[46px] rounded-xl bg-white border border-slate-300 pl-4 pr-12 text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition"
                />
                <button
                  type="button"
                  aria-label={showPassword ? dict.auth.hidePassword : dict.auth.showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 top-0 bottom-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 transition"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex min-h-[44px] items-start gap-3 text-xs leading-relaxed text-slate-700">
              <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                {dict.account.consentPrefix}{" "}
                <Link href="/chinh-sach/dieu-khoan" target="_blank" className="font-bold text-sky-700 underline">{dict.account.consentTerms}</Link>{" "}
                {dict.account.consentAnd}{" "}
                <Link href="/chinh-sach/bao-mat" target="_blank" className="font-bold text-sky-700 underline">{dict.account.consentPrivacy}</Link>
              </span>
            </label>

            {/* Mobile Thumb-Zone Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-3 px-4 text-sm font-bold text-white hover:bg-sky-800 active:bg-sky-700 transition disabled:opacity-50 mt-6"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{dict.auth.loading}</span>
                </>
              ) : (
                <>
                  <span>{dict.auth.registerButton}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-8 border-t border-slate-200 pt-6 text-center text-xs text-slate-500">
            <span>{dict.auth.hasAccount} </span>
            <Link
              href={redirectParam ? `/dang-nhap?redirect=${encodeURIComponent(redirectParam)}` : "/dang-nhap"}
              className="font-bold text-sky-700 hover:text-sky-800 transition inline-block py-1 px-1"
            >
              {dict.auth.loginNow} &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

