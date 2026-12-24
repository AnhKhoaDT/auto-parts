"use client";

import { formatDate } from "@/lib/formatDate";
import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Search,
  Loader2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ChevronRight,
  User,
  Car,
} from "lucide-react";
import { adminWarrantyApi, AdminWarrantyClaim, AdminWarrantyRecord, AdminClaimHistory } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import type { getDictionary } from "@/lib/i18n";
import { managingAsSeller } from "@/lib/api";

interface WarrantyClaimsManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

const STATUS_FILTERS = [
  "",
  "PENDING_APPROVAL",
  "APPROVED_WAIT_SHIP",
  "IN_TRANSIT_TO_HUB",
  "RECEIVED_INSPECTING",
  "QUOTE_PENDING",
  "REPAIRING",
  "REPLACING",
  "SHIPPING_BACK",
  "COMPLETED",
  "REJECTED",
] as const;

const WARRANTY_STATUS_FILTERS = ["", "PENDING_ACTIVATION", "ACTIVE", "EXPIRED", "VOIDED"] as const;


const statusColor = (s: string) => {
  if (s === "ACTIVE") return "bg-emerald-50 text-emerald-700";
  if (s === "EXPIRED") return "bg-rose-50 text-rose-700";
  if (s === "VOIDED") return "bg-slate-100 text-slate-500";
  return "bg-amber-50 text-amber-700";
};

export default function WarrantyClaimsManager({ dict }: WarrantyClaimsManagerProps) {
  const rma = dict.rma;
  const claimStatusLabel = (s: string) => (rma.claimStatus as Record<string, string>)[s] ?? s;
  const warrantyLabel = (s: string) => (rma.warrantyStatus as Record<string, string>)[s] ?? s;
  const defectLabel = (g: string) => (rma.defectGroup as Record<string, string>)[g] ?? g;
  const [subTab, setSubTab] = useState<"claims" | "warranties">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("warranty_manager_tab");
      if (saved === "warranties" || saved === "claims") return saved;
    }
    return "claims";
  });
  const [claims, setClaims] = useState<AdminWarrantyClaim[]>([]);
  const [warranties, setWarranties] = useState<AdminWarrantyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [warrantyStatusFilter, setWarrantyStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AdminWarrantyClaim | null>(null);
  const [selectedWarranty, setSelectedWarranty] = useState<AdminWarrantyRecord | null>(null);

  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteNote, setQuoteNote] = useState("");
  const [replacementSerial, setReplacementSerial] = useState("");
  const [outboundTracking, setOutboundTracking] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [claimHistory, setClaimHistory] = useState<AdminClaimHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [warrantyFeedback, setWarrantyFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pendingStatus, setPendingStatus] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadClaims = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await adminWarrantyApi.listClaims({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      });
      const list = res.claims || [];
      setClaims(list);
      if (selected) {
        const refreshed = list.find((c) => c.id === selected.id) || list[0] || null;
        if (refreshed) selectClaim(refreshed);
      } else if (list.length > 0) {
        selectClaim(list[0]);
      }
    } catch {
      setClaims([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const loadWarranties = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await adminWarrantyApi.listWarranties({
        status: warrantyStatusFilter || undefined,
        search: search.trim() || undefined,
      });
      const list = res.warranties || [];
      setWarranties(list);
      if (selectedWarranty) {
        const refreshed = list.find((w) => w.id === selectedWarranty.id) || null;
        setSelectedWarranty(refreshed);
      }
    } catch {
      setWarranties([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === "claims") {
      loadClaims();
    } else {
      loadWarranties();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, warrantyStatusFilter, subTab]);

  // Listen for real-time RMA updates from customer actions (via admin SSE).
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ rma_code: string; status: string }>).detail;
      if (!detail?.rma_code || subTab !== "claims") return;
      // Update claim status in list.
      setClaims((prev) =>
        prev.map((c) => (c.rma_code === detail.rma_code ? { ...c, status: detail.status } : c))
      );
      // Refresh selected claim's history if it matches.
      if (selected?.rma_code === detail.rma_code) {
        adminWarrantyApi.getClaimHistory(selected.id)
          .then((res) => setClaimHistory(res.history || []))
          .catch(() => {});
      }
      toast.info(
        rma.liveUpdate.replace("{code}", detail.rma_code).replace("{status}", claimStatusLabel(detail.status)),
      );
    };
    window.addEventListener("admin_rma_update", handler);
    return () => window.removeEventListener("admin_rma_update", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, selected]);

  const selectClaim = (c: AdminWarrantyClaim) => {
    setSelected(c);
    setQuoteAmount(c.quote_amount ? String(c.quote_amount) : "");
    setQuoteNote(c.quote_note || "");
    setReplacementSerial(c.replacement_serial || "");
    setOutboundTracking(c.outbound_tracking_code || "");
    setRejectReason(c.reject_reason || "");
    setAdminNote(c.admin_note || "");
    setClaimHistory([]);
    setHistoryLoading(true);
    adminWarrantyApi.getClaimHistory(c.id)
      .then((res) => setClaimHistory(res.history || []))
      .catch(() => setClaimHistory([]))
      .finally(() => setHistoryLoading(false));
  };

  const selectWarranty = (w: AdminWarrantyRecord) => {
    setSelectedWarranty(w);
    setPendingStatus(w.status);
    setWarrantyFeedback(null);
    setConfirmDelete(false);
  };

  const transition = async (nextStatus: string, resolutionType?: string) => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const res = await adminWarrantyApi.updateClaimStatus(selected.id, {
        status: nextStatus,
        ...(quoteAmount.trim() ? { quote_amount: Number(quoteAmount) } : {}),
        quote_note: quoteNote.trim(),
        ...(resolutionType ? { resolution_type: resolutionType } : {}),
        replacement_serial: replacementSerial.trim(),
        outbound_tracking_code: outboundTracking.trim(),
        reject_reason: rejectReason.trim(),
        admin_note: adminNote.trim(),
      });
      setClaims((prev) => prev.map((c) => (c.id === res.claim.id ? res.claim : c)));
      selectClaim(res.claim);
      toast.success(rma.updateSuccess);    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : rma.updateError);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateWarrantyStatus = async () => {
    if (!selectedWarranty || busy || !pendingStatus) return;
    if (managingAsSeller()) return void toast.info(dict.shopProfile.sharedEntry);
    setBusy(true);
    setWarrantyFeedback(null);
    try {
      const res = await adminWarrantyApi.updateWarrantyStatus(selectedWarranty.id, pendingStatus);
      const updated = { ...selectedWarranty, status: res.warranty.status };
      setWarranties((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setSelectedWarranty(updated);
      setWarrantyFeedback({ type: "ok", text: rma.statusUpdateSuccess });
    } catch (err: unknown) {
      setWarrantyFeedback({
        type: "err",
        text: err instanceof Error ? err.message : rma.statusUpdateError,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWarranty = async () => {
    if (!selectedWarranty || busy) return;
    if (managingAsSeller()) return void toast.info(dict.shopProfile.sharedEntry);
    setBusy(true);
    setWarrantyFeedback(null);
    try {
      await adminWarrantyApi.deleteWarranty(selectedWarranty.id);
      setWarranties((prev) => prev.filter((w) => w.id !== selectedWarranty.id));
      setSelectedWarranty(null);
      setConfirmDelete(false);
      setWarrantyFeedback({ type: "ok", text: rma.deleteSuccess });
    } catch (err: unknown) {
      setWarrantyFeedback({
        type: "err",
        text: err instanceof Error ? err.message : rma.deleteError,
      });
    } finally {
      setBusy(false);
    }
  };

  const formatVnd = (n: number) => `${new Intl.NumberFormat("vi-VN").format(n)}đ`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-sky-700" />
            <span>{rma.title}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{rma.subtitle}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (subTab === "claims") loadClaims();
            else loadWarranties();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={rma.searchPlaceholder}
              className="pl-9 pr-3 min-h-[40px] w-64 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => { setSubTab("claims"); localStorage.setItem("warranty_manager_tab", "claims"); }}
          className={`shrink-0 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            subTab === "claims"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          {rma.tabClaims}
        </button>
        <button
          type="button"
          onClick={() => { setSubTab("warranties"); localStorage.setItem("warranty_manager_tab", "warranties"); }}
          className={`shrink-0 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            subTab === "warranties"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          {rma.tabWarranties}
        </button>
      </div>

      {subTab === "warranties" ? (
        <div className="space-y-4">
          {/* Status filters */}
          <div className="flex flex-wrap gap-1.5">
            {WARRANTY_STATUS_FILTERS.map((st) => (
              <button
                key={st || "ALL"}
                type="button"
                onClick={() => setWarrantyStatusFilter(st)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                  warrantyStatusFilter === st
                    ? "bg-sky-700 text-white border-sky-700"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {st ? rma.warrantyStatus[st] : rma.filterAll}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: warranty list */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
              {loading ? (
                <div className="p-10 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-sky-700 mx-auto" />
                </div>
              ) : warranties.length === 0 ? (
                loadFailed ? (
                    <div className="p-10 text-center text-xs text-rose-700 space-y-3">
                      <p>{rma.loadError}</p>
                      <button
                        type="button"
                        onClick={() => loadWarranties()}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                      >
                        {rma.retry}
                      </button>
                    </div>
                  ) : <div className="p-10 text-center text-xs text-slate-500">{rma.warrantiesEmpty}</div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
                  {warranties.map((w) => {
                    const isSelected = selectedWarranty?.id === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => selectWarranty(w)}
                        className={`w-full text-left p-4 transition cursor-pointer flex items-start justify-between gap-2 ${
                          isSelected ? "bg-sky-50/80" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-sky-700 break-words">
                            {w.warranty_code}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 mt-0.5 break-words">
                            {w.part_name}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                            <User className="h-3 w-3 shrink-0" />
                            <span className="break-words">{w.customer_name || w.customer_email || "—"}</span>
                          </div>
                          {w.license_plate && (
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <Car className="h-3 w-3 shrink-0" />
                              <span>{w.license_plate}</span>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusColor(w.status)}`}>
                            {warrantyLabel(w.status)}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: detail panel */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              {!selectedWarranty ? (
                <p className="text-xs text-slate-500 text-center py-12">{rma.selectPrompt}</p>
              ) : (
                <>
                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <span className="font-mono text-xs font-bold text-sky-700">
                        {selectedWarranty.warranty_code}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5">
                        {selectedWarranty.part_name}
                      </h3>
                      {selectedWarranty.oem_number && (
                        <p className="text-xs text-slate-400 font-mono">{selectedWarranty.oem_number}</p>
                      )}
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                      selectedWarranty.status === "ACTIVE"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : selectedWarranty.status === "EXPIRED"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : selectedWarranty.status === "VOIDED"
                        ? "bg-slate-100 text-slate-500 border-slate-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}>
                      {warrantyLabel(selectedWarranty.status)}
                    </span>
                  </div>

                  {warrantyFeedback && (
                    <div className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
                      warrantyFeedback.type === "ok"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-rose-50 border-rose-200 text-rose-900"
                    }`}>
                      {warrantyFeedback.type === "ok"
                        ? <CheckCircle2 className="h-4 w-4 shrink-0" />
                        : <AlertCircle className="h-4 w-4 shrink-0" />}
                      <span>{warrantyFeedback.text}</span>
                    </div>
                  )}

                  {/* Info grid */}
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
                    <div>
                      <dt className="text-slate-500 font-medium">{rma.labelCustomer}</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {selectedWarranty.customer_name || "—"}
                      </dd>
                      {selectedWarranty.customer_email && (
                        <dd className="text-slate-500 font-mono text-[11px]">{selectedWarranty.customer_email}</dd>
                      )}
                      {selectedWarranty.customer_phone && (
                        <dd className="text-slate-500 text-[11px]">{selectedWarranty.customer_phone}</dd>
                      )}
                    </div>
                    <div>
                      <dt className="text-slate-500 font-medium">{rma.labelOrder}</dt>
                      <dd className="font-mono font-semibold text-slate-900 mt-0.5">#{selectedWarranty.order_code}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-medium">{rma.labelPeriod}</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{selectedWarranty.warranty_months} {rma.monthsUnit}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-medium">{rma.labelExpiry}</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {selectedWarranty.expires_at
                          ? formatDate(selectedWarranty.expires_at)
                          : "—"}
                      </dd>
                    </div>
                    {selectedWarranty.activated_at && (
                      <div>
                        <dt className="text-slate-500 font-medium">{rma.labelActivated}</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">
                          {formatDate(selectedWarranty.activated_at)}
                        </dd>
                      </div>
                    )}
                    {selectedWarranty.vehicle_model && (
                      <div>
                        <dt className="text-slate-500 font-medium">{rma.labelVehicle}</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">{selectedWarranty.vehicle_model}</dd>
                      </div>
                    )}
                    {selectedWarranty.license_plate && (
                      <div>
                        <dt className="text-slate-500 font-medium">{rma.labelPlate}</dt>
                        <dd className="font-mono font-semibold text-slate-900 mt-0.5">{selectedWarranty.license_plate}</dd>
                      </div>
                    )}
                    {selectedWarranty.vin && (
                      <div>
                        <dt className="text-slate-500 font-medium">{rma.labelVin}</dt>
                        <dd className="font-mono font-semibold text-slate-900 mt-0.5">{selectedWarranty.vin}</dd>
                      </div>
                    )}
                    {selectedWarranty.odometer_km && (
                      <div>
                        <dt className="text-slate-500 font-medium">{rma.labelOdometer}</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">{selectedWarranty.odometer_km} km</dd>
                      </div>
                    )}
                    {selectedWarranty.installed_garage && (
                      <div className="col-span-2">
                        <dt className="text-slate-500 font-medium">{rma.labelGarage}</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">{selectedWarranty.installed_garage}</dd>
                      </div>
                    )}
                  </dl>

                  {/* Status update */}
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <p className="text-xs font-semibold text-slate-700">{rma.btnUpdateStatus}</p>
                    <div className="flex flex-wrap gap-2">
                      {["PENDING_ACTIVATION", "ACTIVE", "EXPIRED", "VOIDED"].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setPendingStatus(s)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            pendingStatus === s
                              ? "bg-sky-700 text-white border-sky-700"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {warrantyLabel(s)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={busy || pendingStatus === selectedWarranty.status}
                      onClick={handleUpdateWarrantyStatus}
                      className="min-h-[36px] px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnUpdateStatus}
                    </button>
                  </div>

                  {/* Delete */}
                  <div className="pt-4 border-t border-slate-100">
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {rma.btnDelete}
                      </button>
                    ) : (
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-slate-700">{rma.deleteConfirm}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleDeleteWarranty}
                          className="min-h-[32px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          {rma.btnDelete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="min-h-[32px] px-3 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                        >
                          {dict.modal.cancel}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* Status Filter Bar */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_FILTERS.map((st) => (
          <button
            key={st || "ALL"}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
              statusFilter === st
                ? "bg-sky-700 text-white border-sky-700"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {st ? claimStatusLabel(st) : rma.filterAll}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Claims List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-sky-700 mx-auto" />
            </div>
          ) : claims.length === 0 ? (
            loadFailed ? (
                    <div className="p-10 text-center text-xs text-rose-700 space-y-3">
                      <p>{rma.loadError}</p>
                      <button
                        type="button"
                        onClick={() => loadClaims()}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                      >
                        {rma.retry}
                      </button>
                    </div>
                  ) : <div className="p-10 text-center text-xs text-slate-500">{rma.empty}</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {claims.map((c) => {
                const isSelected = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectClaim(c)}
                    className={`w-full text-left p-4 transition cursor-pointer ${
                      isSelected ? "bg-sky-50/80" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="font-mono text-xs font-bold text-sky-700 break-all">
                        {c.rma_code}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {claimStatusLabel(c.status)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-1 line-clamp-2 whitespace-normal break-words" title={c.part_name || c.warranty_code}>
                      {c.part_name || c.warranty_code}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono whitespace-normal break-all">
                      {c.warranty_code} {c.license_plate ? `• ${c.license_plate}` : ""}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Detail & State Machine Actions */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          {!selected ? (
            <p className="text-xs text-slate-500 text-center py-12">{rma.selectPrompt}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <span className="font-mono text-xs font-bold text-sky-700">
                    {selected.rma_code}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    {selected.part_name}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {selected.warranty_code} • #{selected.order_code} • {selected.license_plate}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                  {claimStatusLabel(selected.status)}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-700">{defectLabel(selected.defect_group)}</div>
                <p className="text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100 leading-relaxed">
                  {selected.description}
                </p>
                {selected.inbound_tracking_code && (
                  <p className="text-slate-600">
                    {rma.inboundTracking}:{" "}
                    <strong className="font-mono text-slate-900">
                      {selected.inbound_tracking_code}
                    </strong>
                  </p>
                )}
                {selected.quote_amount > 0 && (
                  <p className="text-slate-600">
                    {rma.quoteAmount}:{" "}
                    <strong className="font-mono text-amber-800">
                      {formatVnd(selected.quote_amount)}
                    </strong>
                  </p>
                )}
              </div>

              {selected.media_urls?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">{rma.proofMedia}</div>
                  <div className="flex flex-wrap gap-2">
                    {selected.media_urls.map((url, idx) => {
                      const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(url);
                      return (
                        <a
                          key={url + idx}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="relative group block w-20 h-20 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0"
                          title={`Media #${idx + 1}`}
                        >
                          {isVideo ? (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-slate-500">
                              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M8 5v14l11-7z"/>
                              </svg>
                              <span className="text-[10px] font-semibold">Video</span>
                            </div>
                          ) : (
                            <img
                              src={url}
                              alt={`Media #${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition flex items-center justify-center">
                            <ExternalLink className="h-4 w-4 text-white opacity-0 group-hover:opacity-100 transition" />
                          </div>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Technician / Operations Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {rma.quoteAmount}
                  </label>
                  <input
                    type="number"
                    value={quoteAmount}
                    onChange={(e) => setQuoteAmount(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {rma.quoteNote}
                  </label>
                  <input
                    type="text"
                    value={quoteNote}
                    onChange={(e) => setQuoteNote(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {rma.replacementSerial}
                  </label>
                  <input
                    type="text"
                    value={replacementSerial}
                    onChange={(e) => setReplacementSerial(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {rma.outboundTracking}
                  </label>
                  <input
                    type="text"
                    value={outboundTracking}
                    onChange={(e) => setOutboundTracking(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {rma.rejectReason}
                  </label>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {rma.adminNote}
                  </label>
                  <input
                    type="text"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              {/* State Machine Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-2">
                {selected.status === "PENDING_APPROVAL" && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("APPROVED_WAIT_SHIP")}
                      className="min-h-[40px] px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnApprove}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("REJECTED", "REJECTED")}
                      className="min-h-[40px] px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnReject}
                    </button>
                  </>
                )}

                {(selected.status === "APPROVED_WAIT_SHIP" ||
                  selected.status === "IN_TRANSIT_TO_HUB") && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => transition("RECEIVED_INSPECTING")}
                    className="min-h-[40px] px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {rma.btnReceive}
                  </button>
                )}

                {selected.status === "RECEIVED_INSPECTING" && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("REPAIRING", "REPAIR")}
                      className="min-h-[40px] px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnRepair}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("REPLACING", "REPLACE")}
                      className="min-h-[40px] px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnReplace}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("QUOTE_PENDING", "OUT_OF_WARRANTY")}
                      className="min-h-[40px] px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnSendQuote}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("REJECTED", "REJECTED")}
                      className="min-h-[40px] px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnReject}
                    </button>
                  </>
                )}

                {(selected.status === "REPAIRING" || selected.status === "REPLACING") && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("SHIPPING_BACK")}
                      className="min-h-[40px] px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnShipBack}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => transition("COMPLETED")}
                      className="min-h-[40px] px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {rma.btnComplete}
                    </button>
                  </>
                )}

                {selected.status === "SHIPPING_BACK" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => transition("COMPLETED")}
                    className="min-h-[40px] px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {rma.btnComplete}
                  </button>
                )}
              </div>

              {/* History timeline */}
              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700 mb-3">{rma.historyTitle}</p>
                {historyLoading ? (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{rma.historyLoading}</span>
                  </div>
                ) : claimHistory.length === 0 ? (
                  <p className="text-xs text-slate-400">{rma.historyEmpty}</p>
                ) : (
                  <div className="pl-3 border-l-2 border-slate-200 space-y-3">
                    {claimHistory.map((h) => {
                      const actorLabel = h.actor === "USER" ? rma.actorUser : h.actor === "ADMIN" ? rma.actorAdmin : rma.actorSystem;
                      const dotColor = h.actor === "ADMIN" ? "border-sky-500" : h.actor === "USER" ? "border-emerald-500" : "border-slate-300";
                      return (
                        <div key={h.id} className="relative">
                          <div className={`absolute -left-[17px] top-1 w-3 h-3 rounded-full border-2 bg-white ${dotColor}`} />
                          <div className="text-[11px] text-slate-400">
                            {new Date(h.created_at).toLocaleString("vi-VN")}
                            {" · "}
                            <span className="font-medium text-slate-500">{actorLabel}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-800 mt-0.5">{claimStatusLabel(h.status)}</div>
                          {h.note && <div className="text-xs text-slate-500 mt-0.5">{h.note}</div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
