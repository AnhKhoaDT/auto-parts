"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Users,
  Check,
  Clock,
  AlertCircle,
  RefreshCw,
  Building2,
  Search,
  MapPin,
  Plus,
  X,
  Save,
  Phone,
  ArrowUpRight,
  Loader2,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  adminB2bApi,
  B2BGarage,
  B2BMetrics,
  B2BGarageDetail,
  UnlinkedGarageUser,
} from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import { toast } from "@/components/ui/ToastProvider";
import LoadingOverlay from "@/components/ui/LoadingOverlay";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  matchesDateRange,
} from "@/components/ui/DateRangeFilter";

interface GaragesTableProps {
  dict: ReturnType<typeof getDictionary>;
}

// GaragesTable renders PostgreSQL-backed B2B partner garages with province filtering, pagination, and detail drawer.
export default function GaragesTable({ dict }: GaragesTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlStatus = searchParams.get("status") || "ALL";

  const [garages, setGarages] = useState<B2BGarage[]>([]);
  const [metrics, setMetrics] = useState<B2BMetrics | null>(null);
  const [provinces, setProvinces] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<string>(urlStatus);
  const [provinceFilter, setProvinceFilter] = useState<string>("ALL");
  const [tierFilter, setTierFilter] = useState<string>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [detail, setDetail] = useState<B2BGarageDetail | null>(null);
  const [editTier, setEditTier] = useState("GOLD");
  const [editDiscount, setEditDiscount] = useState(15);
  const [editCreditLimit, setEditCreditLimit] = useState(50000000);
  const [editCurrentDebt, setEditCurrentDebt] = useState(0);
  const [editStatus, setEditStatus] = useState("ACTIVE");
  const [editProvince, setEditProvince] = useState("TP. Hồ Chí Minh");
  const [savingDetail, setSavingDetail] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [unlinkedUsers, setUnlinkedUsers] = useState<UnlinkedGarageUser[]>([]);
  const [loadingUnlinkedUsers, setLoadingUnlinkedUsers] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newManager, setNewManager] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newProvince, setNewProvince] = useState("TP. Hồ Chí Minh");
  const [newTier, setNewTier] = useState("GOLD");
  const [newDiscount, setNewDiscount] = useState(15);
  const [newCreditLimit, setNewCreditLimit] = useState(50000000);
  const [newCurrentDebt, setNewCurrentDebt] = useState(0);

  const tierPresets: Record<string, { discount: number; creditLimit: number }> = {
    BRONZE: { discount: 5, creditLimit: 20000000 },
    SILVER: { discount: 10, creditLimit: 30000000 },
    GOLD: { discount: 15, creditLimit: 50000000 },
    VIP: { discount: 22, creditLimit: 100000000 },
  };

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + " đ";

  const loadData = (targetPage = page, st = statusFilter, prov = provinceFilter) => {
    setLoading(true);
    adminB2bApi
      .getGarages({
        status: st === "ALL" ? undefined : st,
        province: prov === "ALL" ? undefined : prov,
        search: search.trim() || undefined,
        page: targetPage,
        limit: 50,
      })
      .then((res) => {
        if (res) {
          setMetrics(res);
          setGarages(res.garages || []);
          setProvinces(res.provinces || []);
          setTotal(res.total ?? res.garages?.length ?? 0);
          setTotalPages(res.totalPages ?? 1);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setStatusFilter(urlStatus);
    loadData(page, urlStatus, provinceFilter);
  }, [urlStatus, page, provinceFilter]);

  const handleStatusChange = (newStatus: string) => {
    setPage(1);
    setStatusFilter(newStatus);
    const sp = new URLSearchParams(window.location.search);
    sp.set("tab", "b2b");
    if (newStatus === "ALL") {
      sp.delete("status");
    } else {
      sp.set("status", newStatus);
    }
    router.push(`/?${sp.toString()}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) setPage(1);
    else loadData(1, statusFilter, provinceFilter);
  };

  const openGarageDetail = async (g: B2BGarage) => {
    try {
      const res = await adminB2bApi.getGarageDetail(g.id);
      setDetail(res);
      setEditTier(res.garage.tier);
      setEditDiscount(res.garage.discount_percent);
      setEditCreditLimit(res.garage.credit_limit);
      setEditCurrentDebt(res.garage.current_debt);
      setEditStatus(res.garage.status);
      setEditProvince(res.garage.province || "TP. Hồ Chí Minh");
    } catch {
      toast.error(dict.b2b.garageError);
    }
  };

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSavingDetail(true);
    try {
      await adminB2bApi.updateGarage(detail.garage.id, {
        tier: editTier,
        discount_percent: Number(editDiscount),
        credit_limit: Number(editCreditLimit),
        current_debt: Number(editCurrentDebt),
        status: editStatus,
        province: editProvince,
      });
      toast.success(dict.b2b.garageSaved);
      setDetail(null);
      loadData(page, statusFilter, provinceFilter);
    } catch {
      toast.error(dict.b2b.garageError);
    } finally {
      setSavingDetail(false);
    }
  };

  const openAddModal = async () => {
    setSelectedUserId("");
    setNewEmail("");
    setNewPassword("");
    setNewCode("");
    setNewName("");
    setNewManager("");
    setNewPhone("");
    setNewAddress("");
    setNewTier("GOLD");
    setNewDiscount(15);
    setNewCreditLimit(50000000);
    setNewCurrentDebt(0);
    setShowAddModal(true);
    setLoadingUnlinkedUsers(true);
    try {
      const res = await adminB2bApi.listUnlinkedUsers();
      setUnlinkedUsers(res.users || []);
    } catch {
      setUnlinkedUsers([]);
    } finally {
      setLoadingUnlinkedUsers(false);
    }
  };

  const handleSelectAccount = (val: string) => {
    setSelectedUserId(val);
    if (val === "__NEW__" || !val) {
      return;
    }
    const found = unlinkedUsers.find((u) => u.id === val);
    if (found) {
      setNewName(found.full_name || "");
      setNewManager(found.full_name || "");
      setNewPhone(found.phone || "");
    }
  };

  const handleSelectNewTier = (tier: string) => {
    setNewTier(tier);
    const preset = tierPresets[tier];
    if (preset) {
      setNewDiscount(preset.discount);
      setNewCreditLimit(preset.creditLimit);
    }
  };

  const handleCreateGarage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !newName.trim() || !newPhone.trim() || !newCode.trim()) return;
    if (selectedUserId === "__NEW__" && (!newEmail.trim() || newPassword.length < 8)) return;
    try {
      await adminB2bApi.createGarage({
        user_id: selectedUserId !== "__NEW__" ? selectedUserId : undefined,
        email: selectedUserId === "__NEW__" ? newEmail.trim() : undefined,
        password: selectedUserId === "__NEW__" ? newPassword : undefined,
        code: newCode.trim(),
        name: newName.trim(),
        manager_name: newManager.trim(),
        phone: newPhone.trim(),
        address: newAddress.trim(),
        province: newProvince.trim(),
        tier: newTier,
        discount_percent: Number(newDiscount) || 0,
        credit_limit: Number(newCreditLimit) || 0,
        current_debt: Number(newCurrentDebt) || 0,
      });
      toast.success(dict.b2b.garageSaved);
      setShowAddModal(false);
      setSelectedUserId("");
      setNewEmail("");
      setNewPassword("");
      setNewCode("");
      setNewName("");
      setNewManager("");
      setNewPhone("");
      setNewAddress("");
      setNewTier("GOLD");
      setNewDiscount(15);
      setNewCreditLimit(50000000);
      setNewCurrentDebt(0);
      loadData(1, statusFilter, provinceFilter);
    } catch {
      toast.error(dict.b2b.garageError);
    }
  };

  const filteredGarages = garages.filter((g) => {
    if (tierFilter !== "ALL" && g.tier !== tierFilter) return false;
    if (!matchesDateRange(g.created_at, dateRange)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Title & Status Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-sky-600" />
            <span>{dict.b2b.title}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{dict.b2b.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.b2b.addGarage}</span>
          </button>

          <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {[
              { key: "ALL", label: dict.b2b.allGarages },
              { key: "ACTIVE", label: dict.b2b.active },
              { key: "PENDING", label: dict.b2b.pendingApproval },
              { key: "SUSPENDED", label: dict.b2b.suspended },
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
      </div>

      {/* 3 Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-bold text-slate-400 block mb-1">
            {dict.b2b.totalGaragesLabel}
          </span>
          <div className="text-2xl font-black text-slate-900">
            {metrics?.totalGarages || 0}
          </div>
          <span className="text-[10px] text-emerald-600 font-bold">
            {metrics?.activeGarages || 0} {dict.b2b.activeGaragesNote}
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-bold text-slate-400 block mb-1">
            {dict.b2b.creditLimit}
          </span>
          <div className="text-2xl font-black text-sky-600">
            {formatVnd(metrics?.totalCreditLimit || 0)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">
            {dict.b2b.creditGuaranteeNote}
          </span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <span className="text-xs font-bold text-slate-400 block mb-1">
            {dict.b2b.outstanding}
          </span>
          <div className="text-2xl font-black text-amber-600">
            {formatVnd(metrics?.totalCurrentDebt || 0)}
          </div>
          <span className="text-[10px] text-slate-500 font-medium">
            {dict.b2b.debtSafeNote}
          </span>
        </div>
      </div>

      {/* Province, Tier, Date Filter & Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
            <div className="flex items-center gap-2 flex-1 bg-slate-50 border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 py-2 transition">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.b2b.searchPlaceholder}
                className="w-full bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-xs text-slate-800"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              {dict.audit.searchBtn}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={provinceFilter}
              onChange={(e) => {
                setPage(1);
                setProvinceFilter(e.target.value);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="ALL">{dict.b2b.allProvinces}</option>
              {provinces.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="ALL">{dict.filters.allTiers}</option>
              <option value="PLATINUM">PLATINUM</option>
              <option value="GOLD">GOLD</option>
              <option value="SILVER">SILVER</option>
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} />
        </div>
      </div>

      {/* Real PostgreSQL Garages Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">{dict.b2b.listTitle}</span>
          <button
            type="button"
            onClick={() => loadData(page, statusFilter, provinceFilter)}
            disabled={loading}
            className="text-xs text-sky-600 hover:text-sky-700 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>{dict.analytics.refresh}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{dict.b2b.garageName}</th>
                <th className="py-3 px-4">{dict.b2b.provinceLabel}</th>
                <th className="py-3 px-4">{dict.b2b.manager}</th>
                <th className="py-3 px-4">{dict.b2b.phone}</th>
                <th className="py-3 px-4">{dict.b2b.tier}</th>
                <th className="py-3 px-4">{dict.b2b.discount}</th>
                <th className="py-3 px-4">{dict.b2b.creditLimit}</th>
                <th className="py-3 px-4">{dict.b2b.status}</th>
                <th className="py-3 px-4 text-right">{dict.b2b.viewDetail}</th>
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
              ) : filteredGarages.length > 0 ? (
                filteredGarages.map((g) => (
                  <tr
                    key={g.id}
                    onClick={() => openGarageDetail(g)}
                    className="hover:bg-sky-50/40 transition cursor-pointer"
                  >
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
                    <td className="py-3 px-4 font-medium text-slate-600">{g.province}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{g.manager_name}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-600">{g.phone}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-black text-[10px] px-2.5 py-0.5 rounded-full border ${
                          g.tier === "VIP"
                            ? "bg-sky-50 text-sky-800 border-sky-200"
                            : g.tier === "GOLD"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {g.tier}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-black text-sky-600">{g.discount_percent}%</td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 block">
                        {formatVnd(g.credit_limit)}
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        {formatVnd(g.current_debt)}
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
                          <Check className="h-3 w-3" />
                        ) : g.status === "PENDING" ? (
                          <Clock className="h-3 w-3" />
                        ) : (
                          <AlertCircle className="h-3 w-3" />
                        )}
                        <span>{g.status}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="inline-flex items-center gap-1 text-sky-600 font-bold text-[11px]">
                        <span>{dict.b2b.viewDetail}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-slate-400">
                    {dict.b2b.emptyState}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          limit={50}
          onPageChange={setPage}
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>

      {/* Garage Detail & Edit Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">{detail.garage.name}</h3>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                    {detail.garage.code}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3" /> {detail.garage.phone}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {detail.garage.address}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto my-4 space-y-5 pr-1">
              {/* Debt Utilization Bar */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between font-bold">
                  <span className="text-slate-600">{dict.b2b.debtUsage}</span>
                  <span className="font-mono text-slate-900">
                    {formatVnd(detail.garage.current_debt)} / {formatVnd(detail.garage.credit_limit)}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-sky-600 rounded-full"
                    style={{
                      width: `${Math.min(
                        100,
                        detail.garage.credit_limit > 0
                          ? Math.round((detail.garage.current_debt * 100) / detail.garage.credit_limit)
                          : 0
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Editable Credit & Tier Form */}
              <form onSubmit={handleSaveDetail} className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{dict.b2b.tier}</label>
                  <select
                    value={editTier}
                    onChange={(e) => setEditTier(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white font-bold"
                  >
                    <option value="BRONZE">BRONZE</option>
                    <option value="SILVER">SILVER</option>
                    <option value="GOLD">GOLD</option>
                    <option value="VIP">VIP</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{dict.b2b.discount} (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={editDiscount}
                    onChange={(e) => setEditDiscount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{dict.b2b.creditLimit}</label>
                  <input
                    type="number"
                    min={0}
                    value={editCreditLimit}
                    onChange={(e) => setEditCreditLimit(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="font-bold text-slate-700">{dict.b2b.currentDebt}</label>
                    {editCurrentDebt > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditCurrentDebt(0)}
                        className="text-[10px] font-bold text-sky-600 hover:underline"
                      >
                        {dict.b2b.clearDebtBtn}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={editCurrentDebt}
                    onChange={(e) => setEditCurrentDebt(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{dict.b2b.provinceLabel}</label>
                  <input
                    type="text"
                    value={editProvince}
                    onChange={(e) => setEditProvince(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">{dict.b2b.status}</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white font-bold"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PENDING">PENDING</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingDetail}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{dict.b2b.saveGarage}</span>
                  </button>
                </div>
              </form>

              {/* Recent Orders by Garage */}
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {dict.b2b.recentOrdersTitle} ({detail.recentOrders.length})
                </div>
                {detail.recentOrders.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400 text-center">{dict.b2b.noRecentOrders}</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {detail.recentOrders.map((ord) => (
                        <tr key={ord.orderCode}>
                          <td className="py-2.5 px-4 font-mono font-bold text-sky-700">#{ord.orderCode}</td>
                          <td className="py-2.5 px-4 text-slate-600">{ord.vinNote || "—"}</td>
                          <td className="py-2.5 px-4 font-bold text-slate-900">{formatVnd(ord.totalAmount)}</td>
                          <td className="py-2.5 px-4 font-mono text-[10px]">{ord.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create New Garage Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateGarage}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">{dict.b2b.addGarage}</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="block font-bold text-slate-700">
                {dict.b2b.selectGarageAccount}
              </label>
              {loadingUnlinkedUsers ? (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-600" />
                  <span>{dict.b2b.loadingGarageAccounts}</span>
                </div>
              ) : (
                <>
                  <select
                    required
                    value={selectedUserId}
                    onChange={(e) => handleSelectAccount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white text-slate-800 font-medium"
                  >
                    <option value="">-- {dict.b2b.selectGarageAccount} --</option>
                    {unlinkedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.email}){u.phone ? ` — ${u.phone}` : ""}
                      </option>
                    ))}
                    <option value="__NEW__">+ {dict.b2b.createNewAccountOption}</option>
                  </select>
                  {unlinkedUsers.length === 0 && (
                    <p className="text-[11px] text-amber-600">{dict.b2b.noUnlinkedAccounts}</p>
                  )}
                </>
              )}
            </div>
            {selectedUserId === "__NEW__" && (
              <div className="space-y-2 rounded-2xl bg-slate-50 p-3 border border-slate-200">
                <input
                  type="email"
                  required
                  placeholder={dict.b2b.loginEmail}
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder={dict.b2b.loginPassword}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                />
              </div>
            )}
            <input
              type="text"
              required
              placeholder="KV-GAR-05"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
            />
            <input
              type="text"
              required
              placeholder={dict.b2b.garageName}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder={dict.b2b.manager}
              value={newManager}
              onChange={(e) => setNewManager(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder={dict.b2b.phone}
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
            />
            <input
              type="text"
              required
              placeholder={dict.b2b.provinceLabel}
              value={newProvince}
              onChange={(e) => setNewProvince(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              required
              placeholder={dict.b2b.addressLabel}
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.b2b.tier}</label>
                <select
                  value={newTier}
                  onChange={(e) => handleSelectNewTier(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white font-bold"
                >
                  <option value="BRONZE">BRONZE</option>
                  <option value="SILVER">SILVER</option>
                  <option value="GOLD">GOLD</option>
                  <option value="VIP">VIP</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.b2b.discount} (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={newDiscount}
                  onChange={(e) => setNewDiscount(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.b2b.creditLimit}</label>
                <input
                  type="number"
                  min={0}
                  step={1000000}
                  value={newCreditLimit}
                  onChange={(e) => setNewCreditLimit(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{dict.b2b.currentDebt}</label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={newCurrentDebt}
                  onChange={(e) => setNewCurrentDebt(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-bold"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer"
              >
                {dict.analytics.closeModal}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer"
              >
                {dict.b2b.saveGarage}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
