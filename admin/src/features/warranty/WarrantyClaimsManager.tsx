"use client";

import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Search,
  Loader2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { adminWarrantyApi, AdminWarrantyClaim, AdminWarrantyRecord } from "@/lib/api";
import type { getDictionary } from "@/lib/i18n";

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

export default function WarrantyClaimsManager({ dict }: WarrantyClaimsManagerProps) {
  const rma = dict.rma;
  const [subTab, setSubTab] = useState<"claims" | "warranties">("claims");
  const [claims, setClaims] = useState<AdminWarrantyClaim[]>([]);
  const [warranties, setWarranties] = useState<AdminWarrantyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AdminWarrantyClaim | null>(null);

  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteNote, setQuoteNote] = useState("");
  const [replacementSerial, setReplacementSerial] = useState("");
  const [outboundTracking, setOutboundTracking] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadClaims = async () => {
    setLoading(true);
    try {
      const res = await adminWarrantyApi.listClaims({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      });
      const list = res.claims || [];
      setClaims(list);
      if (selected) {
        const refreshed = list.find((c) => c.id === selected.id) || list[0] || null;
        setSelected(refreshed);
      } else if (list.length > 0) {
        setSelected(list[0]);
      }
    } catch {
      setClaims([]);
    } finally {
      setLoading(false);
    }
  };

  const loadWarranties = async () => {
    setLoading(true);
    try {
      const res = await adminWarrantyApi.listWarranties({
        search: search.trim() || undefined,
      });
      setWarranties(res.warranties || []);
    } catch {
      setWarranties([]);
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
  }, [statusFilter, subTab]);

  const selectClaim = (c: AdminWarrantyClaim) => {
    setSelected(c);
    setQuoteAmount(c.quote_amount ? String(c.quote_amount) : "");
    setQuoteNote(c.quote_note || "");
    setReplacementSerial(c.replacement_serial || "");
    setOutboundTracking(c.outbound_tracking_code || "");
    setRejectReason(c.reject_reason || "");
    setAdminNote(c.admin_note || "");
    setFeedback(null);
  };

  const transition = async (nextStatus: string, resolutionType?: string) => {
    if (!selected || busy) return;
    setBusy(true);
    setFeedback(null);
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
      setFeedback({ type: "ok", text: rma.updateSuccess });
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : rma.updateError,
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

      {/* Sub-tabs: RMA Claims vs Warranty Stickers */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setSubTab("claims")}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            subTab === "claims"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          {rma.tabClaims}
        </button>
        <button
          type="button"
          onClick={() => setSubTab("warranties")}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            subTab === "warranties"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          {rma.tabWarranties}
        </button>
      </div>

      {subTab === "warranties" ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="p-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-sky-700 mx-auto" />
            </div>
          ) : warranties.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">{rma.warrantiesEmpty}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-semibold">{rma.colCode}</th>
                    <th className="py-3 px-4 font-semibold">{rma.colPart}</th>
                    <th className="py-3 px-4 font-semibold">{rma.colOrder}</th>
                    <th className="py-3 px-4 font-semibold">{rma.colQty}</th>
                    <th className="py-3 px-4 font-semibold">{rma.colPeriod}</th>
                    <th className="py-3 px-4 font-semibold">{rma.colExpiry}</th>
                    <th className="py-3 px-4 font-semibold text-right">{rma.colStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {warranties.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-sky-700">
                        {w.warranty_code}
                        {w.oem_number && (
                          <div className="text-[11px] font-normal text-slate-500">{w.oem_number}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{w.part_name}</td>
                      <td className="py-3 px-4 font-mono text-slate-700">#{w.order_code}</td>
                      <td className="py-3 px-4 font-mono tabular-nums">{w.quantity || 1}</td>
                      <td className="py-3 px-4 tabular-nums">{w.warranty_months}m</td>
                      <td className="py-3 px-4 tabular-nums text-slate-600">
                        {w.expires_at ? new Date(w.expires_at).toLocaleDateString("vi-VN") : "—"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            w.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700"
                              : w.status === "EXPIRED"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {w.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
            {st || rma.filterAll}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Claims List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="p-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-sky-700 mx-auto" />
            </div>
          ) : claims.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">{rma.empty}</div>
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-sky-700">
                        {c.rma_code}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {c.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-1 truncate">
                      {c.part_name || c.warranty_code}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">
                      {c.warranty_code} {c.license_plate ? `• ${c.license_plate}` : ""}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Detail & State Machine Actions */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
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
                  {selected.status}
                </span>
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                    feedback.type === "ok"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}
                >
                  {feedback.type === "ok" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-700">{selected.defect_group}</div>
                <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed">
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
                    {selected.media_urls.map((url, idx) => (
                      <a
                        key={url + idx}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-sky-700"
                      >
                        <span>Media #{idx + 1}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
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
            </>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
