"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  ShieldAlert,
  ArrowRight,
  Loader2,
  ChevronLeft,
  Wrench,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { authApi } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import { authErrorMessage } from "@/features/auth/authErrors";
import { safeRedirect } from "@/features/auth/safeRedirect";

// DangNhapPage serves the primary customer and garage login experience at /dang-nhap.
export default function DangNhapPage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const setUser = useAuth((s) => s.setUser);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [redirectParam, setRedirectParam] = useState("");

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
    setLoading(true);

    try {
      const res = await authApi.login({ email, password });
      setUser(res.user);
      const { toast } = await import("@/components/ui/ToastProvider");
      toast.success(dict.toast.loginSuccess);
      const redirectUrl =
        typeof window !== "undefined"
          ? safeRedirect(new URLSearchParams(window.location.search).get("redirect"))
          : "/";
      router.push(redirectUrl);
    } catch (err: unknown) {
      const { toast } = await import("@/components/ui/ToastProvider");
      toast.error(dict.toast.loginFailed);
      setErrorMsg(authErrorMessage(err, dict.auth.errors));
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:grid lg:grid-cols-12 text-slate-100 antialiased">
      {/* Left Column: Automotive Editorial Showcase (Desktop Only) */}
      <div className="hidden lg:flex lg:col-span-5 bg-slate-900 border-r border-slate-800 p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <div className="mb-8">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white font-black text-base shadow-sm">
                KV
              </span>
              <span className="text-xl font-black tracking-tight text-white">
                {dict.brand.name}
                <span className="text-sky-400">{dict.brand.extension}</span>
              </span>
            </Link>
          </div>

          <div className="mb-4">
            <span className="inline-block text-[10px] font-mono font-bold tracking-widest text-sky-400 bg-sky-950/80 border border-sky-800/60 px-3 py-1 rounded-full uppercase">
              {dict.auth.showcase.tag}
            </span>
          </div>

          <h2 className="text-2xl xl:text-3xl font-extrabold tracking-tight text-white leading-tight mb-8">
            {dict.auth.showcase.heading}
          </h2>

          <div className="space-y-6">
            <div className="flex gap-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-sky-400 border border-slate-700">
                <Wrench className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">
                  {dict.auth.showcase.feature1Title}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {dict.auth.showcase.feature1Desc}
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-emerald-400 border border-slate-700">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">
                  {dict.auth.showcase.feature2Title}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {dict.auth.showcase.feature2Desc}
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-amber-400 border border-slate-700">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">
                  {dict.auth.showcase.feature3Title}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {dict.auth.showcase.feature3Desc}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-800 text-xs text-slate-400 flex justify-between items-center">
          <span>{dict.brand.tagline}</span>
          <span className="font-mono">KV Auto v1.0</span>
        </div>
      </div>

      {/* Right Column: Ergonomic Form Workspace */}
      <div className="flex-1 lg:col-span-7 flex flex-col justify-center px-4 py-8 sm:px-8 lg:px-16 xl:px-24">
        {/* Mobile Header */}
        <div className="flex items-center justify-between mb-8 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white font-black text-xs">
              KV
            </span>
            <span className="font-black text-sm text-white">
              {dict.brand.name}
              <span className="text-sky-400">{dict.brand.extension}</span>
            </span>
          </Link>
          <Link
            href="/"
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1 transition"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>{dict.auth.backToHome}</span>
          </Link>
        </div>

        <div className="max-w-md w-full mx-auto">
          <div className="hidden lg:block mb-8">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-400 transition mb-6"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{dict.auth.backToHome}</span>
            </Link>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mb-2">
              {dict.auth.loginTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              {dict.auth.loginSubtitle}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 rounded-xl bg-red-950/80 border border-red-800 p-3.5 flex items-center gap-3 text-xs text-red-200">
              <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="field-1" className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                {dict.auth.emailLabel}
              </label>
              <input id="field-1"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value.trim())}
                placeholder={dict.auth.emailPlaceholder}
                className="w-full min-h-[46px] rounded-xl bg-slate-900 border border-slate-800 px-4 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="field-2" className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                  {dict.auth.passwordLabel}
                </label>
                <Link
                  href="/quen-mat-khau"
                  className="inline-flex items-center text-xs text-sky-400 hover:text-sky-300 transition font-medium"
                >
                  {dict.auth.forgotPassword}
                </Link>
              </div>

              {/* Password Input with Eye Visibility Toggle Button */}
              <div className="relative flex items-center">
                <input id="field-2"
                  type={showPassword ? "text" : "password"}
                  required
                  maxLength={72}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={dict.auth.passwordPlaceholder}
                  className="w-full min-h-[46px] rounded-xl bg-slate-900 border border-slate-800 pl-4 pr-12 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition"
                />
                <button
                  type="button"
                  aria-label={showPassword ? dict.auth.hidePassword : dict.auth.showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 top-0 bottom-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-200 transition"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Mobile Thumb-Zone Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-3 px-4 text-sm font-bold text-white hover:bg-sky-500 active:bg-sky-700 transition shadow-lg shadow-sky-600/20 disabled:opacity-50 mt-4"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{dict.auth.loading}</span>
                </>
              ) : (
                <>
                  <span>{dict.auth.loginButton}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-8 border-t border-slate-800/80 pt-6 text-center text-xs text-slate-400 space-y-3">
            <div>
              <span>{dict.auth.noAccount} </span>
              <Link
                href={redirectParam ? `/dang-ky?redirect=${encodeURIComponent(redirectParam)}` : "/dang-ky"}
                className="font-bold text-sky-400 hover:text-sky-300 transition inline-block py-1 px-1"
              >
                {dict.auth.registerNow} &rarr;
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-slate-800/60 pt-4">
              <a
                href={`${process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001"}/seller/dang-nhap`}
                className="font-semibold text-amber-400 hover:text-amber-300 transition"
              >
                {dict.sellerRegister.sellerLoginLink}
              </a>
              <span className="text-slate-700">•</span>
              <Link
                href="/ban-hang/dang-ky"
                className="font-semibold text-slate-300 hover:text-white transition"
              >
                {dict.storefrontSeller.becomeSeller}
              </Link>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

