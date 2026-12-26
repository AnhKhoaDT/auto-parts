"use client";

import { useState, useEffect } from "react";
import { User as UserIcon, Building2, CheckCircle2, ShieldCheck } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { accountApi, type User } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import AccountSecurity, { accountError } from "@/features/auth/AccountSecurity";
import { useFeature } from "@/features/settings/useFeature";

interface UserProfileTabProps {
  dict: ReturnType<typeof getDictionary>;
  user: User | null;
}

// UserProfileTab renders member contact information and wholesale tier level.
export default function UserProfileTab({ dict, user }: UserProfileTabProps) {
  const b2b = useFeature("b2b_garage");
  const [address, setAddress] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [saveError, setSaveError] = useState("");
  const setUser = useAuth((s) => s.setUser);


  useEffect(() => {
    try {
      const saved = localStorage.getItem("kv_user_address");
      if (saved) setAddress(saved);
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem("kv_user_address", address);
    } catch {
      // Ignore storage error
    }
    setSaveError("");
    try {
      const res = await accountApi.updateProfile({ full_name: fullName, phone });
      setUser(res.user);
    } catch (err) {
      setSaveError(accountError(err, dict.account.errors));
      return;
    }
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  return (
    <>
    <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900">{dict.hoSoPage.tabProfile}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{dict.hoSoPage.personalIntro}</p>
        </div>
        {saveSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{dict.hoSoPage.savedSuccess}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">{dict.auth.fullNameLabel}</label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={dict.auth.fullNamePlaceholder}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 placeholder-slate-400 focus:border-sky-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">{dict.auth.emailLabel}</label>
          <input
            type="email"
            readOnly
            value={user?.email || ""}
            placeholder={dict.auth.emailPlaceholder}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 placeholder-slate-400"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">{dict.auth.phoneLabel}</label>
          <input
            type="tel"
            maxLength={15}
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={dict.auth.phonePlaceholder}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 placeholder-slate-400 focus:border-sky-600 outline-none"
          />
          {user?.activated && (
            <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {dict.phoneVerify.verified}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">{dict.hoSoPage.accountLevel}</label>
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold">
            {user?.role === "ADMIN" ? (
              <>
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span className="text-slate-900">{dict.hoSoPage.roleAdmin} - {dict.hoSoPage.roleAdminDesc}</span>
              </>
            ) : user?.role === "GARAGE" && b2b ? (
              <>
                <Building2 className="h-4 w-4 text-amber-600 shrink-0" />
                <span className="text-amber-800">{dict.hoSoPage.roleGarage} - {dict.hoSoPage.roleGarageDesc}</span>
              </>
            ) : (
              <>
                <UserIcon className="h-4 w-4 text-sky-600 shrink-0" />
                <span className="text-sky-800">{dict.hoSoPage.roleCustomer} - {dict.hoSoPage.roleCustomerDesc}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">{dict.hoSoPage.address}</label>
        <textarea
          rows={3}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder={dict.hoSoPage.addressPlaceholder}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:border-sky-600 outline-none"
        />
      </div>

      {saveError && <p role="alert" className="text-sm text-rose-700">{saveError}</p>}

      <div className="pt-2 flex justify-end">
        <button
          type="submit"
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-sm"
        >
          {dict.hoSoPage.saveProfile}
        </button>
      </div>
    </form>
    <AccountSecurity dict={dict} />
    </>
  );
}
