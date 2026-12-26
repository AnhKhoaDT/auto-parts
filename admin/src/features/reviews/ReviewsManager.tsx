"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, Star } from "lucide-react";
import { authFetch, getApiUrl, managePath, managingAsSeller } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";

interface ManagedReview {
  id: string;
  rating: number;
  comment: string;
  author: string;
  created_at: string;
  reply: string;
  product_name: string;
  shop_name: string;
  is_hidden: boolean;
}

const url = (suffix = "") => `${getApiUrl()}${managePath(`/admin/reviews${suffix}`)}`;

// ReviewsManager is shared: a shop answers its own reviews, admin reads all and hides abusive ones.
export default function ReviewsManager() {
  const t = getDictionary("vi").reviews;
  const seller = managingAsSeller();
  const [items, setItems] = useState<ManagedReview[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await authFetch(url()).catch(() => null);
    if (!res?.ok) return toast.error(t.error);
    setItems(((await res.json()) as { items: ManagedReview[] | null }).items ?? []);
  }, [t.error]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (id: string, body: object) => {
    const res = await authFetch(url(`/${id}`), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!res?.ok) return toast.error(t.error);
    toast.success(t.saved);
    await load();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t.title}</h1>
      {items.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">{t.empty}</p>}
      {items.map((r) => (
        <article key={r.id} className={`rounded-xl border border-slate-200 bg-white p-4 ${r.is_hidden ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{r.product_name}</h2>
              <p className="text-xs text-slate-500">
                {!seller && `${r.shop_name} · `}
                {r.author} · {new Date(r.created_at).toLocaleDateString("vi-VN")}
              </p>
            </div>
            <span className="flex items-center gap-1 text-sm font-bold text-slate-900">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              {r.rating}
            </span>
          </div>
          {r.comment && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-800">{r.comment}</p>}
          {r.reply && !seller && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">{`${t.shopReply}: ${r.reply}`}</p>}
          {seller ? (
            <form
              className="mt-3 flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                void patch(r.id, { reply: drafts[r.id] ?? r.reply });
              }}
            >
              <input
                value={drafts[r.id] ?? r.reply}
                maxLength={1000}
                onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                placeholder={t.replyPlaceholder}
                aria-label={t.replyPlaceholder}
                className="h-11 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
              />
              <button type="submit" className="h-11 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white">
                {t.reply}
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => patch(r.id, { is_hidden: !r.is_hidden })} className="mt-3 flex h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700">
              {r.is_hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              {r.is_hidden ? t.show : t.hide}
            </button>
          )}
        </article>
      ))}
    </div>
  );
}
