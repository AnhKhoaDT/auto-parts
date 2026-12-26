"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { reviewApi, type PendingReview } from "./reviewApi";

function ReviewForm({ item, onDone }: { item: PendingReview; onDone: () => void }) {
  const t = getDictionary("vi").review;
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) return setError(t.pickStars);
    setSending(true);
    setError("");
    try {
      await reviewApi.create({ order_code: item.order_code, product_id: item.product_id, rating, comment });
      onDone();
    } catch {
      setError(t.sendError);
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="py-3">
      <p className="text-sm font-bold text-slate-900">{item.product_name}</p>
      <p className="text-xs text-slate-500">#{item.order_code}</p>
      <div className="mt-1 flex" role="radiogroup" aria-label={t.yourRating}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}/5`} onClick={() => setRating(n)} className="flex h-11 w-11 items-center justify-center">
            <Star className={`h-6 w-6 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} placeholder={t.commentPlaceholder} aria-label={t.commentPlaceholder} className="h-11 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-sky-600 focus:outline-none" />
        <button type="submit" disabled={sending} className="h-11 rounded-lg bg-sky-700 px-4 text-sm font-bold text-white hover:bg-sky-600 disabled:opacity-50">
          {t.submit}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </form>
  );
}

// PendingReviews lists bought products from completed orders that still have no review.
export default function PendingReviews() {
  const t = getDictionary("vi").review;
  const [items, setItems] = useState<PendingReview[]>([]);

  const load = useCallback(() => {
    reviewApi
      .pending()
      .then((res) => setItems(res.items ?? []))
      .catch(() => setItems([]));
  }, []);

  useEffect(load, [load]);

  if (!items.length) return null;
  return (
    <section className="rounded-xl border border-amber-200 bg-white p-5">
      <h2 className="text-base font-black text-slate-900">{t.pendingTitle}</h2>
      <div className="divide-y divide-slate-100">
        {items.map((item) => (
          <ReviewForm key={`${item.order_code}-${item.product_id}`} item={item} onDone={load} />
        ))}
      </div>
    </section>
  );
}
