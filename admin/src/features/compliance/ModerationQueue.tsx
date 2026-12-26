"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "@/components/ui/ToastProvider";
import { getDictionary } from "@/lib/i18n";
import { managePath } from "@/lib/api";
import { complianceRequest, ModerationItem } from "./api";

// ModerationQueue lets an admin approve or reject shop listings before buyers see them.
export default function ModerationQueue({ onDecided }: { onDecided: () => void }) {
  const t = getDictionary("vi").compliance;
  const [items, setItems] = useState<ModerationItem[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    if (managePath("/admin/products") !== "/admin/products") return;
    complianceRequest<{ items: ModerationItem[] }>("/admin/moderation/products")
      .then((res) => {
        setItems(res.items);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const decide = async (item: ModerationItem, status: "APPROVED" | "REJECTED") => {
    const reason = status === "REJECTED" ? window.prompt(t.rejectPrompt)?.trim() : "";
    if (reason === undefined || (status === "REJECTED" && !reason)) return;
    setBusy(item.id);
    try {
      await complianceRequest(`/admin/moderation/products/${item.id}`, "PATCH", { status, reason, updated_at: item.updated_at });
      onDecided();
    } catch (err) {
      toast.error((err as Error).message === "409" ? t.stale : t.error);
    } finally {
      setBusy(null);
      load();
    }
  };

  if (failed) return <p role="alert" className="text-xs text-rose-700">{t.queueError}</p>;
  if (items.length === 0) return null;
  return (
    <section className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-3">
      <h2 className="text-sm font-bold text-slate-900">{t.queueTitle.replace("{count}", String(items.length))}</h2>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-start gap-3 rounded-lg border border-slate-200 bg-white p-3">
            {item.image_url && (
              <a href={item.image_url} target="_blank" rel="noopener noreferrer">
                <img src={item.image_url} alt={item.name} className="h-16 w-16 rounded-md object-cover" />
              </a>
            )}
            <div className="min-w-0 flex-1 basis-48 text-xs">
              <p className="font-bold text-slate-900 break-words">{item.name}</p>
              <p className="text-slate-500">{item.shop_name} · {item.sku}</p>
              <p className="mt-1 whitespace-pre-line break-words text-slate-700">{item.description}</p>
              {/^https?:\/\//.test(item.video_url) && (
                <a href={item.video_url} target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">{t.video}</a>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={busy === item.id} onClick={() => void decide(item, "APPROVED")} className="min-h-[44px] rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white disabled:opacity-50">{t.approve}</button>
              <button type="button" disabled={busy === item.id} onClick={() => void decide(item, "REJECTED")} className="min-h-[44px] rounded-lg border border-rose-300 px-4 text-xs font-bold text-rose-700 disabled:opacity-50">{t.reject}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
