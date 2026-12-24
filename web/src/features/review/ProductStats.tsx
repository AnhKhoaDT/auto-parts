import { Star } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

interface ProductStatsProps {
  rating?: number;
  count?: number;
  sold?: number;
}

// ProductStats shows only real numbers; a product with no sales or reviews shows nothing.
export default function ProductStats({ rating = 0, count = 0, sold = 0 }: ProductStatsProps) {
  const t = getDictionary("vi").review;
  if (!count && !sold) return null;
  return (
    <div className="flex items-center gap-2 text-xs text-slate-600">
      {count > 0 && (
        <span className="flex items-center gap-1">
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
          <span className="font-bold text-slate-900">{rating.toLocaleString("vi-VN")}</span>
          <span>({count})</span>
        </span>
      )}
      {sold > 0 && <span>{t.sold.replace("{count}", String(sold))}</span>}
    </div>
  );
}
