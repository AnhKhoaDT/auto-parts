"use client";

import { useEffect, useState } from "react";
import { Building2, Banknote, Check, Copy, Info, QrCode, Store } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { api } from "@/lib/api";

export interface SubOrderPayment {
  orderCode: string;
  shopName?: string;
  totalAmount: number;
  shippingFee?: number;
  discountAmount?: number;
  paymentMethod: string;
  bankCode?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  status?: string;
  paymentExpiresAt?: string;
  transferReportedAt?: string;
}

interface MultiVendorVietQRPanelProps {
  groupCode: string;
  groupTotalAmount: number;
  subOrders: SubOrderPayment[];
  onChanged?: () => void;
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)}đ`;
}

// MultiVendorVietQRPanel renders payment instructions and buyer actions for one or more shop orders.
export default function MultiVendorVietQRPanel({
  groupCode,
  groupTotalAmount,
  subOrders,
  onChanged,
}: MultiVendorVietQRPanelProps) {
  const mdict = getDictionary("vi").multiVendorCheckout;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [done, setDone] = useState<Record<string, "reported" | "cancelled">>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const act = async (code: string, kind: "reported" | "cancelled") => {
    setBusy(code);
    setFailed(null);
    try {
      await (kind === "reported" ? api.reportTransfer(code) : api.cancelMyOrder(code));
      setDone((prev) => ({ ...prev, [code]: kind }));
      onChanged?.();
    } catch {
      setFailed(code);
    } finally {
      setBusy(null);
    }
  };

  const handleCopy = (value: string, key: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  return (
    <section className="space-y-4 text-left">
      {subOrders.length > 1 && (
      <div className="rounded-xl bg-slate-900 text-white p-5 sm:p-6 border border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                {mdict.groupTitle.replace("{count}", String(subOrders.length))}
              </h2>
            </div>
            <p className="text-xs text-slate-300 flex items-start gap-1.5">
              <Info className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>{mdict.notice}</span>
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-3 shrink-0">
            <div className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {mdict.groupCode}
              </span>
              <span className="font-mono text-sm font-bold text-amber-500">{groupCode}</span>
            </div>
            <div className="rounded-lg bg-slate-800 border border-slate-700 px-3.5 py-2.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {mdict.groupTotal}
              </span>
              <span className="font-mono text-sm font-black text-white">
                {formatVnd(groupTotalAmount)}
              </span>
            </div>
          </div>
        </div>
      </div>
      )}

      <div className={`grid grid-cols-1 gap-4 ${subOrders.length > 1 ? "md:grid-cols-2" : ""}`}>
        {subOrders.map((sub) => {
          const isVietQR = sub.paymentMethod === "VIETQR";
          const hasBankInfo = Boolean(sub.bankCode && sub.bankAccountNumber);
          const shippingFee = sub.shippingFee ?? 0;
          const discount = sub.discountAmount ?? 0;
          const qrUrl = hasBankInfo
            ? `https://img.vietqr.io/image/${sub.bankCode}-${sub.bankAccountNumber}-compact2.png?amount=${sub.totalAmount}&addInfo=${encodeURIComponent(sub.orderCode)}&accountName=${encodeURIComponent(sub.bankAccountName ?? "")}`
            : null;
          const accountKey = `${sub.orderCode}-account`;
          const contentKey = `${sub.orderCode}-content`;
          const state = done[sub.orderCode] ?? (sub.transferReportedAt ? "reported" : undefined);
          const secondsLeft = sub.paymentExpiresAt ? Math.floor((Date.parse(sub.paymentExpiresAt) - now) / 1000) : null;
          const expired = !state && secondsLeft !== null && secondsLeft <= 0;

          return (
            <article
              key={sub.orderCode}
              className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col shadow-xs"
            >
              <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Store className="h-4 w-4 text-slate-700 shrink-0" />
                  <h3 className="text-sm font-black text-slate-900 truncate">
                    {sub.shopName || sub.orderCode}
                  </h3>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-slate-900 text-amber-500 shrink-0">
                  {sub.orderCode}
                </span>
              </div>

              <div className="p-4 space-y-4 flex-1 flex flex-col">
                <dl className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <dt>{mdict.shippingFee}</dt>
                    <dd className="font-bold text-slate-900">
                      {shippingFee > 0 ? formatVnd(shippingFee) : mdict.freeShip}
                    </dd>
                  </div>
                  {discount > 0 && (
                    <div className="flex items-center justify-between text-emerald-700">
                      <dt>{mdict.discount}</dt>
                      <dd className="font-bold">-{formatVnd(discount)}</dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <dt className="font-bold text-slate-900">{mdict.subTotal}</dt>
                    <dd className="font-mono text-base font-black text-slate-900">
                      {formatVnd(sub.totalAmount)}
                    </dd>
                  </div>
                </dl>

                {state || expired ? (
                  <p
                    role="status"
                    className="mt-auto rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs font-bold text-amber-900"
                  >
                    {state === "reported" ? mdict.reported : state === "cancelled" ? mdict.cancelled : mdict.expired}
                  </p>
                ) : isVietQR ? (
                  <div className="mt-auto space-y-3 pt-3 border-t border-slate-100">
                    {secondsLeft !== null && (
                      <p className="text-center text-xs font-bold text-amber-800">
                        {mdict.holdLeft}{" "}
                        <span className="font-mono">
                          {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                        </span>
                      </p>
                    )}
                    {!hasBankInfo && <p className="text-xs font-bold text-rose-700">{mdict.noBank}</p>}
                    {qrUrl && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex flex-col items-center">
                        <img
                          src={qrUrl}
                          alt={sub.orderCode}
                          className="w-48 h-auto rounded-lg"
                        />
                      </div>
                    )}

                    <div className="space-y-2 text-xs">
                      {sub.bankName && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {mdict.bankLabel}
                          </span>
                          <span className="font-bold text-slate-900 text-right">{sub.bankName}</span>
                        </div>
                      )}
                      {sub.bankAccountNumber && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 shrink-0">{mdict.accountNoLabel}</span>
                          <span className="font-mono font-bold text-slate-900 text-right">
                            {sub.bankAccountNumber}
                          </span>
                        </div>
                      )}
                      {sub.bankAccountName && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 shrink-0">{mdict.accountNameLabel}</span>
                          <span className="font-bold text-slate-900 text-right">
                            {sub.bankAccountName}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                          <QrCode className="h-3.5 w-3.5 text-amber-500" />
                          {mdict.transferContentLabel}
                        </span>
                        <span className="font-mono font-black text-slate-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          {sub.orderCode}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {sub.bankAccountNumber && (
                        <button
                          type="button"
                          onClick={() => handleCopy(sub.bankAccountNumber ?? "", accountKey)}
                          className="min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          {copiedKey === accountKey ? (
                            <>
                              <Check className="h-4 w-4 text-emerald-600" />
                              <span>{mdict.copied}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4 text-slate-600" />
                              <span>
                                {mdict.copyBtn} {mdict.accountNoLabel}
                              </span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(sub.orderCode, contentKey)}
                        className={`min-h-[44px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                          sub.bankAccountNumber ? "" : "sm:col-span-2"
                        }`}
                      >
                        {copiedKey === contentKey ? (
                          <>
                            <Check className="h-4 w-4 text-amber-500" />
                            <span>{mdict.copied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4 text-amber-500" />
                            <span>
                              {mdict.copyBtn} {mdict.transferContentLabel}
                            </span>
                          </>
                        )}
                      </button>
                    </div>

                    {failed === sub.orderCode && <p className="text-xs font-bold text-rose-700">{mdict.actionError}</p>}
                    <button
                      type="button"
                      disabled={busy === sub.orderCode}
                      onClick={() => void act(sub.orderCode, "reported")}
                      className="w-full min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition"
                    >
                      {mdict.iPaid}
                    </button>
                    <button
                      type="button"
                      disabled={busy === sub.orderCode}
                      onClick={() =>
                        confirmCancel === sub.orderCode ? void act(sub.orderCode, "cancelled") : setConfirmCancel(sub.orderCode)
                      }
                      className="w-full min-h-[44px] rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-50 text-xs font-bold transition"
                    >
                      {confirmCancel === sub.orderCode ? mdict.cancelAsk : mdict.cancelOrder}
                    </button>
                  </div>
                ) : (
                  <div className="mt-auto pt-3 border-t border-slate-100">
                    <div className="min-h-[44px] px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>{mdict.codBadge}</span>
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
