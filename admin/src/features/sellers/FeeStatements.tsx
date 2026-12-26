"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "@/components/ui/ToastProvider";
import { complianceRequest, formatDay } from "@/features/compliance/api";
import { getDictionary } from "@/lib/i18n";

interface Statement {
  id: string;
  shop_name: string;
  month: string;
  order_count: number;
  gross_amount: number;
  commission: number;
  monthly_fee: number;
  total: number;
  status: "UNPAID" | "PAID";
  paid_at?: string;
}

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)}đ`;
const currentMonth = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).slice(0, 7);

// FeeStatements lists monthly platform fees; admins also generate them and confirm payment.
export default function FeeStatements({ admin = false }: { admin?: boolean }) {
  const t = getDictionary("vi").sellers.statements;
  const [month, setMonth] = useState(currentMonth);
  const [items, setItems] = useState<Statement[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const path = admin ? `/admin/sellers/fee-statements?month=${month}` : "/seller/fee-statements";
    try {
      setItems((await complianceRequest<{ items: Statement[] }>(path)).items);
    } catch {
      setItems([]);
      toast.error(t.error);
    }
  }, [admin, month, t.error]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (path: string, method: string) => {
    setBusy(true);
    try {
      await complianceRequest(path, method);
      await load();
    } catch {
      toast.error(t.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-sm font-black text-slate-900">{admin ? t.adminTitle : t.ownTitle}</h2>
        {admin && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-bold text-slate-700">
              {t.month}
              <input type="month" value={month} max={currentMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} className="mt-1 block h-11 rounded-lg border border-slate-300 px-3" />
            </label>
            <button type="button" disabled={busy} onClick={() => void run(`/admin/sellers/fee-statements/generate?month=${month}`, "POST")} className="h-11 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white disabled:opacity-50">
              {t.generate}
            </button>
          </div>
        )}
      </div>
      {items && items.length === 0 && <p className="text-xs text-slate-500">{t.empty}</p>}
      {items && items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                {[admin ? t.shop : t.month, t.orders, t.gross, t.commission, t.monthlyFee, t.total, t.status].map((label) => (
                  <th key={label} className="px-2 py-2 font-bold">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="border-b border-slate-100">
                  <td className="px-2 py-2 font-bold text-slate-900">{admin ? row.shop_name : row.month}</td>
                  <td className="px-2 py-2">{row.order_count}</td>
                  <td className="px-2 py-2">{money(row.gross_amount)}</td>
                  <td className="px-2 py-2">{money(row.commission)}</td>
                  <td className="px-2 py-2">{money(row.monthly_fee)}</td>
                  <td className="px-2 py-2 font-bold text-slate-900">{money(row.total)}</td>
                  <td className="px-2 py-2">
                    {row.status === "PAID" ? (
                      <span className="text-emerald-700">{t.paid} {row.paid_at && formatDay(row.paid_at)}</span>
                    ) : admin && row.month < currentMonth() ? (
                      <button type="button" disabled={busy} onClick={() => window.confirm(t.confirmPaid) && void run(`/admin/sellers/fee-statements/${row.id}/paid`, "PATCH")} className="min-h-[44px] rounded-lg border border-slate-300 px-3 font-bold disabled:opacity-50">
                        {t.markPaid}
                      </button>
                    ) : (
                      <span className="text-amber-700">{row.month < currentMonth() ? t.unpaid : t.open}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
