"use client";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RefreshCw, Search, Plus } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import Pagination from "@/components/ui/Pagination";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  matchesDateRange,
} from "@/components/ui/DateRangeFilter";
import { formatVnd } from "@/features/orders/formatVnd";
import { useGarages, GARAGES_PAGE_SIZE } from "./useGarages";
import { GARAGE_TIERS } from "./garageOptions";
import GarageDetailDrawer from "./GarageDetailDrawer";
import CreateGarageModal from "./CreateGarageModal";

interface GaragesTableProps {
  dict: ReturnType<typeof getDictionary>;
}

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  SUSPENDED: "bg-rose-50 text-rose-700 border-rose-200",
};

// GaragesTable lists B2B partner garages with credit totals, filters and a detail drawer.
export default function GaragesTable({ dict }: GaragesTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStatus = searchParams.get("status") || "ALL";
  const b = dict.b2b;

  const [statusFilter, setStatusFilter] = useState<string>(urlStatus);
  const [provinceFilter, setProvinceFilter] = useState<string>("ALL");
  const [tierFilter, setTierFilter] = useState<string>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, loading, error, reload } = useGarages({
    status: statusFilter,
    province: provinceFilter,
    search,
    page,
  });

  useEffect(() => {
    setStatusFilter(urlStatus);
    setPage(1);
  }, [urlStatus]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const statusText: Record<string, string> = {
    ACTIVE: b.active,
    PENDING: b.pendingApproval,
    SUSPENDED: b.suspended,
  };

  const handleStatusChange = (next: string) => {
    setPage(1);
    setStatusFilter(next);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", "b2b");
    if (next === "ALL") sp.delete("status");
    else sp.set("status", next);
    router.push(`/?${sp.toString()}`);
  };

  const garages = (data?.garages ?? []).filter(
    (g) => (tierFilter === "ALL" || g.tier === tierFilter) && matchesDateRange(g.created_at, dateRange)
  );
  const totalCredit = data?.totalCreditLimit ?? 0;
  const totalDebt = data?.totalCurrentDebt ?? 0;
  const debtShare = totalCredit > 0 ? Math.round((totalDebt * 100) / totalCredit) : 0;
  const cellInput = "rounded-lg border border-slate-300 bg-white px-3 min-h-[40px] text-xs font-semibold text-slate-700 outline-none";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">{b.title}</h1>
          <p className="text-xs text-slate-500 mt-0.5">{b.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{b.addGarage}</span>
          </button>
          <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-slate-200">
            {[
              { key: "ALL", label: b.allGarages },
              { key: "ACTIVE", label: b.active },
              { key: "PENDING", label: b.pendingApproval },
              { key: "SUSPENDED", label: b.suspended },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => handleStatusChange(st.key)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusFilter === st.key ? "bg-sky-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-lg border border-slate-200">
          <dt className="text-xs font-bold text-slate-400 mb-1">{b.totalGaragesLabel}</dt>
          <dd className="text-2xl font-black text-slate-900 tabular-nums">{data?.totalGarages ?? 0}</dd>
          <span className="text-[11px] text-emerald-700 font-bold">
            {data?.activeGarages ?? 0} {b.activeGaragesNote}
          </span>
        </div>
        <div className="bg-white p-5 rounded-lg border border-slate-200">
          <dt className="text-xs font-bold text-slate-400 mb-1">{b.creditLimit}</dt>
          <dd className="text-2xl font-black text-slate-900 tabular-nums">{formatVnd(totalCredit)}</dd>
          <span className="text-[11px] text-slate-500">
            {b.creditGuaranteeNote.replace("{n}", String(data?.totalGarages ?? 0))}
          </span>
        </div>
        <div className="bg-white p-5 rounded-lg border border-slate-200">
          <dt className="text-xs font-bold text-slate-400 mb-1">{b.outstanding}</dt>
          <dd className="text-2xl font-black text-amber-700 tabular-nums">{formatVnd(totalDebt)}</dd>
          <span className="text-[11px] text-slate-500">{b.debtSafeNote.replace("{p}", String(debtShare))}</span>
        </div>
      </dl>

      <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 max-w-md bg-slate-50 border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 min-h-[40px] transition">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchInput}
              maxLength={100}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={b.searchPlaceholder}
              aria-label={b.searchPlaceholder}
              className="w-full bg-transparent border-0 outline-none text-xs text-slate-800"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={provinceFilter}
              onChange={(e) => {
                setPage(1);
                setProvinceFilter(e.target.value);
              }}
              aria-label={b.provinceLabel}
              className={cellInput}
            >
              <option value="ALL">{b.allProvinces}</option>
              {(data?.provinces ?? []).map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              aria-label={b.tier}
              className={cellInput}
            >
              <option value="ALL">{dict.filters.allTiers}</option>
              {GARAGE_TIERS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.key}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100">
          <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} />
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700">{b.listTitle}</span>
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="min-h-[32px] text-xs text-sky-700 hover:text-sky-800 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>{dict.analytics.refresh}</span>
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{b.garageName}</th>
                <th className="py-3 px-4">{b.provinceLabel}</th>
                <th className="py-3 px-4">{b.manager}</th>
                <th className="py-3 px-4">{b.phone}</th>
                <th className="py-3 px-4">{b.tier}</th>
                <th className="py-3 px-4">{b.discount}</th>
                <th className="py-3 px-4">{b.creditLimit}</th>
                <th className="py-3 px-4">{b.status}</th>
                <th className="py-3 px-4 text-right">{b.viewDetail}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                      <span>{dict.auth.loading}</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-rose-700">
                    <span>{b.loadError}</span>{" "}
                    <button type="button" onClick={reload} className="font-bold underline cursor-pointer">
                      {b.retry}
                    </button>
                  </td>
                </tr>
              ) : garages.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    {b.emptyState}
                  </td>
                </tr>
              ) : (
                garages.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4 max-w-[260px]">
                      <span className="font-bold text-slate-900 block break-words" title={g.name}>
                        {g.name}
                      </span>
                      <span className="text-[10px] text-slate-400 block break-words" title={g.address}>
                        {g.address}
                      </span>
                      <span className="text-[10px] font-mono text-sky-700 font-bold">{g.code}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{g.province}</td>
                    <td className="py-3 px-4 max-w-[160px] break-words text-slate-900" title={g.manager_name}>
                      {g.manager_name}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{g.phone}</td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-[10px] px-2.5 py-0.5 rounded-full border bg-slate-100 text-slate-700 border-slate-200">
                        {g.tier}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{g.discount_percent}%</td>
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                      <span className="font-bold text-slate-900 block">{formatVnd(g.credit_limit)}</span>
                      <span className="text-[10px] text-slate-500 block">{formatVnd(g.current_debt)}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold inline-block px-2 py-0.5 rounded-full border whitespace-nowrap ${
                          STATUS_STYLE[g.status] ?? STATUS_STYLE.SUSPENDED
                        }`}
                      >
                        {statusText[g.status] ?? g.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <RowActionMenu actions={[{ key: "view", label: b.viewDetail, onClick: () => setDetailId(g.id) }]} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={data?.totalPages ?? 1}
          total={data?.total ?? 0}
          limit={GARAGES_PAGE_SIZE}
          onPageChange={setPage}
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>

      {detailId && (
        <GarageDetailDrawer dict={dict} garageId={detailId} onClose={() => setDetailId(null)} onSaved={reload} />
      )}
      {createOpen && (
        <CreateGarageModal dict={dict} onClose={() => setCreateOpen(false)} onCreated={reload} />
      )}
    </div>
  );
}
