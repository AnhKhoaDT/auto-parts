"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  ShieldAlert,
  Store,
  XCircle,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { formatDate } from "@/lib/formatDate";
import { useAuth } from "@/features/auth/useAuth";
import {
  applySeller,
  getMySeller,
  SellerApiError,
  type ApplySellerPayload,
  type Seller,
} from "@/lib/sellerApi";
import { toast } from "@/components/ui/ToastProvider";
import SellerShell from "@/features/seller/SellerShell";
import OneStepSellerRegisterForm from "@/features/seller/OneStepSellerRegisterForm";
import { APPROVAL_BADGE_CLASS } from "@/features/seller/sellerFormat";

const ADMIN_PORTAL_URL = `${process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001"}/seller/dang-nhap`;

const INITIAL_FORM: ApplySellerPayload = {
  shop_name: "",
  phone: "",
  address: "",
  province: "",
  description: "",
  bank_code: "",
  bank_name: "",
  bank_account_number: "",
  bank_account_name: "",
  supports_cod: true,
};

// SellerOnboardingPage handles seller application submission and displays existing review status.
export default function SellerOnboardingPage() {
  const dict = getDictionary("vi");
  const t = dict.seller;
  const o = t.onboarding;
  const { user, isLoading: authLoading } = useAuth();

  const [existing, setExisting] = useState<Seller | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState<ApplySellerPayload>(INITIAL_FORM);
  const [bankOptions, setBankOptions] = useState<
    Array<{ code: string; shortName: string; name: string }>
  >([]);
  const [loadingBanks, setLoadingBanks] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("https://api.vietqr.io/v2/banks")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { data?: Array<{ code: string; shortName: string; name: string }> } | null) => {
        if (active && payload?.data?.length) setBankOptions(payload.data);
      })
      .catch(() => {
        // Keep manual input fallback when VietQR API is unreachable.
      })
      .finally(() => {
        if (active) setLoadingBanks(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoadingStatus(false);
      return;
    }

    let cancelled = false;
    setLoadingStatus(true);
    setLoadError("");
    getMySeller()
      .then((seller) => {
        if (!cancelled) setExisting(seller);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof SellerApiError && err.status === 404) {
          setExisting(null);
          return;
        }
        setLoadError(err instanceof Error ? err.message : t.common.errorGeneric);
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, t.common.errorGeneric]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nameLen = form.shop_name.trim().length;
    const phoneLen = form.phone.trim().length;
    if (nameLen < 2 || nameLen > 120 || phoneLen < 8 || phoneLen > 20 || !form.address.trim()) {
      setSubmitError(o.validationError);
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const created = await applySeller({
        ...form,
        shop_name: form.shop_name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        province: form.province.trim(),
        description: form.description.trim(),
        bank_code: form.bank_code.trim().toUpperCase(),
        bank_name: form.bank_name.trim(),
        bank_account_number: form.bank_account_number.trim(),
        bank_account_name: form.bank_account_name.trim(),
      });
      setExisting(created);
      toast.success(o.submitSuccess);
    } catch (err) {
      if (err instanceof SellerApiError && err.status === 409) {
        setSubmitError(o.alreadyAppliedError);
      } else {
        setSubmitError(err instanceof Error ? err.message : t.common.errorGeneric);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15";

  const renderStatusIcon = (status: Seller["approval_status"]) => {
    switch (status) {
      case "APPROVED":
        return <CheckCircle2 className="h-5 w-5 text-emerald-700" />;
      case "REJECTED":
        return <XCircle className="h-5 w-5 text-red-700" />;
      case "SUSPENDED":
        return <ShieldAlert className="h-5 w-5 text-slate-700" />;
      default:
        return <Clock className="h-5 w-5 text-amber-700" />;
    }
  };

  const renderStatusHint = (status: Seller["approval_status"]) => {
    if (status === "PENDING") return o.pendingHint;
    if (status === "REJECTED") return o.rejectedHint;
    if (status === "SUSPENDED") return o.suspendedHint;
    return "";
  };

  return (
    <SellerShell breadcrumbs={[{ label: o.breadcrumb }]}>
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="rounded-xl border border-slate-200 bg-slate-900 p-6 text-white sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <Store className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                {o.title}
              </h1>
              <p className="mt-1.5 text-sm text-slate-300">{o.subtitle}</p>
            </div>
          </div>
        </header>

        {authLoading || loadingStatus ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-slate-500" />
            {t.common.loading}
          </div>
        ) : !user ? (
          <OneStepSellerRegisterForm bankOptions={bankOptions} loadingBanks={loadingBanks} />
        ) : loadError ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{loadError}</span>
          </div>
        ) : existing ? (
          <section
            aria-label={o.statusTitle}
            className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {o.statusTitle}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">{existing.shop_name}</h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${APPROVAL_BADGE_CLASS[existing.approval_status] ||
                  "border-slate-300 bg-slate-100 text-slate-700"
                  }`}
              >
                {renderStatusIcon(existing.approval_status)}
                {t.status[existing.approval_status] || existing.approval_status}
              </span>
            </div>

            {renderStatusHint(existing.approval_status) && (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                {renderStatusHint(existing.approval_status)}
              </div>
            )}

            <dl className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-semibold text-slate-500">{o.shopCodeLabel}</dt>
                <dd className="mt-1 font-mono font-bold text-slate-900">{existing.code}</dd>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-semibold text-slate-500">{o.slugLabel}</dt>
                <dd className="mt-1 font-mono text-slate-900">/shop/{existing.slug}</dd>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-semibold text-slate-500">{o.commissionLabel}</dt>
                <dd className="mt-1 font-semibold text-slate-900 tabular-nums">
                  {existing.commission_rate}%
                </dd>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-semibold text-slate-500">{o.submittedAtLabel}</dt>
                <dd className="mt-1 font-medium text-slate-900 tabular-nums">
                  {formatDate(existing.created_at)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {existing.approval_status === "APPROVED" && (
                <a
                  href={ADMIN_PORTAL_URL}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  {o.goToPortal}
                  <ArrowRight className="h-4 w-4" />
                </a>
              )}
              {existing.approval_status === "APPROVED" && (
                <Link
                  href={`/shop/${existing.slug}`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <ExternalLink className="h-4 w-4" />
                  {o.viewPublicShop}
                </Link>
              )}
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
          >
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <fieldset className="space-y-4">
              <legend className="flex items-center gap-2 border-b border-slate-200 pb-2 text-base font-bold text-slate-900 w-full">
                <Building2 className="h-4 w-4 text-amber-600" />
                {o.formSectionShop}
              </legend>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="shop_name" className="mb-1 block text-xs font-semibold text-slate-700">
                    {o.shopName} *
                  </label>
                  <input
                    id="shop_name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder={o.shopNamePlaceholder}
                    value={form.shop_name}
                    onChange={(e) => setForm((prev) => ({ ...prev, shop_name: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="seller_phone" className="mb-1 block text-xs font-semibold text-slate-700">
                    {o.phone} *
                  </label>
                  <input
                    id="seller_phone"
                    type="tel"
                    required
                    placeholder={o.phonePlaceholder}
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="province" className="mb-1 block text-xs font-semibold text-slate-700">
                    {o.province}
                  </label>
                  <input
                    id="province"
                    type="text"
                    placeholder={o.provincePlaceholder}
                    value={form.province}
                    onChange={(e) => setForm((prev) => ({ ...prev, province: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="address" className="mb-1 block text-xs font-semibold text-slate-700">
                    {o.address} *
                  </label>
                  <input
                    id="address"
                    type="text"
                    required
                    placeholder={o.addressPlaceholder}
                    value={form.address}
                    onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="description" className="mb-1 block text-xs font-semibold text-slate-700">
                    {o.description}
                  </label>
                  <textarea
                    id="description"
                    rows={3}
                    placeholder={o.descriptionPlaceholder}
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="border-b border-slate-200 pb-2 text-base font-bold text-slate-900 w-full">
                {o.formSectionBank}
              </legend>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="bank_code" className="mb-1 block text-xs font-semibold text-slate-700">
                    {o.bankCode}
                  </label>
                  {bankOptions.length > 0 ? (
                    <select
                      id="bank_code"
                      value={form.bank_code}
                      onChange={(e) => {
                        const nextCode = e.target.value;
                        const found = bankOptions.find((b) => b.code === nextCode);
                        setForm((prev) => ({
                          ...prev,
                          bank_code: nextCode,
                          bank_name: found ? `${found.shortName} (${found.name})` : "",
                        }));
                      }}
                      className={inputClass}
                    >
                      <option value="">{loadingBanks ? t.common.loading : o.bankCodePlaceholder}</option>
                      {bankOptions.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.code} - {b.shortName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="bank_code"
                      type="text"
                      placeholder={loadingBanks ? t.common.loading : o.bankCodePlaceholder}
                      value={form.bank_code}
                      onChange={(e) => setForm((prev) => ({ ...prev, bank_code: e.target.value }))}
                      className={`${inputClass} uppercase`}
                    />
                  )}
                </div>
                <div>
                  <label htmlFor="bank_name" className="mb-1 block text-xs font-semibold text-slate-700">
                    {o.bankName}
                  </label>
                  <input
                    id="bank_name"
                    type="text"
                    readOnly={bankOptions.length > 0}
                    placeholder={o.bankNamePlaceholder}
                    value={form.bank_name}
                    onChange={(e) => setForm((prev) => ({ ...prev, bank_name: e.target.value }))}
                    className={`${inputClass} ${bankOptions.length > 0 ? "bg-slate-50 text-slate-600" : ""}`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="bank_account_number"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    {o.bankAccountNumber}
                  </label>
                  <input
                    id="bank_account_number"
                    type="text"
                    inputMode="numeric"
                    placeholder={o.bankAccountNumberPlaceholder}
                    value={form.bank_account_number}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, bank_account_number: e.target.value }))
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="bank_account_name"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    {o.bankAccountName}
                  </label>
                  <input
                    id="bank_account_name"
                    type="text"
                    placeholder={o.bankAccountNamePlaceholder}
                    value={form.bank_account_name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, bank_account_name: e.target.value }))
                    }
                    className={`${inputClass} uppercase`}
                  />
                </div>
              </div>
            </fieldset>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4">
              <input
                type="checkbox"
                checked={form.supports_cod}
                onChange={(e) => setForm((prev) => ({ ...prev, supports_cod: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span className="text-sm font-semibold text-slate-800">{o.supportsCod}</span>
            </label>

            <div className="flex justify-end border-t border-slate-200 pt-5">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? o.submitting : o.submitBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </SellerShell>
  );
}
