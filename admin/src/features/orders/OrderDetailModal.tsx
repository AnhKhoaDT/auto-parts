"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Printer, Trash2, X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminOrdersApi } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import type { AdminOrder, OrderHistoryEntry } from "./PackingSlipModal";
import { formatVnd } from "./formatVnd";
import { statusChoices } from "./orderStatus";
import { ModalOverlay } from "@/components/ui/ModalOverlay";

interface OrderDetailModalProps {
  dict: ReturnType<typeof getDictionary>;
  order: AdminOrder | null;
  onClose: () => void;
  onUpdated: (order: AdminOrder) => void;
  onDeleted: (orderCode: string) => void;
  onPrintSlip: (order: AdminOrder) => void;
}



// OrderDetailModal shows full order metadata, editable customer fields, status override, and delete for cancelled orders.
export default function OrderDetailModal({
  dict,
  order,
  onClose,
  onUpdated,
  onDeleted,
  onPrintSlip,
}: OrderDetailModalProps) {
  const od = dict.orders;
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [vinNote, setVinNote] = useState("");
  const [status, setStatus] = useState<AdminOrder["status"]>("CHO_THANH_TOAN");
  const [history, setHistory] = useState<OrderHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);


  useEffect(() => {
    if (!order) return;
    setCustomerName(order.customerName);
    setPhone(order.phone);
    setAddress(order.address);
    setVinNote(order.vinNote ?? "");
    setStatus(order.status);
    setHistory(order.history ?? []);
    setHistoryOpen(false);
    setConfirmDelete(false);

    let cancelled = false;
    setHistoryLoading(true);
    adminOrdersApi
      .getOrder(order.orderCode)
      .then((res) => {
        if (!cancelled) {
          const fullOrder = res.order as AdminOrder;
          setHistory(fullOrder.history ?? []);
        }
      })
      .catch(() => {
        // Keep existing snapshot if detail refresh fails.
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [order]);

  if (!order) return null;

  const statusLabel = (s: AdminOrder["status"]) =>
    s === "CHO_THANH_TOAN"
      ? od.pendingPayment
      : s === "DANG_XU_LY"
      ? od.processing
      : s === "DANG_GIAO_2H"
      ? od.dispatching
      : s === "HOAN_THANH"
      ? od.completed
      : od.cancelled;

  const hasDetailsChange =
    customerName.trim() !== order.customerName.trim() ||
    phone.trim() !== order.phone.trim() ||
    address.trim() !== order.address.trim() ||
    vinNote.trim() !== (order.vinNote ?? "").trim();
  const hasStatusChange = status !== order.status;
  const canSave = !saving && (hasDetailsChange || hasStatusChange);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      toast.error(od.requiredCustomer);
      return;
    }
    setSaving(true);
    try {
      let latest: AdminOrder = order;
      if (hasDetailsChange) {
        const res = await adminOrdersApi.updateOrder(order.orderCode, {
          customerName: customerName.trim(),
          phone: phone.trim(),
          address: address.trim(),
          vinNote: vinNote.trim(),
        });
        latest = res.order as AdminOrder;
      }
      if (hasStatusChange) {
        await adminOrdersApi.updateOrderStatus(order.orderCode, status);
        latest = { ...latest, status };
      }
      const refreshed = await adminOrdersApi.getOrder(order.orderCode).catch(() => null);
      if (refreshed?.order) {
        latest = refreshed.order as AdminOrder;
        setHistory(latest.history ?? []);
      }
      toast.success(od.updateSuccess);
      onUpdated(latest);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : od.actionError);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      await adminOrdersApi.deleteOrder(order.orderCode);
      toast.success(od.deleteSuccess);
      onDeleted(order.orderCode);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : od.actionError);
    } finally {
      setSaving(false);
    }
  };

  const subtotal = order.items.reduce((sum, it) => sum + it.price * it.quantity, 0);

  return (
    <ModalOverlay onClose={onClose}>
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-lg max-w-2xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-lg p-6 space-y-5 text-slate-900"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-black text-slate-900">{od.detailTitle}</h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono">
              #{order.orderCode} · {new Date(order.createdAt).toLocaleString("vi-VN")}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPrintSlip(order)}
              title={od.printSlip}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
            >
              <Printer className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">{od.customerNameLabel} *</label>
            <input
              type="text"
              required
              value={customerName}
              maxLength={100}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 outline-none"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">{od.phoneLabel} *</label>
            <input
              type="tel"
              required
              value={phone}
              maxLength={20}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">{od.addressLabel} *</label>
            <input
              type="text"
              required
              value={address}
              maxLength={255}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 outline-none"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">{od.vinNoteLabel}</label>
            <input
              type="text"
              value={vinNote}
              maxLength={100}
              onChange={(e) => setVinNote(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 outline-none"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">{od.statusLabel}</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AdminOrder["status"])}
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 focus:border-sky-600 bg-white outline-none font-semibold"
            >
              {statusChoices(order.status).map((st) => (
                <option key={st} value={st}>
                  {statusLabel(st)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Items list */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
            {od.itemsLabel} ({order.items.length})
          </div>
          <div className="divide-y divide-slate-100">
            {order.items.map((it, idx) => (
              <div key={idx} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 break-words" title={it.name}>
                    {it.quantity}x {it.name}
                  </p>
                  {it.oem && <p className="text-[11px] font-mono text-slate-500">{it.oem}</p>}
                </div>
                <span className="font-mono font-bold text-slate-800 whitespace-nowrap">
                  {formatVnd(it.price * it.quantity)}
                </span>
              </div>
            ))}
          </div>
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>{od.subtotalLabel}</span>
              <span className="font-mono">{formatVnd(subtotal)}</span>
            </div>
            {(order.shippingFee ?? 0) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>{od.shippingFeeLabel}</span>
                <span className="font-mono">{formatVnd(order.shippingFee ?? 0)}</span>
              </div>
            )}
            {(order.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>
                  {od.discountLabel}
                  {order.couponCode ? ` (${order.couponCode})` : ""}
                </span>
                <span className="font-mono">-{formatVnd(order.discountAmount ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-black text-slate-900">
              <span>{od.total}</span>
              <span className="font-mono">{formatVnd(order.totalAmount)}</span>
            </div>
          </div>
        </div>

        {/* Order status history timeline */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between gap-2 text-xs font-bold text-slate-700 transition cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span>{od.historyTitle}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold tabular-nums">
                {history.length}
              </span>
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
                historyOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {historyOpen && (
            <div className="p-4 border-t border-slate-200">
              {historyLoading && history.length === 0 ? (
                <p className="text-xs text-slate-400">{od.historyLoading}</p>
              ) : history.length === 0 ? (
                <p className="text-xs text-slate-400">{od.historyEmpty}</p>
              ) : (
                <ol className="relative border-l border-slate-200 ml-1.5 space-y-3">
                  {history.map((h) => {
                    const actorText =
                      h.actor === "ADMIN"
                        ? od.historyActorAdmin
                        : h.actor === "USER"
                        ? od.historyActorUser
                        : od.historyActorSystem;
                    const transitionMatch = h.note.match(/^([A-Z0-9_]+)\s*->\s*([A-Z0-9_]+)$/);
                    const noteText =
                      h.note === "DETAILS_UPDATED"
                        ? od.historyNoteUpdatedDetails
                        : h.note === "PAYMENT_EXPIRED"
                        ? od.historyNoteExpired
                        : transitionMatch
                        ? `${statusLabel(transitionMatch[1] as AdminOrder["status"])} → ${statusLabel(
                            transitionMatch[2] as AdminOrder["status"]
                          )}`
                        : h.note;
                    return (
                      <li key={h.id} className="pl-4 relative">
                        <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-sky-600 border-2 border-white" />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-900">
                            {statusLabel(h.status as AdminOrder["status"])}
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {new Date(h.createdAt).toLocaleString("vi-VN")}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {actorText}
                          {noteText ? ` · ${noteText}` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          {order.status === "DA_HUY" ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="min-h-[38px] px-3.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{confirmDelete ? od.confirmDelete : od.deleteOrder}</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold transition"
            >
              {od.closeModal}
            </button>
            <button
              type="submit"
              disabled={!canSave}
              className="min-h-[38px] px-4 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold transition"
            >
              {saving ? od.saving : od.saveChanges}
            </button>
          </div>
        </div>
      </form>
    </ModalOverlay>
  );
}
