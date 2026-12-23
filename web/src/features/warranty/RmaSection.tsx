"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wrench,
  Upload,
  Loader2,
  Truck,
  AlertCircle,
  X,
  FileWarning,
} from "lucide-react";
import { warrantyApi, WarrantyClaim, WarrantyRecord, ClaimHistory } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";

interface RmaSectionProps {
  user: { id: string } | null;
  activeRecord: WarrantyRecord | null;
  wp: Record<string, string>;
}

const RMA_STEPS = [
  "PENDING_APPROVAL",
  "APPROVED_WAIT_SHIP",
  "IN_TRANSIT_TO_HUB",
  "RECEIVED_INSPECTING",
  "REPAIRING",
  "SHIPPING_BACK",
  "COMPLETED",
] as const;

export default function RmaSection({ user, activeRecord, wp }: RmaSectionProps) {
  const [claims, setClaims] = useState<WarrantyClaim[]>([]);
  const [loadingClaims, setLoadingClaims] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [claimQuantity, setClaimQuantity] = useState(1);
  const [defectGroup, setDefectGroup] = useState("MANUFACTURING_DEFECT");
  const [description, setDescription] = useState("");
  const [returnMethod, setReturnMethod] = useState("SELF_SHIP");
  const [vehicleModel, setVehicleModel] = useState("");
  const [licensePlate, setLicensePlate] = useState("");
  const [vin, setVin] = useState("");
  const [odometerKm, setOdometerKm] = useState("");
  const [installedGarage, setInstalledGarage] = useState("");
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [busyRma, setBusyRma] = useState<string | null>(null);

  // Resubmit state (per rmaCode)
  const [resubmitOpen, setResubmitOpen] = useState<string | null>(null);
  const [resubDesc, setResubDesc] = useState("");
  const [resubDefect, setResubDefect] = useState("MANUFACTURING_DEFECT");
  const [resubReturn, setResubReturn] = useState("SELF_SHIP");
  const [resubVehicle, setResubVehicle] = useState("");
  const [resubPlate, setResubPlate] = useState("");
  const [resubVin, setResubVin] = useState("");
  const [resubOdo, setResubOdo] = useState("");
  const [resubGarage, setResubGarage] = useState("");
  const [resubMedia, setResubMedia] = useState<string[]>([]);
  const [resubUploading, setResubUploading] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const [resubError, setResubError] = useState<string | null>(null);

  // History state (per claimID)
  const [historyOpen, setHistoryOpen] = useState<string | null>(null);
  const [historyMap, setHistoryMap] = useState<Record<string, ClaimHistory[]>>({});

  const loadClaims = async () => {
    if (!user) {
      setClaims([]);
      return;
    }
    setLoadingClaims(true);
    try {
      const res = await warrantyApi.getMyClaims();
      setClaims(res.claims || []);
    } catch {
      setClaims([]);
    } finally {
      setLoadingClaims(false);
    }
  };

  // Refetch history for a specific claim and update state.
  const refreshHistory = async (c: WarrantyClaim) => {
    try {
      const res = await warrantyApi.getClaimHistory(c.rma_code);
      setHistoryMap((prev) => ({ ...prev, [c.id]: res.history || [] }));
    } catch { /* ignore */ }
  };

  useEffect(() => {
    loadClaims();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      PENDING_APPROVAL: wp.rmaStatusPendingApproval,
      APPROVED_WAIT_SHIP: wp.rmaStatusApprovedWaitShip,
      IN_TRANSIT_TO_HUB: wp.rmaStatusInTransit,
      RECEIVED_INSPECTING: wp.rmaStatusInspecting,
      QUOTE_PENDING: wp.rmaStatusQuotePending,
      REPAIRING: wp.rmaStatusRepairing,
      REPLACING: wp.rmaStatusReplacing,
      SHIPPING_BACK: wp.rmaStatusShippingBack,
      COMPLETED: wp.rmaStatusCompleted,
      REJECTED: wp.rmaStatusRejected,
      CANCELLED: wp.rmaStatusCancelled,
    };
    return map[status] || status;
  };

  // Listen for real-time RMA updates pushed from admin via SSE.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ rma_code: string; status: string; note: string }>).detail;
      if (!detail?.rma_code) return;
      setClaims((prev) =>
        prev.map((c) =>
          c.rma_code === detail.rma_code ? { ...c, status: detail.status as WarrantyClaim["status"] } : c
        )
      );
      // Refetch history for the updated claim.
      setClaims((prev) => {
        const updated = prev.find((c) => c.rma_code === detail.rma_code);
        if (updated) refreshHistory(updated);
        return prev;
      });
      toast.info(`RMA ${detail.rma_code}: ${statusLabel(detail.status)}${detail.note ? `. ${detail.note}` : ""}`);
    };
    window.addEventListener("rma_update", handler);
    return () => window.removeEventListener("rma_update", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setShowForm(false);
    setFormError(null);
    setClaimQuantity(1);
    setVehicleModel(activeRecord?.vehicle_model || "");
    setLicensePlate(activeRecord?.license_plate || "");
    setVin(activeRecord?.vin || "");
    setOdometerKm(activeRecord?.odometer_km || "");
    setInstalledGarage(activeRecord?.installed_garage || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRecord?.warranty_code]);

  const stepIndex = (status: string) => {
    if (status === "QUOTE_PENDING" || status === "REPLACING") return 4;
    const idx = RMA_STEPS.indexOf(status as (typeof RMA_STEPS)[number]);
    return idx >= 0 ? idx : 0;
  };

  const openClaimForActive = activeRecord
    ? claims.find(
        (c) =>
          c.warranty_code === activeRecord.warranty_code &&
          !["COMPLETED", "REJECTED", "CANCELLED"].includes(c.status)
      )
    : undefined;

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setFormError(null);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const res = await warrantyApi.uploadProof(file);
        if (res.url) uploaded.push(res.url);
      }
      setMediaUrls((prev) => [...prev, ...uploaded]);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : wp.rmaSubmitError);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord || submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await warrantyApi.createClaim(activeRecord.warranty_code, {
        claim_quantity: claimQuantity,
        defect_group: defectGroup,
        description: description.trim(),
        media_urls: mediaUrls,
        return_method: returnMethod,
        vehicle_model: vehicleModel.trim(),
        license_plate: licensePlate.trim(),
        vin: vin.trim(),
        odometer_km: odometerKm.trim(),
        installed_garage: installedGarage.trim(),
      });
      setClaims((prev) => [res.claim, ...prev]);
      setShowForm(false);
      setDescription("");
      setMediaUrls([]);
      toast.success(wp.rmaSubmitSuccess);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : wp.rmaSubmitError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendTracking = async (rmaCode: string) => {
    const code = (trackingDrafts[rmaCode] || "").trim();
    if (!code || busyRma) return;
    setBusyRma(rmaCode);
    try {
      const res = await warrantyApi.submitInboundTracking(rmaCode, code);
      setClaims((prev) => prev.map((c) => (c.rma_code === rmaCode ? res.claim : c)));
      await refreshHistory(res.claim);
    } catch {
      toast.error(wp.rmaSubmitError);
    } finally {
      setBusyRma(null);
    }
  };

  const handleQuoteDecision = async (rmaCode: string, accept: boolean) => {
    if (busyRma) return;
    setBusyRma(rmaCode);
    try {
      const res = await warrantyApi.submitQuoteDecision(rmaCode, accept);
      setClaims((prev) => prev.map((c) => (c.rma_code === rmaCode ? res.claim : c)));
      await refreshHistory(res.claim);
    } catch {
      toast.error(wp.rmaSubmitError);
    } finally {
      setBusyRma(null);
    }
  };

  const openResubmit = (c: WarrantyClaim) => {
    setResubmitOpen(c.rma_code);
    setResubDesc(c.description);
    setResubDefect(c.defect_group || "MANUFACTURING_DEFECT");
    setResubReturn(c.return_method || "SELF_SHIP");
    setResubVehicle(c.vehicle_model || "");
    setResubPlate(c.license_plate || "");
    setResubVin(c.vin || "");
    setResubOdo(c.odometer_km || "");
    setResubGarage(c.installed_garage || "");
    setResubMedia(c.media_urls || []);
    setResubError(null);
  };

  const handleResubmitUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setResubUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const res = await warrantyApi.uploadProof(file);
        if (res.url) uploaded.push(res.url);
      }
      setResubMedia((prev) => [...prev, ...uploaded]);
    } catch {
      /* ignore */
    } finally {
      setResubUploading(false);
    }
  };

  const handleResubmit = async (rmaCode: string) => {
    if (resubmitting) return;
    setResubmitting(true);
    setResubError(null);
    try {
      const res = await warrantyApi.resubmitClaim(rmaCode, {
        defect_group: resubDefect,
        description: resubDesc.trim(),
        media_urls: resubMedia,
        return_method: resubReturn,
        vehicle_model: resubVehicle.trim(),
        license_plate: resubPlate.trim(),
        vin: resubVin.trim(),
        odometer_km: resubOdo.trim(),
        installed_garage: resubGarage.trim(),
      });
      setClaims((prev) => prev.map((c) => (c.rma_code === rmaCode ? res.claim : c)));
      await refreshHistory(res.claim);
      setResubmitOpen(null);
      toast.success(wp.rmaResubmitSuccess);
    } catch (err: unknown) {
      setResubError(err instanceof Error ? err.message : wp.rmaResubmitError);
    } finally {
      setResubmitting(false);
    }
  };

  const toggleHistory = async (c: WarrantyClaim) => {
    if (historyOpen === c.rma_code) {
      setHistoryOpen(null);
      return;
    }
    setHistoryOpen(c.rma_code);
    if (!historyMap[c.id]) {
      try {
        const res = await warrantyApi.getClaimHistory(c.rma_code);
        setHistoryMap((prev) => ({ ...prev, [c.id]: res.history || [] }));
      } catch {
        setHistoryMap((prev) => ({ ...prev, [c.id]: [] }));
      }
    }
  };

  const formatVnd = (amount: number) =>
    `${new Intl.NumberFormat("vi-VN").format(amount)}đ`;

  return (
    <div className="space-y-6">
      {/* RMA Trigger / Form for Active Warranty */}
      {activeRecord?.status === "ACTIVE" && (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Wrench className="h-5 w-5 text-sky-700 shrink-0" />
              <h3 className="text-base font-semibold text-[var(--foreground)]">
                {wp.rmaSectionTitle}
              </h3>
            </div>
            {user && !openClaimForActive && (
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="min-h-[44px] px-4 rounded-[var(--radius-field)] bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition cursor-pointer"
              >
                {wp.rmaOpenBtn}
              </button>
            )}
          </div>

          {!user && (
            <div className="p-3.5 rounded-[var(--radius-field)] bg-slate-50 border border-[var(--border)] text-xs text-slate-600 flex items-center justify-between gap-3">
              <span>{wp.rmaLoginRequired}</span>
              <Link
                href="/dang-nhap"
                className="shrink-0 font-semibold text-sky-700 hover:underline"
              >
                {wp.rmaOpenBtn}
              </Link>
            </div>
          )}

          {openClaimForActive && (
            <div className="p-3.5 rounded-[var(--radius-field)] bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                {wp.rmaAlreadyOpen}{" "}
                <strong className="font-mono">{openClaimForActive.rma_code}</strong>
              </span>
              <span className="font-semibold">{statusLabel(openClaimForActive.status)}</span>
            </div>
          )}

          {showForm && user && !openClaimForActive && (
            <form onSubmit={handleSubmitClaim} className="space-y-4 pt-2 border-t border-[var(--border)]">
              {formError && (
                <div className="p-3 rounded-[var(--radius-field)] bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(activeRecord.quantity || 1) > 1 && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {wp.rmaClaimQuantity} ({wp.rmaPurchasedQty}: {activeRecord.quantity}) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={activeRecord.quantity}
                      required
                      value={claimQuantity}
                      onChange={(e) =>
                        setClaimQuantity(
                          Math.min(activeRecord.quantity, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="w-full sm:w-48 min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm font-mono tabular-nums"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {wp.rmaDefectGroup}
                  </label>
                  <select
                    value={defectGroup}
                    onChange={(e) => setDefectGroup(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm"
                  >
                    <option value="MANUFACTURING_DEFECT">{wp.rmaDefectManufacturing}</option>
                    <option value="NO_POWER_OR_SIGNAL">{wp.rmaDefectNoPower}</option>
                    <option value="LEAKAGE_OR_PRESSURE">{wp.rmaDefectLeakage}</option>
                    <option value="FITMENT_ISSUE">{wp.rmaDefectFitment}</option>
                    <option value="OTHER">{wp.rmaDefectOther}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {wp.rmaReturnMethod}
                  </label>
                  <select
                    value={returnMethod}
                    onChange={(e) => setReturnMethod(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm"
                  >
                    <option value="SELF_SHIP">{wp.rmaMethodSelfShip}</option>
                    <option value="STORE_DROP_OFF">{wp.rmaMethodStoreDrop}</option>
                    <option value="PICKUP_REQUEST">{wp.rmaMethodPickup}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {wp.rmaDescription} *
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={wp.rmaDescriptionPlaceholder}
                  className="w-full p-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm"
                />
              </div>

              <div className="pt-2 border-t border-[var(--border)] space-y-3">
                <p className="text-xs font-semibold text-slate-800">{wp.rmaVehicleInfoTitle}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {wp.inputLicensePlate} *
                    </label>
                    <input
                      type="text"
                      required
                      value={licensePlate}
                      onChange={(e) => setLicensePlate(e.target.value)}
                      placeholder={wp.inputLicensePlatePlaceholder}
                      className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {wp.vehicleModelLabel}
                    </label>
                    <input
                      type="text"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder={wp.vehicleModelPlaceholder}
                      className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {wp.vin}
                    </label>
                    <input
                      type="text"
                      value={vin}
                      onChange={(e) => setVin(e.target.value)}
                      placeholder={wp.vinPlaceholder}
                      className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {wp.inputOdometer}
                    </label>
                    <input
                      type="text"
                      value={odometerKm}
                      onChange={(e) => setOdometerKm(e.target.value)}
                      placeholder={wp.inputOdometerPlaceholder}
                      className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {wp.inputGarage}
                    </label>
                    <input
                      type="text"
                      value={installedGarage}
                      onChange={(e) => setInstalledGarage(e.target.value)}
                      placeholder={wp.inputGaragePlaceholder}
                      className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-[var(--surface)] text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {wp.rmaProofLabel}
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="min-h-[44px] px-4 rounded-[var(--radius-field)] border border-[var(--border)] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-2 cursor-pointer transition">
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>{uploading ? wp.rmaUploading : wp.rmaUploadBtn}</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      multiple
                      disabled={uploading}
                      onChange={(e) => handleUploadFiles(e.target.files)}
                      className="hidden"
                    />
                  </label>

                  {mediaUrls.map((url, idx) => {
                    const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(url);
                    return (
                      <div key={url + idx} className="relative group w-16 h-16 rounded-[var(--radius-field)] border border-[var(--border)] overflow-hidden bg-slate-100 shrink-0">
                        {isVideo ? (
                          <a href={url} target="_blank" rel="noreferrer" className="w-full h-full flex flex-col items-center justify-center gap-0.5 text-slate-500">
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M8 5v14l11-7z"/>
                            </svg>
                            <span className="text-[9px] font-semibold">Video</span>
                          </a>
                        ) : (
                          <a href={url} target="_blank" rel="noreferrer" className="block w-full h-full">
                            <img src={url} alt={`Media ${idx + 1}`} className="w-full h-full object-cover" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 transition"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || uploading || !description.trim() || !licensePlate.trim() || mediaUrls.length === 0}
                className="min-h-[44px] px-6 rounded-[var(--radius-field)] bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? wp.rmaSubmitting : wp.rmaSubmitBtn}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Customer's RMA Claims Tracking List */}
      {user && (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden">
          <div className="p-5 border-b border-[var(--border)]">
            <h3 className="text-base font-semibold text-[var(--foreground)]">
              {wp.rmaMyClaimsTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{wp.rmaMyClaimsSubtitle}</p>
          </div>

          {loadingClaims ? (
            <div className="p-6 text-center text-xs text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-sky-700 mx-auto" />
            </div>
          ) : claims.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">{wp.rmaMyClaimsEmpty}</div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {claims.map((c) => {
                const currentIdx = stepIndex(c.status);
                const isRejected = c.status === "REJECTED" || c.status === "CANCELLED";
                return (
                  <div key={c.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-sky-700">
                            {c.rma_code}
                          </span>
                          <span className="text-xs text-slate-500">•</span>
                          <span className="font-mono text-xs text-slate-600">
                            {c.warranty_code}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[var(--foreground)] mt-0.5">
                          {c.part_name || c.warranty_code}
                          {c.claim_quantity > 1 && (
                            <span className="ml-2 text-xs font-mono text-sky-700">
                              ×{c.claim_quantity}
                            </span>
                          )}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          c.status === "COMPLETED"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : isRejected
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : c.status === "QUOTE_PENDING"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-sky-50 text-sky-800 border-sky-200"
                        }`}
                      >
                        {statusLabel(c.status)}
                      </span>
                    </div>

                    {!isRejected && (
                      <div className="grid grid-cols-7 gap-1 pt-1">
                        {RMA_STEPS.map((step, idx) => (
                          <div
                            key={step}
                            className={`h-1.5 rounded-full ${
                              idx <= currentIdx ? "bg-sky-600" : "bg-slate-200"
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    <p className="text-xs text-slate-600 leading-relaxed">{c.description}</p>

                    {c.status === "APPROVED_WAIT_SHIP" && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={trackingDrafts[c.rma_code] || ""}
                          onChange={(e) =>
                            setTrackingDrafts((prev) => ({ ...prev, [c.rma_code]: e.target.value }))
                          }
                          placeholder={wp.rmaInboundPlaceholder}
                          className="flex-1 min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] text-xs font-mono"
                        />
                        <button
                          type="button"
                          disabled={busyRma === c.rma_code || !(trackingDrafts[c.rma_code] || "").trim()}
                          onClick={() => handleSendTracking(c.rma_code)}
                          className="min-h-[44px] px-4 rounded-[var(--radius-field)] bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          <span>{wp.rmaInboundBtn}</span>
                        </button>
                      </div>
                    )}

                    {c.status === "QUOTE_PENDING" && (
                      <div className="p-3.5 rounded-[var(--radius-field)] bg-amber-50 border border-amber-200 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-amber-900">{wp.rmaQuoteTitle}</span>
                          <span className="font-mono font-bold text-sm text-amber-900 tabular-nums">
                            {formatVnd(c.quote_amount)}
                          </span>
                        </div>
                        {c.quote_note && (
                          <p className="text-xs text-amber-800">{c.quote_note}</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyRma === c.rma_code}
                            onClick={() => handleQuoteDecision(c.rma_code, true)}
                            className="min-h-[44px] px-4 rounded-[var(--radius-field)] bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            {wp.rmaQuoteApprove}
                          </button>
                          <button
                            type="button"
                            disabled={busyRma === c.rma_code}
                            onClick={() => handleQuoteDecision(c.rma_code, false)}
                            className="min-h-[44px] px-4 rounded-[var(--radius-field)] border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            {wp.rmaQuoteReject}
                          </button>
                        </div>
                      </div>
                    )}

                    {(c.inbound_tracking_code || c.outbound_tracking_code || c.replacement_serial || c.reject_reason) && (
                      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 pt-1">
                        {c.inbound_tracking_code && (
                          <span>
                            {wp.rmaInboundLabel}:{" "}
                            <strong className="font-mono text-slate-900">{c.inbound_tracking_code}</strong>
                          </span>
                        )}
                        {c.outbound_tracking_code && (
                          <span>
                            {wp.rmaOutboundLabel}:{" "}
                            <strong className="font-mono text-slate-900">{c.outbound_tracking_code}</strong>
                          </span>
                        )}
                        {c.replacement_serial && (
                          <span>
                            {wp.rmaReplacementSerial}:{" "}
                            <strong className="font-mono text-emerald-700">{c.replacement_serial}</strong>
                          </span>
                        )}
                        {c.reject_reason && (
                          <span className="text-rose-700 inline-flex items-center gap-1">
                            <FileWarning className="h-3.5 w-3.5" />
                            {wp.rmaRejectReason}: <strong>{c.reject_reason}</strong>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Resubmit section — only for REJECTED claims */}
                    {c.status === "REJECTED" && (
                      <div className="pt-3 border-t border-[var(--border)] space-y-3">
                        {resubmitOpen !== c.rma_code ? (
                          <button
                            type="button"
                            onClick={() => openResubmit(c)}
                            className="min-h-[40px] px-4 rounded-[var(--radius-field)] bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            {wp.rmaResubmitBtn}
                          </button>
                        ) : (
                          <div className="space-y-3 p-4 bg-slate-50 rounded-[var(--radius-field)] border border-[var(--border)]">
                            <p className="text-xs font-semibold text-slate-800">{wp.rmaResubmitBtn}</p>
                            {resubError && (
                              <div className="p-2.5 rounded-[var(--radius-field)] bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                                <AlertCircle className="h-4 w-4 shrink-0" />
                                <span>{resubError}</span>
                              </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">{wp.rmaDefectGroup}</label>
                                <select value={resubDefect} onChange={(e) => setResubDefect(e.target.value)} className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-white text-sm">
                                  <option value="MANUFACTURING_DEFECT">{wp.rmaDefectManufacturing}</option>
                                  <option value="NO_POWER_OR_SIGNAL">{wp.rmaDefectNoPower}</option>
                                  <option value="LEAKAGE_OR_PRESSURE">{wp.rmaDefectLeakage}</option>
                                  <option value="FITMENT_ISSUE">{wp.rmaDefectFitment}</option>
                                  <option value="OTHER">{wp.rmaDefectOther}</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">{wp.rmaReturnMethod}</label>
                                <select value={resubReturn} onChange={(e) => setResubReturn(e.target.value)} className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-white text-sm">
                                  <option value="SELF_SHIP">{wp.rmaMethodSelfShip}</option>
                                  <option value="STORE_DROP_OFF">{wp.rmaMethodStoreDrop}</option>
                                  <option value="PICKUP_REQUEST">{wp.rmaMethodPickup}</option>
                                </select>
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-semibold text-slate-700 mb-1">{wp.rmaDescription} *</label>
                                <textarea rows={3} required value={resubDesc} onChange={(e) => setResubDesc(e.target.value)} className="w-full p-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-white text-sm" />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">{wp.inputLicensePlate} *</label>
                                <input type="text" value={resubPlate} onChange={(e) => setResubPlate(e.target.value)} className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-white text-sm font-mono uppercase" />
                              </div>
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">{wp.vehicleModelLabel}</label>
                                <input type="text" value={resubVehicle} onChange={(e) => setResubVehicle(e.target.value)} className="w-full min-h-[44px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-white text-sm" />
                              </div>
                            </div>
                            {/* Media */}
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1.5">{wp.rmaProofLabel}</label>
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="min-h-[40px] px-3 rounded-[var(--radius-field)] border border-[var(--border)] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-2 cursor-pointer">
                                  {resubUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                                  <span>{resubUploading ? wp.rmaUploading : wp.rmaUploadBtn}</span>
                                  <input type="file" accept="image/*,video/*" multiple disabled={resubUploading} onChange={(e) => handleResubmitUpload(e.target.files)} className="hidden" />
                                </label>
                                {resubMedia.map((url, idx) => {
                                  const isVid = /\.(mp4|webm|mov)(\?|$)/i.test(url);
                                  return (
                                    <div key={url + idx} className="relative group w-14 h-14 rounded-[var(--radius-field)] border border-[var(--border)] overflow-hidden bg-slate-100 shrink-0">
                                      {isVid ? (
                                        <div className="w-full h-full flex items-center justify-center text-slate-500"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></div>
                                      ) : (
                                        <img src={url} alt="" className="w-full h-full object-cover" />
                                      )}
                                      <button type="button" onClick={() => setResubMedia((p) => p.filter((_, i) => i !== idx))} className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 transition"><X className="h-3 w-3" /></button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button type="button" disabled={resubmitting || resubUploading || !resubDesc.trim() || !resubPlate.trim() || resubMedia.length === 0} onClick={() => handleResubmit(c.rma_code)} className="min-h-[40px] px-4 rounded-[var(--radius-field)] bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                                {resubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                                <span>{resubmitting ? wp.rmaResubmitSubmitting : wp.rmaResubmitBtn}</span>
                              </button>
                              <button type="button" onClick={() => setResubmitOpen(null)} className="min-h-[40px] px-4 rounded-[var(--radius-field)] border border-[var(--border)] text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer">{wp.rmaCancelBtn}</button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* History timeline */}
                    <div className="pt-2">
                      <button type="button" onClick={() => toggleHistory(c)} className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer flex items-center gap-1">
                        <svg className={`h-3.5 w-3.5 transition-transform ${historyOpen === c.rma_code ? "rotate-90" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M9 18l6-6-6-6"/></svg>
                        {historyOpen === c.rma_code ? wp.rmaHistoryHide : wp.rmaHistoryToggle}
                      </button>
                      {historyOpen === c.rma_code && (
                        <div className="mt-3 pl-3 border-l-2 border-slate-200 space-y-3">
                          {(historyMap[c.id] || []).map((h) => (
                            <div key={h.id} className="relative">
                              <div className="absolute -left-[17px] top-1 w-3 h-3 rounded-full border-2 border-slate-300 bg-white" />
                              <div className="text-[11px] text-slate-500">
                                {new Date(h.created_at).toLocaleString("vi-VN")}
                                {" · "}
                                <span className="font-medium text-slate-500">
                                  {h.actor === "USER" ? wp.rmaHistoryActorUser : h.actor === "ADMIN" ? wp.rmaHistoryActorAdmin : wp.rmaHistoryActorSystem}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-slate-800 mt-0.5">{statusLabel(h.status)}</div>
                              {h.note && <div className="text-xs text-slate-500 mt-0.5">{h.note}</div>}
                            </div>
                          ))}
                          {(historyMap[c.id] || []).length === 0 && (
                            <p className="text-xs text-slate-500">{wp.rmaHistoryEmpty}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
