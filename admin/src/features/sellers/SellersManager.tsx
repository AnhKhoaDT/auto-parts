"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Eye,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { getApiUrl, authFetch } from "@/lib/api";
import type { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";
import SellerFeeConfigPanel from "./SellerFeeConfigPanel";
import FeeStatements from "./FeeStatements";
import { PendingFees, SellerVerificationPanel, VerificationPolicyToggle } from "@/features/compliance/AdminCompliance";

type SellerStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
type StatusFilter = "ALL" | SellerStatus;
type TargetStatus = "APPROVED" | "REJECTED" | "SUSPENDED";
type SellerTab = "list" | "feeConfig" | "statements";
type SellerFeeMode = "DEFAULT" | "PERCENT" | "MONTHLY_FIXED" | "FREE";

interface Seller {
  id: string;
  code: string;
  shop_name: string;
  slug: string;
  phone: string;
  address: string;
  province: string;
  description?: string;
  bank_code: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  supports_cod: boolean;
  approval_status: SellerStatus;
  is_platform_owned: boolean;
  commission_rate: number;
  created_at: string;
  updated_at: string;
}

interface SellerDetail extends Seller {
  fee_mode: SellerFeeMode;
  monthly_fee: number;
  free_until?: string | null;
  product_count: number;
  order_count: number;
  total_revenue: number;
  total_commission: number;
}

interface EditFormState {
  shop_name: string;
  phone: string;
  address: string;
  province: string;
  description: string;
  bank_code: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_name: string;
  supports_cod: boolean;
  fee_mode: SellerFeeMode;
  commission_rate: string;
  monthly_fee: string;
  free_until: string;
}

interface SellersManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

const STATUS_BADGE_CLASSES: Record<SellerStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  SUSPENDED: "bg-slate-100 text-slate-700 border-slate-300",
};

const VND_FORMATTER = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 0,
});

function formatVnd(amount: number): string {
  return `${VND_FORMATTER.format(amount || 0)}đ`;
}

function getStatusLabel(
  dict: ReturnType<typeof getDictionary>,
  status: SellerStatus
): string {
  switch (status) {
    case "PENDING":
      return dict.sellers.filterPending;
    case "APPROVED":
      return dict.sellers.filterApproved;
    case "REJECTED":
      return dict.sellers.filterRejected;
    case "SUSPENDED":
      return dict.sellers.filterSuspended;
  }
}

function getFeeModeLabel(
  dict: ReturnType<typeof getDictionary>,
  mode?: string
): string {
  switch (mode) {
    case "PERCENT":
      return dict.sellers.feeModePercent;
    case "MONTHLY_FIXED":
      return dict.sellers.feeModeMonthly;
    case "FREE":
      return dict.sellers.feeModeFree;
    default:
      return dict.sellers.feeModeDefault;
  }
}

function formatBankSummary(seller: Seller): string {
  const bankLabel = seller.bank_code || seller.bank_name;
  const parts = [bankLabel, seller.bank_account_number, seller.bank_account_name].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

function parseRateDrafts(items: Seller[]): Record<string, string> {
  const drafts: Record<string, string> = {};
  for (const seller of items) {
    drafts[seller.id] = String(seller.commission_rate ?? 0);
  }
  return drafts;
}

function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function toIsoEndOfDay(dateStr: string): string | null {
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  return new Date(`${trimmed}T23:59:59Z`).toISOString();
}

function buildEditForm(detail: SellerDetail): EditFormState {
  const mode: SellerFeeMode =
    detail.fee_mode === "PERCENT" ||
    detail.fee_mode === "MONTHLY_FIXED" ||
    detail.fee_mode === "FREE"
      ? detail.fee_mode
      : "DEFAULT";
  return {
    shop_name: detail.shop_name ?? "",
    phone: detail.phone ?? "",
    address: detail.address ?? "",
    province: detail.province ?? "",
    description: detail.description ?? "",
    bank_code: detail.bank_code ?? "",
    bank_name: detail.bank_name ?? "",
    bank_account_number: detail.bank_account_number ?? "",
    bank_account_name: detail.bank_account_name ?? "",
    supports_cod: Boolean(detail.supports_cod),
    fee_mode: mode,
    commission_rate: String(detail.commission_rate ?? 0),
    monthly_fee: String(detail.monthly_fee ?? 0),
    free_until: toDateInput(detail.free_until),
  };
}

// SellersManager handles merchant approval, inline commission rates, CRUD modals, and fee config.
export default function SellersManager({ dict }: SellersManagerProps) {
  const [activeTab, setActiveTab] = useState<SellerTab>("list");
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingStatusId, setSavingStatusId] = useState<string | null>(null);
  const [savingRateId, setSavingRateId] = useState<string | null>(null);

  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<SellerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [editLoading, setEditLoading] = useState<boolean>(false);
  const [editSaving, setEditSaving] = useState<boolean>(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Seller | null>(null);
  const [deleteLoading, setDeleteLoading] = useState<boolean>(false);

  const loadSellers = useCallback(
    async (selectedFilter: StatusFilter) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const query =
          selectedFilter === "ALL"
            ? ""
            : `?status=${encodeURIComponent(selectedFilter)}`;
        const res = await authFetch(`${getApiUrl()}/admin/sellers${query}`, {
          method: "GET",
          credentials: "include",
        });
        if (!res.ok) {
          throw new Error(dict.sellers.error);
        }
        const data = (await res.json()) as { items?: Seller[] };
        const items = Array.isArray(data?.items) ? data.items : [];
        setSellers(items);
        setRateDrafts(parseRateDrafts(items));
      } catch {
        setErrorMsg(dict.sellers.error);
      } finally {
        setIsLoading(false);
      }
    },
    [dict.sellers.error]
  );

  useEffect(() => {
    void loadSellers(filter);
  }, [filter, loadSellers]);

  const fetchSellerDetail = useCallback(
    async (sellerId: string): Promise<SellerDetail> => {
      const res = await authFetch(
        `${getApiUrl()}/admin/sellers/${encodeURIComponent(sellerId)}`,
        { method: "GET", credentials: "include" }
      );
      if (!res.ok) {
        throw new Error(dict.sellers.error);
      }
      return (await res.json()) as SellerDetail;
    },
    [dict.sellers.error]
  );

  const openDetailModal = async (sellerId: string) => {
    setDetailTargetId(sellerId);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const detail = await fetchSellerDetail(sellerId);
      setDetailData(detail);
    } catch {
      setDetailError(dict.sellers.error);
    } finally {
      setDetailLoading(false);
    }
  };

  const openEditModal = async (sellerId: string) => {
    setEditTargetId(sellerId);
    setEditForm(null);
    setEditError(null);
    setEditLoading(true);
    try {
      const detail = await fetchSellerDetail(sellerId);
      setEditForm(buildEditForm(detail));
    } catch {
      setEditError(dict.sellers.error);
    } finally {
      setEditLoading(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editTargetId || !editForm) return;

    const rate = Number(editForm.commission_rate.trim().replace(",", "."));
    if (editForm.commission_rate.trim() === "" || Number.isNaN(rate) || rate < 0 || rate > 50) {
      toast.error(dict.sellers.commissionInvalid);
      return;
    }
    const monthly = Number(editForm.monthly_fee.trim());
    if (editForm.monthly_fee.trim() === "" || Number.isNaN(monthly) || monthly < 0) {
      toast.error(dict.sellers.feeConfigError);
      return;
    }

    setEditSaving(true);
    try {
      const res = await authFetch(
        `${getApiUrl()}/admin/sellers/${encodeURIComponent(editTargetId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            shop_name: editForm.shop_name.trim(),
            phone: editForm.phone.trim(),
            address: editForm.address.trim(),
            province: editForm.province.trim(),
            description: editForm.description.trim(),
            bank_code: editForm.bank_code.trim(),
            bank_name: editForm.bank_name.trim(),
            bank_account_number: editForm.bank_account_number.trim(),
            bank_account_name: editForm.bank_account_name.trim(),
            supports_cod: editForm.supports_cod,
            fee_mode: editForm.fee_mode,
            commission_rate: rate,
            monthly_fee: Math.round(monthly),
            free_until: toIsoEndOfDay(editForm.free_until),
          }),
        }
      );
      if (!res.ok) {
        throw new Error(dict.sellers.error);
      }
      const updated = (await res.json()) as SellerDetail;
      setSellers((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      );
      setRateDrafts((prev) => ({
        ...prev,
        [updated.id]: String(updated.commission_rate ?? rate),
      }));
      toast.success(dict.sellers.updatedOk);
      setEditTargetId(null);
      setEditForm(null);
    } catch {
      toast.error(dict.sellers.error);
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await authFetch(
        `${getApiUrl()}/admin/sellers/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (res.status === 409) {
        toast.error(dict.sellers.deleteError);
        setDeleteTarget(null);
        return;
      }
      if (!res.ok) {
        throw new Error(dict.sellers.deleteError);
      }
      setSellers((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      toast.success(dict.sellers.deletedOk);
      setDeleteTarget(null);
    } catch {
      toast.error(dict.sellers.deleteError);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleStatusChange = async (sellerId: string, status: TargetStatus) => {
    let reason = "";
    if (status !== "APPROVED") {
      reason = window.prompt(status === "SUSPENDED" ? dict.compliance.suspendPrompt : dict.compliance.rejectPrompt)?.trim() ?? "";
      if (!reason) return;
    }
    setSavingStatusId(sellerId);
    try {
      const res = await authFetch(
        `${getApiUrl()}/admin/sellers/${encodeURIComponent(sellerId)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ status, reason }),
        }
      );
      if (!res.ok) {
        throw new Error(dict.sellers.error);
      }
      const updated = (await res.json()) as Seller;
      setSellers((prev) => {
        const next = prev.map((item) =>
          item.id === sellerId ? { ...item, ...updated } : item
        );
        return filter === "ALL"
          ? next
          : next.filter((item) => item.approval_status === filter);
      });
      toast.success(dict.sellers.statusUpdated);
    } catch {
      toast.error(dict.sellers.error);
    } finally {
      setSavingStatusId(null);
    }
  };

  const handleSaveCommission = async (seller: Seller) => {
    const raw = (rateDrafts[seller.id] ?? "").trim().replace(",", ".");
    const numericRate = Number(raw);
    if (raw === "" || Number.isNaN(numericRate) || numericRate < 0 || numericRate > 50) {
      toast.error(dict.sellers.commissionInvalid);
      return;
    }

    setSavingRateId(seller.id);
    try {
      const res = await authFetch(
        `${getApiUrl()}/admin/sellers/${encodeURIComponent(seller.id)}/commission`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ commission_rate: numericRate }),
        }
      );
      if (!res.ok) {
        throw new Error(dict.sellers.error);
      }
      const updated = (await res.json()) as Seller;
      setSellers((prev) =>
        prev.map((item) => (item.id === seller.id ? { ...item, ...updated } : item))
      );
      setRateDrafts((prev) => ({
        ...prev,
        [seller.id]: String(updated.commission_rate ?? numericRate),
      }));
      toast.success(dict.sellers.commissionUpdated);
    } catch {
      toast.error(dict.sellers.error);
    } finally {
      setSavingRateId(null);
    }
  };

  const filterChips: { key: StatusFilter; label: string }[] = [
    { key: "ALL", label: dict.sellers.filterAll },
    { key: "PENDING", label: dict.sellers.filterPending },
    { key: "APPROVED", label: dict.sellers.filterApproved },
    { key: "REJECTED", label: dict.sellers.filterRejected },
    { key: "SUSPENDED", label: dict.sellers.filterSuspended },
  ];

  const renderActions = (seller: Seller) => {
    const busy = savingStatusId === seller.id;
    const status = seller.approval_status;

    return (
      <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
        {status !== "APPROVED" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => handleStatusChange(seller.id, "APPROVED")}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>{dict.sellers.approveBtn}</span>
          </button>
        )}
        {status === "PENDING" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => handleStatusChange(seller.id, "REJECTED")}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>{dict.sellers.rejectBtn}</span>
          </button>
        )}
        {status === "APPROVED" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => handleStatusChange(seller.id, "SUSPENDED")}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <Ban className="h-3.5 w-3.5" />
            <span>{dict.sellers.suspendBtn}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void openDetailModal(seller.id)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{dict.sellers.detailBtn}</span>
        </button>
        <button
          type="button"
          onClick={() => void openEditModal(seller.id)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>{dict.sellers.editBtn}</span>
        </button>
        <button
          type="button"
          disabled={seller.is_platform_owned}
          onClick={() => setDeleteTarget(seller)}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{dict.sellers.deleteBtn}</span>
        </button>
      </div>
    );
  };

  const renderCommissionEditor = (seller: Seller) => {
    const busy = savingRateId === seller.id;
    const value = rateDrafts[seller.id] ?? String(seller.commission_rate ?? 0);

    return (
      <div className="flex items-center gap-1.5">
        <div className="relative flex items-center">
          <input
            type="number"
            min={0}
            max={50}
            step={0.1}
            value={value}
            aria-label={dict.sellers.colCommission}
            onChange={(e) =>
              setRateDrafts((prev) => ({ ...prev, [seller.id]: e.target.value }))
            }
            className="h-9 w-20 rounded-lg border border-slate-300 bg-white pl-2.5 pr-6 text-right font-mono text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
          <span className="pointer-events-none absolute right-2 font-mono text-[11px] font-bold text-slate-400">
            %
          </span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleSaveCommission(seller)}
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>{dict.sellers.saveRate}</span>
        </button>
      </div>
    );
  };

  const editFeeModes: { value: SellerFeeMode; label: string }[] = [
    { value: "DEFAULT", label: dict.sellers.feeModeDefault },
    { value: "PERCENT", label: dict.sellers.feeModePercent },
    { value: "MONTHLY_FIXED", label: dict.sellers.feeModeMonthly },
    { value: "FREE", label: dict.sellers.feeModeFree },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-amber-500">
              <Store className="h-4 w-4" />
            </span>
            <h1 className="text-lg font-black tracking-tight text-slate-900 sm:text-xl">
              {dict.sellers.title}
            </h1>
          </div>
          <p className="text-xs text-slate-600">{dict.sellers.subtitle}</p>
        </div>

        {activeTab === "list" && (
          <button
            type="button"
            onClick={() => loadSellers(filter)}
            disabled={isLoading}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>{dict.sellers.retry}</span>
          </button>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("list")}
          className={`shrink-0 border-b-2 px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "list"
              ? "border-amber-500 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          {dict.sellers.tabList}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("feeConfig")}
          className={`shrink-0 border-b-2 px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "feeConfig"
              ? "border-amber-500 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          {dict.sellers.tabFeeConfig}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("statements")}
          className={`shrink-0 border-b-2 px-4 py-2.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "statements"
              ? "border-amber-500 text-slate-900"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          {dict.sellers.tabStatements}
        </button>
      </div>

      {activeTab === "statements" ? (
        <FeeStatements admin />
      ) : activeTab === "feeConfig" ? (
        <div className="space-y-4">
          <VerificationPolicyToggle />
          <SellerFeeConfigPanel dict={dict} />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            {filterChips.map((chip) => {
              const active = filter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setFilter(chip.key)}
                  className={`shrink-0 rounded-lg border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <PendingFees version={sellers} />

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-slate-500">
                <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
                <p className="text-xs font-semibold">{dict.sellers.loading}</p>
              </div>
            ) : errorMsg ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                <AlertCircle className="h-7 w-7 text-rose-500" />
                <p className="text-xs font-semibold text-slate-700">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => loadSellers(filter)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{dict.sellers.retry}</span>
                </button>
              </div>
            ) : sellers.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center text-slate-500">
                <Store className="h-7 w-7 text-slate-300" />
                <p className="text-xs font-semibold">{dict.sellers.empty}</p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto xl:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">{dict.sellers.colShop}</th>
                        <th className="px-4 py-3">{dict.sellers.colBank}</th>
                        <th className="px-4 py-3">{dict.sellers.colCommission}</th>
                        <th className="px-4 py-3">{dict.sellers.colStatus}</th>
                        <th className="px-4 py-3 text-right">{dict.sellers.colActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sellers.map((seller) => (
                        <tr
                          key={seller.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {seller.shop_name}
                              </span>
                              {seller.is_platform_owned && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                  <ShieldCheck className="h-3 w-3" />
                                  {dict.sellers.platformBadge}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
                              <span>{seller.code}</span>
                              {seller.phone && <span>· {seller.phone}</span>}
                              {seller.province && <span>· {seller.province}</span>}
                            </div>
                          </td>
                          <td className="max-w-xs px-4 py-3.5 align-top font-mono text-[11px] text-slate-700">
                            {formatBankSummary(seller)}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            {renderCommissionEditor(seller)}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <span
                              className={`inline-flex items-center rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${
                                STATUS_BADGE_CLASSES[seller.approval_status] ||
                                STATUS_BADGE_CLASSES.SUSPENDED
                              }`}
                            >
                              {getStatusLabel(dict, seller.approval_status)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex justify-end">{renderActions(seller)}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-slate-200 xl:hidden">
                  {sellers.map((seller) => (
                    <div key={seller.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-bold text-slate-900">
                              {seller.shop_name}
                            </h3>
                            {seller.is_platform_owned && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                <ShieldCheck className="h-3 w-3" />
                                {dict.sellers.platformBadge}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {[seller.code, seller.phone, seller.province]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            STATUS_BADGE_CLASSES[seller.approval_status] ||
                            STATUS_BADGE_CLASSES.SUSPENDED
                          }`}
                        >
                          {getStatusLabel(dict, seller.approval_status)}
                        </span>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px]">
                          <span className="block font-semibold text-slate-500">
                            {dict.sellers.colBank}
                          </span>
                          <span className="mt-0.5 block font-mono text-slate-800">
                            {formatBankSummary(seller)}
                          </span>
                        </div>
  
                        <div className="flex flex-col gap-2">
                          <span className="text-[11px] font-semibold text-slate-500">
                            {dict.sellers.colCommission}
                          </span>
                          {renderCommissionEditor(seller)}
                        </div>
                      </div>

                      <div className="pt-1">{renderActions(seller)}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Detail Modal */}
      {detailTargetId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h2 className="text-sm font-black text-slate-900">
                {dict.sellers.detailTitle}
              </h2>
              <button
                type="button"
                onClick={() => setDetailTargetId(null)}
                aria-label={dict.sellers.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-5">
              {detailLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
                  <span className="text-xs font-semibold">{dict.sellers.loading}</span>
                </div>
              ) : detailError || !detailData ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                  <AlertCircle className="h-6 w-6 text-rose-500" />
                  <p className="text-xs font-semibold text-slate-700">
                    {detailError ?? dict.sellers.error}
                  </p>
                  <button
                    type="button"
                    onClick={() => void openDetailModal(detailTargetId)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{dict.sellers.retry}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-slate-900">
                        {detailData.shop_name}
                      </h3>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {detailData.code}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-bold ${
                        STATUS_BADGE_CLASSES[detailData.approval_status] ||
                        STATUS_BADGE_CLASSES.SUSPENDED
                      }`}
                    >
                      {getStatusLabel(dict, detailData.approval_status)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {dict.sellers.statProducts}
                      </span>
                      <span className="mt-1 block font-mono text-lg font-black text-slate-900">
                        {detailData.product_count}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {dict.sellers.statOrders}
                      </span>
                      <span className="mt-1 block font-mono text-lg font-black text-slate-900">
                        {detailData.order_count}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        {dict.sellers.statRevenue}
                      </span>
                      <span className="mt-1 block font-mono text-sm font-black text-slate-900">
                        {formatVnd(detailData.total_revenue)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <span className="block text-[11px] font-semibold text-amber-800">
                        {dict.sellers.statCommission}
                      </span>
                      <span className="mt-1 block font-mono text-sm font-black text-slate-900">
                        {formatVnd(detailData.total_commission)}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-3 border-t border-slate-200 pt-4 text-xs sm:grid-cols-2">
                    <div>
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.feeModeLabel}
                      </span>
                      <span className="mt-0.5 block font-bold text-slate-900">
                        {getFeeModeLabel(dict, detailData.fee_mode)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.colCommission}
                      </span>
                      <span className="mt-0.5 block font-mono font-bold text-slate-900">
                        {detailData.commission_rate}%
                      </span>
                    </div>
                    <div>
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.defaultMonthlyLabel}
                      </span>
                      <span className="mt-0.5 block font-mono font-bold text-slate-900">
                        {formatVnd(detailData.monthly_fee)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.freeUntilLabel}
                      </span>
                      <span className="mt-0.5 block font-mono font-bold text-slate-900">
                        {toDateInput(detailData.free_until) || "—"}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-3 border-t border-slate-200 pt-4 text-xs sm:grid-cols-2">
                    <div>
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.fieldPhone}
                      </span>
                      <span className="mt-0.5 block font-mono text-slate-900">
                        {detailData.phone || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.fieldProvince}
                      </span>
                      <span className="mt-0.5 block text-slate-900">
                        {detailData.province || "—"}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.fieldAddress}
                      </span>
                      <span className="mt-0.5 block text-slate-900">
                        {detailData.address || "—"}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="block font-semibold text-slate-500">
                        {dict.sellers.colBank}
                      </span>
                      <span className="mt-0.5 block font-mono text-slate-900">
                        {formatBankSummary(detailData)}
                      </span>
                    </div>
                    <SellerVerificationPanel sellerId={detailData.id} />
                    {detailData.description && (
                      <div className="sm:col-span-2">
                        <span className="block font-semibold text-slate-500">
                          {dict.sellers.fieldDesc}
                        </span>
                        <span className="mt-0.5 block whitespace-pre-wrap text-slate-700">
                          {detailData.description}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setDetailTargetId(null)}
                className="inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
              >
                {dict.sellers.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editTargetId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h2 className="text-sm font-black text-slate-900">
                {dict.sellers.editTitle}
              </h2>
              <button
                type="button"
                disabled={editSaving}
                onClick={() => {
                  setEditTargetId(null);
                  setEditForm(null);
                }}
                aria-label={dict.sellers.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[72vh] overflow-y-auto p-5">
              {editLoading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
                  <span className="text-xs font-semibold">{dict.sellers.loading}</span>
                </div>
              ) : editError || !editForm ? (
                <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                  <AlertCircle className="h-6 w-6 text-rose-500" />
                  <p className="text-xs font-semibold text-slate-700">
                    {editError ?? dict.sellers.error}
                  </p>
                  <button
                    type="button"
                    onClick={() => void openEditModal(editTargetId)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{dict.sellers.retry}</span>
                  </button>
                </div>
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldShopName}
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.shop_name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, shop_name: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldPhone}
                    </label>
                    <input
                      type="text"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldProvince}
                    </label>
                    <input
                      type="text"
                      value={editForm.province}
                      onChange={(e) =>
                        setEditForm({ ...editForm, province: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldAddress}
                    </label>
                    <input
                      type="text"
                      value={editForm.address}
                      onChange={(e) =>
                        setEditForm({ ...editForm, address: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldDesc}
                    </label>
                    <textarea
                      rows={2}
                      value={editForm.description}
                      onChange={(e) =>
                        setEditForm({ ...editForm, description: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 p-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldBankCode}
                    </label>
                    <input
                      type="text"
                      value={editForm.bank_code}
                      onChange={(e) =>
                        setEditForm({ ...editForm, bank_code: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldBankName}
                    </label>
                    <input
                      type="text"
                      value={editForm.bank_name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, bank_name: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldBankAccNo}
                    </label>
                    <input
                      type="text"
                      value={editForm.bank_account_number}
                      onChange={(e) =>
                        setEditForm({ ...editForm, bank_account_number: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.fieldBankAccName}
                    </label>
                    <input
                      type="text"
                      value={editForm.bank_account_name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, bank_account_name: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>

                  <div className="flex items-center gap-2 sm:col-span-2 pt-1">
                    <input
                      id="edit-supports-cod"
                      type="checkbox"
                      checked={editForm.supports_cod}
                      onChange={(e) =>
                        setEditForm({ ...editForm, supports_cod: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                    />
                    <label
                      htmlFor="edit-supports-cod"
                      className="text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {dict.sellers.fieldSupportsCod}
                    </label>
                  </div>

                  <div className="space-y-1 sm:col-span-2 border-t border-slate-200 pt-3">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.feeModeLabel}
                    </label>
                    <select
                      value={editForm.fee_mode}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          fee_mode: e.target.value as SellerFeeMode,
                        })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    >
                      {editFeeModes.map((mode) => (
                        <option key={mode.value} value={mode.value}>
                          {mode.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.colCommission}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.1}
                      value={editForm.commission_rate}
                      onChange={(e) =>
                        setEditForm({ ...editForm, commission_rate: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.defaultMonthlyLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={editForm.monthly_fee}
                      onChange={(e) =>
                        setEditForm({ ...editForm, monthly_fee: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700">
                      {dict.sellers.freeUntilLabel}
                    </label>
                    <input
                      type="date"
                      value={editForm.free_until}
                      onChange={(e) =>
                        setEditForm({ ...editForm, free_until: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                disabled={editSaving}
                onClick={() => {
                  setEditTargetId(null);
                  setEditForm(null);
                }}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {dict.sellers.cancel}
              </button>
              <button
                type="submit"
                disabled={editSaving || editLoading || !editForm}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {editSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{dict.sellers.saveChanges}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h2 className="text-sm font-black text-slate-900">
                {dict.sellers.deleteBtn}
              </h2>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeleteTarget(null)}
                aria-label={dict.sellers.close}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 p-5 text-xs text-slate-700">
              <p className="font-bold text-slate-900">
                {deleteTarget.shop_name}{" "}
                <span className="font-mono font-normal text-slate-500">
                  ({deleteTarget.code})
                </span>
              </p>
              <p>{dict.sellers.confirmDelete}</p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {dict.sellers.cancel}
              </button>
              <button
                type="button"
                disabled={deleteLoading}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {deleteLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{dict.sellers.deleteBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
