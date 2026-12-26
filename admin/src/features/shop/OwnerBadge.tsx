import { managingAsSeller } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";

// OwnerBadge tells shared platform entries apart from a shop's own ones.
export default function OwnerBadge({ sellerId }: { sellerId?: string }) {
  const t = getDictionary("vi").shopProfile;
  const label = sellerId ? (managingAsSeller() ? t.mine : t.shopOwned) : t.shared;
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${sellerId ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{label}</span>;
}
