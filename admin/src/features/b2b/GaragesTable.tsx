"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Users, Check, Clock, AlertCircle, RefreshCw, Building2, CreditCard, ShieldAlert } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminB2bApi, B2BGarage, B2BMetrics } from "@/lib/api";

interface GaragesTableProps {
  dict: ReturnType<typeof getDictionary>;
}

// GaragesTable renders the B2B partner network and credit limit ledger backed by PostgreSQL.
export default function GaragesTable({ dict }: GaragesTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStatus = searchParams.get("status") || "ALL";

  const [garages, setGarages] = useState<B2BGarage[]>([]);
  const [metrics, setMetrics] = useState<B2BMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>(urlStatus);

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + " đ";

  const loadData = (filter: string) => {
    setLoading(true);
    adminB2bApi
      .getGarages(filter === "ALL" ? undefined : filter)
      .then((res) => {
        if (res) {
          setMetrics(res);
          setGarages(res.garages || []);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setStatusFilter(urlStatus);
    loadData(urlStatus);
  }, [urlStatus]);

  const handleStatusChange = (newStatus: string) => {
    setStatusFilter(newStatus);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", "b2b");
    if (newStatus === "ALL") {
      sp.delete("status");
    } else {
      sp.set("status", newStatus);
    }
    router.replace(`/?${sp.toString()}`);
  };

  return (
    <div className="space-y-6">
      {/* Title & Filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-sky-600" />
            <span>{dict.b2b.title}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{dict.b2b.subtitle}</p>
        </div>

        {/* Status sub-tabs synced with URL query param */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {[
            { key: "ALL", label: "Tất cả Gara" },
            { key: "ACTIVE", label: "Đang hoạt động" },
            { key: "PENDING", label: "Chờ xét duyệt" },
            { key: "SUSPENDED", label: "Tạm dừng" },
          ].map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => handleStatusChange(st.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                statusFilter === st.key
                  ? "bg-sky-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-bold text-slate-400 block mb-1">
            Tổng Gara Đối Tác
          </span>
          <div className="text-2xl font-black text-slate-900">
            {metrics?.totalGarages || garages.length} Gara
          </div>
          <span className="text-[10px] text-emerald-600 font-bold">
            {metrics?.activeGarages || 0} gara đang hợp tác tích cực
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-bold text-slate-400 block mb-1">
            Tổng Hạn Mức Tín Dụng
          </span>
          <div className="text-2xl font-black text-sky-600">
            {formatVnd(metrics?.totalCreditLimit || 0)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">
            Bảo lãnh công nợ linh hoạt 30 ngày
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-bold text-slate-400 block mb-1">
            Dư Nợ Hiện Tại
          </span>
          <div className="text-2xl font-black text-amber-600">
            {formatVnd(metrics?.totalCurrentDebt || 0)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">
            Đang trong kỳ hạn thanh toán an toàn
          </span>
        </div>
      </div>

      {/* Real PostgreSQL Garages Table */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">
            Danh Sách Xưởng Sửa Chữa & Gara Ô Tô Ủy Quyền
          </span>
          <button
            type="button"
            onClick={() => loadData(statusFilter)}
            disabled={loading}
            className="text-xs text-sky-600 hover:text-sky-700 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">Mã / Tên Gara</th>
                <th className="py-3 px-4">{dict.b2b.manager}</th>
                <th className="py-3 px-4">{dict.b2b.phone}</th>
                <th className="py-3 px-4">{dict.b2b.tier}</th>
                <th className="py-3 px-4">Chiết Khấu Sỉ</th>
                <th className="py-3 px-4">Hạn Mức / Dư Nợ</th>
                <th className="py-3 px-4">{dict.b2b.status}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {garages.length > 0 ? (
                garages.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-sky-600 shrink-0" />
                        <div>
                          <span className="font-bold text-slate-900 block">{g.name}</span>
                          <span className="text-[10px] text-slate-400 block">{g.address}</span>
                          <span className="text-[10px] font-mono text-sky-700 font-bold">{g.code}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{g.manager_name}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-600">{g.phone}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-black text-[10px] px-2.5 py-0.5 rounded-full border ${
                          g.tier === "VIP"
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : g.tier === "GOLD"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {g.tier}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-black text-sky-600">
                      {g.discount_percent}%
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">
                        {formatVnd(g.credit_limit)}
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        Dư nợ: {formatVnd(g.current_debt)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                          g.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : g.status === "PENDING"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-rose-50 text-rose-700 border-rose-200"
                        }`}
                      >
                        {g.status === "ACTIVE" ? (
                          <>
                            <Check className="h-3 w-3" /> Hoạt động
                          </>
                        ) : g.status === "PENDING" ? (
                          <>
                            <Clock className="h-3 w-3" /> Chờ duyệt
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-3 w-3" /> Tạm dừng
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                    {loading ? "Đang tải danh sách gara từ CSDL..." : "Không tìm thấy Gara đối tác phù hợp"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
