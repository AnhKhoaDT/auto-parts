import type { SellerApprovalStatus, SellerProductGrade } from "@/lib/sellerApi";

const vndFormatter = new Intl.NumberFormat("vi-VN");

export function formatVnd(amount: number): string {
  return `${vndFormatter.format(Math.round(amount || 0))}đ`;
}

export const APPROVAL_BADGE_CLASS: Record<SellerApprovalStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-red-50 text-red-800 border-red-200",
  SUSPENDED: "bg-slate-100 text-slate-700 border-slate-300",
};

export const ORDER_STATUS_BADGE_CLASS: Record<string, string> = {
  CHO_THANH_TOAN: "bg-amber-50 text-amber-800 border-amber-200",
  DANG_XU_LY: "bg-sky-50 text-sky-800 border-sky-200",
  DANG_GIAO_2H: "bg-slate-100 text-slate-800 border-slate-300",
  HOAN_THANH: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DA_HUY: "bg-red-50 text-red-700 border-red-200",
};

export const ORDER_TRANSITIONS: Record<string, string[]> = {
  CHO_THANH_TOAN: ["DANG_XU_LY", "DA_HUY"],
  DANG_XU_LY: ["DANG_GIAO_2H", "DA_HUY"],
  DANG_GIAO_2H: ["HOAN_THANH", "DA_HUY"],
};

export const PRODUCT_GRADES: SellerProductGrade[] = [
  "GENUINE",
  "OEM",
  "AFTERMARKET_PREMIUM",
];

export const ORDER_FILTER_STATUSES = [
  "ALL",
  "CHO_THANH_TOAN",
  "DANG_XU_LY",
  "DANG_GIAO_2H",
  "HOAN_THANH",
  "DA_HUY",
] as const;
