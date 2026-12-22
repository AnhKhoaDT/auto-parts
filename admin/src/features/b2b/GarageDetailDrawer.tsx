"use client";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminB2bApi, B2BGarageDetail } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";
import { formatVnd } from "@/features/orders/formatVnd";
import { GARAGE_TIERS, GARAGE_STATUSES } from "./garageOptions";

interface Props {
  dict: ReturnType<typeof getDictionary>;
  garageId: string;
  onClose: () => void;
  onSaved: () => void;
}

const field = "w-full min-h-[40px] rounded-lg border border-slate-300 focus:border-sky-600 px-3 outline-none bg-white";

// GarageDetailDrawer edits credit terms and records debt payments for one garage.
export default function GarageDetailDrawer({ dict, garageId, onClose, onSaved }: Props) {
  const b = dict.b2b;
  const [detail, setDetail] = useState<B2BGarageDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [tier, setTier] = useState("GOLD");
  const [discount, setDiscount] = useState(0);
  const [creditLimit, setCreditLimit] = useState(0);
  const [status, setStatus] = useState("ACTIVE");
  const [province, setProvince] = useState("");
  const [payment, setPayment] = useState("");
  const [busy, setBusy] = useState(false);

  const applyDetail = (res: B2BGarageDetail) => {
    setDetail(res);
    setTier(res.garage.tier);
    setDiscount(res.garage.discount_percent);
    setCreditLimit(res.garage.credit_limit);
    setStatus(res.garage.status);
    setProvince(res.garage.province || "");
  };

  useEffect(() => {
    let cancelled = false;
    adminB2bApi
      .getGarageDetail(garageId)
      .then((res) => {
        if (!cancelled) applyDetail(res);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [garageId]);

  const errorText = (err: unknown) => (err instanceof Error && err.message ? err.message : b.garageError);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (creditLimit < detail.garage.current_debt) {
      toast.error(b.limitError);
      return;
    }
    setBusy(true);
    try {
      await adminB2bApi.updateGarage(detail.garage.id, {
        tier,
        discount_percent: Math.round(discount),
        credit_limit: Math.round(creditLimit),
        status,
        province: province.trim(),
      });
      toast.success(b.garageSaved);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePayment = async () => {
    if (!detail) return;
    const amount = Math.round(Number(payment));
    const debt = detail.garage.current_debt;
    if (!Number.isFinite(amount) || amount <= 0 || amount > debt) {
      toast.error(b.payInvalid);
      return;
    }
    setBusy(true);
    try {
      await adminB2bApi.updateGarage(detail.garage.id, { current_debt: debt - amount });
      const fresh = await adminB2bApi.getGarageDetail(detail.garage.id);
      applyDetail(fresh);
      setPayment("");
      toast.success(b.paySuccess);
      onSaved();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const orderStatusLabel = (s: string) =>
    ({
      CHO_THANH_TOAN: dict.orders.pendingPayment,
      DANG_XU_LY: dict.orders.processing,
      DANG_GIAO_2H: dict.orders.dispatching,
      HOAN_THANH: dict.orders.completed,
      DA_HUY: dict.orders.cancelled,
    })[s] ?? s;
  const statusText: Record<string, string> = {
    ACTIVE: b.active,
    PENDING: b.pendingApproval,
    SUSPENDED: b.suspended,
  };

  const g = detail?.garage;
  const usage = g && g.credit_limit > 0 ? Math.min(100, Math.round((g.current_debt * 100) / g.credit_limit)) : 0;

  return (
    <ModalOverlay onClose={onClose} side="right">
      <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 border-l border-slate-200 text-slate-900 text-xs space-y-5">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-base font-black break-words">{g?.name ?? b.detailTitle}</h3>
            {g && (
              <p className="mt-1 text-slate-500 break-words">
                <span className="font-mono font-bold text-sky-700">{g.code}</span> · {g.phone} · {g.address}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.orders.closeModal}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {failed && <p className="text-rose-700">{b.garageError}</p>}
        {!detail && !failed && <p className="text-slate-400">{dict.auth.loading}</p>}
        {g && detail && (
          <>
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex justify-between gap-3 font-bold">
                <span className="text-slate-600">{b.debtUsage}</span>
                <span className="font-mono">
                  {formatVnd(g.current_debt)} / {formatVnd(g.credit_limit)} ({usage}%)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full ${usage >= 90 ? "bg-rose-600" : "bg-sky-600"}`}
                  style={{ width: `${usage}%` }}
                />
              </div>
              <p className="text-slate-500">
                {b.availableCredit}: {formatVnd(Math.max(0, g.credit_limit - g.current_debt))}
              </p>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">{b.tier}</span>
                <select value={tier} onChange={(e) => setTier(e.target.value)} className={field}>
                  {GARAGE_TIERS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.key}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">{b.discount} (%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className={`${field} min-w-[8rem] flex-1 font-mono`}
                />
              </label>
              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">{b.creditLimit}</span>
                <input
                  type="number"
                  min={0}
                  step={1000000}
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(Number(e.target.value))}
                  className={`${field} font-mono`}
                />
              </label>
              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">{b.status}</span>
                <select value={status} onChange={(e) => setStatus(e.target.value)} className={field}>
                  {GARAGE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {statusText[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block col-span-2">
                <span className="font-bold text-slate-700 block mb-1">{b.provinceLabel}</span>
                <input
                  type="text"
                  value={province}
                  maxLength={80}
                  onChange={(e) => setProvince(e.target.value)}
                  className={field}
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="col-span-2 min-h-[40px] rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold transition cursor-pointer disabled:opacity-50"
              >
                {b.saveGarage}
              </button>
            </form>

            <div className="rounded-lg border border-slate-200 p-4 space-y-2">
              <h4 className="font-bold text-slate-800">{b.payTitle}</h4>
              <p className="text-slate-500">{b.debtReadonlyNote}</p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="number"
                  min={0}
                  max={g.current_debt}
                  value={payment}
                  disabled={g.current_debt === 0}
                  onChange={(e) => setPayment(e.target.value)}
                  placeholder={b.payAmount}
                  aria-label={b.payAmount}
                  className={`${field} font-mono`}
                />
                <button
                  type="button"
                  disabled={g.current_debt === 0}
                  onClick={() => setPayment(String(g.current_debt))}
                  className="min-h-[40px] shrink-0 px-3 rounded-lg border border-slate-300 font-bold whitespace-nowrap cursor-pointer disabled:opacity-40"
                >
                  {b.payFull}
                </button>
                <button
                  type="button"
                  disabled={busy || g.current_debt === 0}
                  onClick={handlePayment}
                  className="min-h-[40px] shrink-0 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-40"
                >
                  {b.payApply}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 font-bold text-slate-600">
                {b.recentOrdersTitle} ({detail.recentOrders.length})
              </div>
              {detail.recentOrders.length === 0 ? (
                <p className="p-4 text-slate-400 text-center">{b.noRecentOrders}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left">
                    <tbody className="divide-y divide-slate-100">
                      {detail.recentOrders.map((ord) => (
                        <tr key={ord.orderCode}>
                          <td className="py-2.5 px-4 font-mono font-bold text-sky-700">#{ord.orderCode}</td>
                          <td className="py-2.5 px-4 font-bold whitespace-nowrap tabular-nums">
                            {formatVnd(ord.totalAmount)}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{orderStatusLabel(ord.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </ModalOverlay>
  );
}
