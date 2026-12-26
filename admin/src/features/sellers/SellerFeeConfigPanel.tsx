"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, RefreshCw, Save, SlidersHorizontal } from "lucide-react";
import { getApiUrl, authFetch } from "@/lib/api";
import type { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";

type GlobalFeeMode = "PERCENT" | "MONTHLY_FIXED" | "FREE";

interface FeeSettingsResponse {
  id: string;
  fee_mode: GlobalFeeMode;
  default_commission_rate: number;
  default_monthly_fee: number;
  free_from?: string | null;
  free_until?: string | null;
  free_trial_days: number;
  updated_at?: string;
}

interface SellerFeeConfigPanelProps {
  dict: ReturnType<typeof getDictionary>;
}

function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function toIsoStartOfDay(dateStr: string): string | null {
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  return new Date(`${trimmed}T00:00:00Z`).toISOString();
}

function toIsoEndOfDay(dateStr: string): string | null {
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  return new Date(`${trimmed}T23:59:59Z`).toISOString();
}

// SellerFeeConfigPanel edits the platform-wide default fee policy for sellers.
export default function SellerFeeConfigPanel({ dict }: SellerFeeConfigPanelProps) {
  const [feeMode, setFeeMode] = useState<GlobalFeeMode>("PERCENT");
  const [defaultRate, setDefaultRate] = useState<string>("0");
  const [defaultMonthlyFee, setDefaultMonthlyFee] = useState<string>("0");
  const [freeFrom, setFreeFrom] = useState<string>("");
  const [freeUntil, setFreeUntil] = useState<string>("");
  const [trialDays, setTrialDays] = useState<string>("0");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`${getApiUrl()}/admin/sellers/fee-settings`, {
        method: "GET",
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(dict.sellers.feeConfigError);
      }
      const data = (await res.json()) as FeeSettingsResponse;
      const mode: GlobalFeeMode =
        data.fee_mode === "MONTHLY_FIXED" || data.fee_mode === "FREE"
          ? data.fee_mode
          : "PERCENT";
      setFeeMode(mode);
      setDefaultRate(String(data.default_commission_rate ?? 0));
      setDefaultMonthlyFee(String(data.default_monthly_fee ?? 0));
      setFreeFrom(toDateInput(data.free_from));
      setFreeUntil(toDateInput(data.free_until));
      setTrialDays(String(data.free_trial_days ?? 0));
    } catch {
      setErrorMsg(dict.sellers.feeConfigError);
    } finally {
      setIsLoading(false);
    }
  }, [dict.sellers.feeConfigError]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const rate = Number(defaultRate.trim().replace(",", "."));
    if (defaultRate.trim() === "" || Number.isNaN(rate) || rate < 0 || rate > 50) {
      toast.error(dict.sellers.commissionInvalid);
      return;
    }

    const monthly = Number(defaultMonthlyFee.trim());
    if (defaultMonthlyFee.trim() === "" || Number.isNaN(monthly) || monthly < 0) {
      toast.error(dict.sellers.feeConfigError);
      return;
    }

    const trial = Number(trialDays.trim());
    if (!Number.isInteger(trial) || trial < 0 || trial > 3650) {
      toast.error(dict.sellers.feeConfigError);
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        fee_mode: feeMode,
        default_commission_rate: rate,
        default_monthly_fee: Math.round(monthly),
        free_from: toIsoStartOfDay(freeFrom),
        free_until: toIsoEndOfDay(freeUntil),
        free_trial_days: trial,
      };
      const res = await authFetch(`${getApiUrl()}/admin/sellers/fee-settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(dict.sellers.feeConfigError);
      }
      const updated = (await res.json()) as FeeSettingsResponse;
      setFeeMode(updated.fee_mode);
      setDefaultRate(String(updated.default_commission_rate ?? rate));
      setDefaultMonthlyFee(String(updated.default_monthly_fee ?? Math.round(monthly)));
      setFreeFrom(toDateInput(updated.free_from));
      setFreeUntil(toDateInput(updated.free_until));
      toast.success(dict.sellers.feeConfigSaved);
    } catch {
      toast.error(dict.sellers.feeConfigError);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-16 text-slate-500 shadow-xs">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
        <p className="text-xs font-semibold">{dict.sellers.loading}</p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
        <AlertCircle className="h-7 w-7 text-rose-500" />
        <p className="text-xs font-semibold text-slate-700">{errorMsg}</p>
        <button
          type="button"
          onClick={() => void loadSettings()}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{dict.sellers.retry}</span>
        </button>
      </div>
    );
  }

  const modeOptions: { value: GlobalFeeMode; label: string }[] = [
    { value: "PERCENT", label: dict.sellers.feeModePercent },
    { value: "MONTHLY_FIXED", label: dict.sellers.feeModeMonthly },
    { value: "FREE", label: dict.sellers.feeModeFree },
  ];

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-amber-500">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-black tracking-tight text-slate-900 sm:text-base">
              {dict.sellers.feeConfigTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">{dict.sellers.feeConfigSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadSettings()}
          disabled={isSaving}
          aria-label={dict.sellers.retry}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-6 p-5 sm:p-6">
        <div className="space-y-2.5">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
            {dict.sellers.feeModeLabel}
          </label>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {modeOptions.map((opt) => {
              const active = feeMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFeeMode(opt.value)}
                  className={`flex min-h-[48px] items-center justify-between gap-2 rounded-lg border px-4 py-3 text-left text-xs font-bold transition cursor-pointer ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      active ? "bg-amber-500" : "border border-slate-300 bg-white"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="default-commission-rate"
              className="block text-xs font-bold text-slate-700"
            >
              {dict.sellers.defaultRateLabel}
            </label>
            <div className="relative">
              <input
                id="default-commission-rate"
                type="number"
                min={0}
                max={50}
                step={0.1}
                value={defaultRate}
                onChange={(e) => setDefaultRate(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-9 font-mono text-sm font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400">
                %
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="default-monthly-fee"
              className="block text-xs font-bold text-slate-700"
            >
              {dict.sellers.defaultMonthlyLabel}
            </label>
            <input
              id="default-monthly-fee"
              type="number"
              min={0}
              step={1000}
              value={defaultMonthlyFee}
              onChange={(e) => setDefaultMonthlyFee(e.target.value)}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="free-from-date" className="block text-xs font-bold text-slate-700">
              {dict.sellers.freeFromLabel}
            </label>
            <input
              id="free-from-date"
              type="date"
              value={freeFrom}
              onChange={(e) => setFreeFrom(e.target.value)}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="free-until-date" className="block text-xs font-bold text-slate-700">
              {dict.sellers.freeUntilLabel}
            </label>
            <input
              id="free-until-date"
              type="date"
              value={freeUntil}
              onChange={(e) => setFreeUntil(e.target.value)}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="free-trial-days" className="block text-xs font-bold text-slate-700">
              {dict.sellers.freeTrialDays}
            </label>
            <input
              id="free-trial-days"
              type="number"
              min={0}
              max={3650}
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 sm:w-48"
            />
            <p className="text-xs text-slate-500">{dict.sellers.freeTrialHint}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-5 py-4">
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-5 text-xs font-bold text-white transition hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {isSaving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          <span>{dict.sellers.saveFeeConfig}</span>
        </button>
      </div>
    </form>
  );
}
