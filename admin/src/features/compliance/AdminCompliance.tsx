"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/ui/ToastProvider";
import { getDictionary } from "@/lib/i18n";
import { complianceRequest, FeeState, formatDay, Verification } from "./api";

// SellerVerificationPanel shows a shop's legal identity to an admin for a decision.
export function SellerVerificationPanel({ sellerId }: { sellerId: string }) {
  const t = getDictionary("vi").compliance;
  const [data, setData] = useState<Verification | null>(null);

  useEffect(() => {
    complianceRequest<Verification>(`/admin/sellers/${sellerId}/verification`).then(setData).catch(() => setData(null));
  }, [sellerId]);

  const decide = async (status: "VERIFIED" | "REJECTED") => {
    const reason = status === "REJECTED" ? window.prompt(t.rejectPrompt)?.trim() : "";
    if (reason === undefined || (status === "REJECTED" && !reason)) return;
    try {
      setData(await complianceRequest<Verification>(`/admin/sellers/${sellerId}/verification`, "PATCH", { status, reason }));
    } catch {
      toast.error(t.error);
    }
  };

  if (!data) return null;
  return (
    <section className="space-y-2 rounded-lg border border-slate-200 p-3 text-xs">
      <h3 className="font-bold text-slate-900">{t.title}</h3>
      <p>{t.status[data.status]}</p>
      {data.status !== "UNSUBMITTED" && (
        <>
          <dl className="space-y-1">
            {(["legal_type", "legal_name", "id_number", "tax_code", "address"] as const).map((key) => (
              <div key={key} className="flex flex-wrap gap-x-2">
                <dt className="text-slate-500">{t.fields[key]}:</dt>
                <dd className="break-all font-semibold">{key === "legal_type" && data.legal_type ? t.types[data.legal_type] : data[key]}</dd>
              </div>
            ))}
          </dl>
          <div className="flex gap-2">
            <button type="button" onClick={() => void decide("VERIFIED")} className="min-h-[44px] rounded-lg bg-emerald-700 px-4 font-bold text-white">{t.verify}</button>
            <button type="button" onClick={() => void decide("REJECTED")} className="min-h-[44px] rounded-lg border border-rose-300 px-4 font-bold text-rose-700">{t.reject}</button>
          </div>
        </>
      )}
    </section>
  );
}

// PendingFees lists shops whose announced commission increase has not started yet.
export function PendingFees({ version }: { version: unknown }) {
  const t = getDictionary("vi").compliance;
  const [items, setItems] = useState<FeeState[]>([]);

  useEffect(() => {
    complianceRequest<{ items: FeeState[] }>("/admin/sellers/fee-holds").then((res) => setItems(res.items)).catch(() => setItems([]));
  }, [version]);

  if (items.length === 0) return null;
  return (
    <ul className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
      {items.map((item) => (
        <li key={item.seller_id}>
          <b>{item.shop_name}</b>:{" "}
          {t.pendingFee
            .replace("{current}", String(item.current_rate))
            .replace("{next}", String(item.pending_rate))
            .replace("{date}", formatDay(item.effective_at!))}
        </li>
      ))}
    </ul>
  );
}

interface Policy {
  required: boolean;
  fee_notice_days: number;
}

// VerificationPolicyToggle holds the platform's compliance settings for shops.
export function VerificationPolicyToggle() {
  const t = getDictionary("vi").compliance;
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [days, setDays] = useState("");

  const apply = (res: Policy) => {
    setPolicy(res);
    setDays(String(res.fee_notice_days));
  };

  useEffect(() => {
    complianceRequest<Policy>("/admin/sellers/verification-policy").then(apply).catch(() => setPolicy(null));
  }, []);

  const save = (next: Policy) =>
    complianceRequest<Policy>("/admin/sellers/verification-policy", "PUT", next)
      .then((res) => {
        apply(res);
        toast.success(t.saved);
      })
      .catch(() => toast.error(t.error));

  if (!policy) return null;
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
      <label className="flex min-h-[44px] items-center gap-3">
        <input type="checkbox" checked={policy.required} onChange={(e) => save({ ...policy, required: e.target.checked })} className="h-4 w-4" />
        {t.policy}
      </label>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <label htmlFor="fee-notice-days">{t.noticeDays}</label>
        <input
          id="fee-notice-days"
          type="number"
          min={0}
          max={365}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="h-11 w-24 rounded-lg border border-slate-300 px-3"
        />
        <button
          type="button"
          disabled={days === "" || Number(days) === policy.fee_notice_days}
          onClick={() => save({ ...policy, fee_notice_days: Number(days) })}
          className="h-11 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40"
        >
          {t.saveDays}
        </button>
      </div>
      {days !== "" && Number(days) < 20 && <p className="text-xs font-semibold text-amber-700">{t.noticeWarning}</p>}
    </div>
  );
}
