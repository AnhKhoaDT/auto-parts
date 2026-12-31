"use client";

import { formatDate } from "@/lib/formatDate";
import { X } from "lucide-react";
import { formatVnd } from "./formatVnd";
import type { getDictionary } from "@/lib/i18n";
import { ModalOverlay } from "@/components/ui/ModalOverlay";

export interface AdminOrderItem {
  name: string;
  oem: string;
  quantity: number;
  price: number;
}

export interface OrderHistoryEntry {
  id: string;
  orderId: string;
  status: string;
  note: string;
  actor: string;
  createdAt: string;
}

export interface AdminOrder {
  orderCode: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  vinNote?: string;
  items: AdminOrderItem[];
  history?: OrderHistoryEntry[];
  totalAmount: number;
  shippingMethod?: string;
  shippingFee?: number;
  discountAmount?: number;
  couponCode?: string | null;
  transferReportedAt?: string;
  platformSubsidy?: number;
  paymentMethod: "VIETQR" | "COD" | "DEBT";
  status: "CHO_THANH_TOAN" | "DANG_XU_LY" | "DANG_GIAO_2H" | "HOAN_THANH" | "DA_HUY";
}

const PRINT_CSS =
  "@media print{body *{visibility:hidden}#packing-slip,#packing-slip *{visibility:visible}#packing-slip{position:absolute;left:0;top:0;width:100%;max-height:none;box-shadow:none;border:0}}";

interface PackingSlipModalProps {
  dict: ReturnType<typeof getDictionary>;
  order: AdminOrder | null;
  onClose: () => void;
}

// PackingSlipModal displays an official printable warehouse slip for 2H express delivery.
export default function PackingSlipModal({
  dict,
  order,
  onClose,
}: PackingSlipModalProps) {

  if (!order) return null;

  const od = dict.orders;
  const subtotal = order.items.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const paymentLabel = { VIETQR: od.payVietqr, COD: od.payCod, DEBT: od.payDebt }[order.paymentMethod];

  return (
    <ModalOverlay onClose={onClose} className="text-slate-900">
      <style>{PRINT_CSS}</style>
      <div
        id="packing-slip"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-lg border border-slate-200"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <span className="text-xs font-black uppercase tracking-wider text-slate-900">{od.packingSlipTitle}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={od.close}
            className="p-1 text-slate-400 hover:text-slate-600 rounded print:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="my-5 p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-3 font-mono">
          <SlipRow label={od.slipOrderCode} value={`#${order.orderCode}`} strong />
          <SlipRow label={od.slipDate} value={formatDate(order.createdAt)} />
          <SlipRow label={od.slipCustomer} value={order.customerName} strong />
          <SlipRow label={od.slipPhone} value={order.phone} />
          <SlipRow label={od.slipPayment} value={paymentLabel} />
          <div>
            <span>{od.slipAddress}</span>
            <p className="font-sans font-bold text-slate-900 mt-0.5 break-words">{order.address}</p>
          </div>
          <div>
            <span>{od.slipVin}</span>
            <p className="font-sans font-bold text-sky-700 mt-0.5 break-words">{order.vinNote || od.noVin}</p>
          </div>
          <div className="pt-2 border-t border-slate-200 space-y-1">
            <span className="font-bold block">{od.slipItems}</span>
            {order.items.map((it, idx) => (
              <div key={idx} className="flex justify-between gap-3 text-[11px]">
                <span className="min-w-0 break-words">
                  {it.quantity}x {it.name} ({it.oem})
                </span>
                <span className="font-bold whitespace-nowrap">{formatVnd(it.price * it.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-200 space-y-1">
            <SlipRow label={od.subtotalLabel} value={formatVnd(subtotal)} />
            {(order.shippingFee ?? 0) > 0 && (
              <SlipRow label={od.shippingFeeLabel} value={formatVnd(order.shippingFee ?? 0)} />
            )}
            {(order.discountAmount ?? 0) > 0 && (
              <SlipRow label={od.discountLabel} value={`-${formatVnd(order.discountAmount ?? 0)}`} />
            )}
            <div className="flex justify-between gap-3 text-sm font-bold">
              <span>{od.slipTotal}</span>
              <span className="text-sky-700">{formatVnd(order.totalAmount)}</span>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 mb-5 leading-tight print:hidden">
          {dict.orders.packingSlipNote}
        </p>

        <div className="flex gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 min-h-[40px] rounded-lg bg-sky-600 hover:bg-sky-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
          >
            <span>{od.printNow}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[40px] rounded-lg border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100 transition"
          >
            {dict.orders.close}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

function SlipRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="shrink-0">{label}</span>
      <span className={`min-w-0 text-right break-words ${strong ? "font-bold" : ""}`}>{value}</span>
    </div>
  );
}
