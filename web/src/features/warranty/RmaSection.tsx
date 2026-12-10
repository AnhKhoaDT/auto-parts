"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wrench,
  Upload,
  CheckCircle2,
  Loader2,
  Truck,
  AlertCircle,
  X,
  FileWarning,
} from "lucide-react";
import { warrantyApi, WarrantyClaim, WarrantyRecord } from "@/lib/api";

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
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [busyRma, setBusyRma] = useState<string | null>(null);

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

  useEffect(() => {
    loadClaims();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    setShowForm(false);
    setFormError(null);
    setFormSuccess(null);
    setClaimQuantity(1);
    setVehicleModel(activeRecord?.vehicle_model || "");
    setLicensePlate(activeRecord?.license_plate || "");
    setVin(activeRecord?.vin || "");
    setOdometerKm(activeRecord?.odometer_km || "");
    setInstalledGarage(activeRecord?.installed_garage || "");
  }, [activeRecord?.warranty_code]);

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
    setFormSuccess(null);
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
      setFormSuccess(wp.rmaSubmitSuccess);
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
    } finally {
      setBusyRma(null);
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

          {formSuccess && (
            <div className="p-3.5 rounded-[var(--radius-field)] bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{formSuccess}</span>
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

                  {mediaUrls.map((url, idx) => (
                    <div
                      key={url + idx}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-field)] border border-[var(--border)] bg-slate-50 text-xs"
                    >
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-700 hover:underline max-w-[140px] truncate"
                      >
                        Media #{idx + 1}
                      </a>
                      <button
                        type="button"
                        onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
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
                          <span className="text-xs text-slate-400">•</span>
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
