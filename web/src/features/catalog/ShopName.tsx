import Link from "next/link";
import { Store } from "lucide-react";

// ShopName shows who sells a product directly on its card.
export default function ShopName({ name, slug }: { name?: string; slug?: string }) {
  if (!name || !slug) return null;
  return (
    <Link href={`/shop/${slug}`} className="mb-2 flex min-h-[28px] items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-sky-700">
      <Store className="h-3.5 w-3.5 shrink-0 text-amber-600" />
      <span className="truncate">{name}</span>
    </Link>
  );
}
