"use client";

import { FormEvent, useState } from "react";
import { getDictionary } from "@/lib/i18n";
import { postsApi } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import ImagePicker from "./ImagePicker";

const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-sky-600";

// PostComposer is the form a signed-in member uses to publish an article.
export default function PostComposer({ onDone }: { onDone: (slug: string) => void }) {
  const t = getDictionary("vi").communityPage;
  const [form, setForm] = useState({ title: "", content: "", category: "KY_THUAT" });
  const [images, setImages] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { slug } = await postsApi.create({ ...form, imageUrls: images });
      toast.success(t.postPublished);
      onDone(slug);
    } catch {
      toast.error(t.postError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <input required minLength={5} maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t.postTitle} aria-label={t.postTitle} className={field} />
      <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} aria-label={t.allCategories} className={field}>
        <option value="KY_THUAT">{t.catTech}</option>
        <option value="BAO_DUONG">{t.catMaintenance}</option>
        <option value="XE_DIEN">{t.catEv}</option>
      </select>
      <textarea required minLength={10} maxLength={5000} rows={6} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder={t.postContent} aria-label={t.postContent} className={field} />
      <ImagePicker urls={images} max={6} onChange={setImages} />
      <button type="submit" disabled={saving} className="h-11 w-full rounded-lg bg-slate-900 px-5 text-sm font-bold text-white disabled:opacity-50 sm:w-auto">
        {t.publishPost}
      </button>
    </form>
  );
}
