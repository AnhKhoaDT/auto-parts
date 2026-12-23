"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, ShieldAlert, Store } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { getApiUrl, type AdminUser } from "@/lib/api";
import { useAdminAuth } from "@/features/auth/useAdminAuth";
import { toast } from "@/components/ui/ToastProvider";

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000";

// SellerLoginPage provides a dedicated Seller Center sign-in separate from internal Admin login.
export default function SellerLoginPage() {
  const router = useRouter();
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
        const code = data?.error?.code;
        if (code === "ERR_SELLER_PENDING_OR_FORBIDDEN" || res.status === 403) {
          setErrorMsg(t.pendingError);
        } else if (code === "INVALID_CREDENTIALS" || res.status === 401) {
          setErrorMsg(t.invalidError);
        } else {
          setErrorMsg(t.networkError);
        }
        return;
      }
      setAdmin(data.user as AdminUser);
      toast.success(dict.toast.loginSuccess);
      router.push("/?tab=seller-dashboard");
    } catch {
      setErrorMsg(t.networkError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 antialiased">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-xl bg-slate-900 text-amber-400 mb-4 shadow-sm">
          <Store className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-black tracking-tight text-slate-900">{t.title}</h1>
        <p className="mt-2 text-xs text-slate-600">{t.subtitle}</p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
          {errorMsg && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-900"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="seller-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                {t.emailLabel}
              </label>
              <input
                id="seller-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
            <div>
              <label htmlFor="seller-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                {t.passwordLabel}
              </label>
              <input
                id="seller-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-bold text-amber-400 hover:bg-slate-800 disabled:opacity-60 transition"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? t.submitting : t.submitBtn}</span>
            </button>
          </form>

          <div className="mt-6 space-y-2.5 border-t border-slate-200 pt-5 text-center text-xs text-slate-600">
            <p>
              {t.noShopPrompt}{" "}
              <a
                href={`${WEB_URL}/ban-hang/dang-ky`}
                className="font-bold text-slate-900 underline hover:text-amber-600"
              >
                {t.registerLink}
              </a>
            </p>
            <div className="flex items-center justify-center pt-1">
              <a
                href={WEB_URL}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t.backToStore}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
