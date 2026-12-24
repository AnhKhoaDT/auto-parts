"use client";

import { useEffect, useState } from "react";
import { getDictionary } from "@/lib/i18n";
import { reviewApi, type Review } from "./reviewApi";
import Stars from "./Stars";

export default function ProductReviews({ productId }: { productId: string }) {
  const t = getDictionary("vi").review;
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    reviewApi
      .list(productId)
      .then((res) => setReviews(res.items ?? []))
      .catch(() => setReviews([]));
  }, [productId]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-black text-slate-900">{t.title}</h2>
      {reviews.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">{t.empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {reviews.map((r) => (
            <li key={r.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <Stars value={r.rating} />
                <span className="font-semibold text-slate-700">{r.author}</span>
                <span>{new Date(r.created_at).toLocaleDateString("vi-VN")}</span>
              </div>
              {r.comment && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{r.comment}</p>}
              {r.reply && (
                <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
                  <span className="font-bold">{t.shopReply}: </span>
                  {r.reply}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
