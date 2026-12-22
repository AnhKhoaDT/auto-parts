"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminOrdersApi, AdminProduct } from "@/lib/api";
import OrderItemRow from "./OrderItemRow";
import { formatVnd } from "./formatVnd";
import { toast } from "@/components/ui/ToastProvider";
import type { AdminOrder } from "./PackingSlipModal";
import { ModalOverlay } from "@/components/ui/ModalOverlay";

interface CreateOrderModalProps {
  dict: ReturnType<typeof getDictionary>;
  isOpen: boolean;
  onClose: () => void;
  onCreated: (order: AdminOrder) => void;
}

interface DraftItem {
  id: string;
  product: AdminProduct | null;
  quantity: number;
}

const emptyItem = (): DraftItem => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  product: null,
  quantity: 1,
});

// CreateOrderModal lets admins create manual orders for phone, Zalo, or garage customers.
export default function CreateOrderModal({
  dict,
  isOpen,
  onClose,
  onCreated,
}: CreateOrderModalProps) {
  const od = dict.orders;
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [vinNote, setVinNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "VIETQR">("COD");
  const [couponCode, setCouponCode] = useState("");
  const [items, setItems] = useState<DraftItem[]>(() => [emptyItem()]);
  const [submitting, setSubmitting] = useState(false);


  if (!isOpen) return null;

  const updateItem = (id: string, patch: Partial<DraftItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const subtotal = items.reduce((sum, it) => sum + it.quantity * (it.product?.retail_price ?? 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      toast.error(od.requiredCustomer);
      return;
    }
    const validItems = items.flatMap((it) =>
      it.product
        ? [
            {
              product_id: it.product.id,
              name: it.product.name,
              oem: it.product.oem_number,
              quantity: it.quantity,
              price: it.product.retail_price,
            },
          ]
        : []
    );
    if (validItems.length !== items.length) {
      toast.error(validItems.length === 0 ? od.requiredItems : od.productRequired);
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminOrdersApi.createOrder({
        customerName: customerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        vinNote: vinNote.trim(),
        paymentMethod,
        couponCode: couponCode.trim() || undefined,
        items: validItems,
      });
      toast.success(od.createSuccess);
      onCreated(res.order as AdminOrder);
      setCustomerName("");
      setPhone("");
      setAddress("");
      setVinNote("");
      setCouponCode("");
      setItems([emptyItem()]);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : od.actionError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-lg max-w-2xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-lg p-6 space-y-5 text-slate-900"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-base font-black text-slate-900">{od.createOrderTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="h-4 w-4" />
          </button>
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
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">{od.paymentLabel}</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as "COD" | "VIETQR")}
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 focus:border-sky-600 bg-white outline-none font-semibold"
              >
                <option value="COD">COD</option>
                <option value="VIETQR">VIETQR</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">{od.couponLabel}</label>
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 focus:border-sky-600 outline-none font-mono"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <label className="block text-xs font-bold text-slate-700">{od.itemsLabel} *</label>
          <div className="space-y-2">
            {items.map((it) => (
              <OrderItemRow
                key={it.id}
                dict={dict}
                product={it.product}
                quantity={it.quantity}
                canRemove={items.length > 1}
                onPick={(product) => updateItem(it.id, { product })}
                onQuantity={(quantity) => updateItem(it.id, { quantity })}
                onRemove={() => setItems((prev) => prev.filter((r) => r.id !== it.id))}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, emptyItem()])}
            className="min-h-[34px] px-3 rounded-lg border border-dashed border-slate-300 hover:border-sky-600 text-slate-700 hover:text-sky-700 text-xs font-semibold inline-flex items-center gap-1 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{od.addItemBtn}</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">{od.estimatedNote}</p>
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <div className="text-xs">
            <span className="text-slate-500">{od.subtotalLabel}: </span>
            <span className="font-mono font-black text-sm text-slate-900">{formatVnd(subtotal)}</span>
          </div>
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
              disabled={submitting}
              className="min-h-[38px] px-4 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold transition"
            >
              {submitting ? od.saving : od.createSubmit}
            </button>
          </div>
        </div>
      </form>
    </ModalOverlay>
  );
}
