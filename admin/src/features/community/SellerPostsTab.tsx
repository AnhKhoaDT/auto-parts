"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import { authFetch, getApiUrl } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import { toast } from "@/components/ui/ToastProvider";

interface ShopPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverImageUrl?: string;
  viewsCount: number;
  likesCount: number;
  isPublished: boolean;
}

const base = () => `${getApiUrl()}/seller/manage`;
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm";
const emptyForm = { title: "", content: "", category: "KY_THUAT" };
const storefront = process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000";

// SellerPostsTab lets a shop publish forum articles under its own name and tag its products.
export default function SellerPostsTab() {
  const t = getDictionary("vi").shopPosts;
  const [posts, setPosts] = useState<ShopPost[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string }>>([]);
  const [form, setForm] = useState(emptyForm);
  const [images, setImages] = useState<string[]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await authFetch(`${base()}/posts`).catch(() => null);
    if (!res?.ok) return toast.error(t.error);
    setPosts(((await res.json()) as { items: ShopPost[] }).items);
  }, [t.error]);

  useEffect(() => {
    void load();
    authFetch(`${base()}/products?limit=100`)
      .then((res) => res.json())
      .then((res) => setProducts(res.products ?? []))
      .catch(() => {});
  }, [load]);

  const upload = async (files: File[]) => {
    setBusy(true);
    for (const file of files.slice(0, 6 - images.length)) {
      const body = new FormData();
      body.append("file", file);
      const res = await authFetch(`${base()}/upload`, { method: "POST", body }).catch(() => null);
      if (!res?.ok) toast.error(t.uploadError);
      else {
        const { url } = (await res.json()) as { url: string };
        setImages((prev) => [...prev, url]);
      }
    }
    setBusy(false);
  };

  const publish = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await authFetch(`${base()}/posts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, imageUrls: images, productIds }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return toast.error(t.error);
    toast.success(t.published);
    setForm(emptyForm);
    setImages([]);
    setProductIds([]);
    await load();
  };

  const remove = async (id: string) => {
    if (!window.confirm(t.deleteConfirm)) return;
    const res = await authFetch(`${base()}/posts/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return toast.error(t.error);
    await load();
  };

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-bold text-slate-900">{t.title}</h1>
      <form onSubmit={publish} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <input required minLength={5} maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t.postTitle} aria-label={t.postTitle} className={field} />
        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} aria-label={t.category} className={field}>
          {(Object.keys(t.categories) as Array<keyof typeof t.categories>).map((key) => (
            <option key={key} value={key}>
              {t.categories[key]}
            </option>
          ))}
        </select>
        <textarea required minLength={10} maxLength={5000} rows={6} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder={t.content} aria-label={t.content} className={field} />
        {products.length > 0 && (
          <fieldset className="rounded-lg border border-slate-200 p-3">
            <legend className="px-1 text-xs font-bold text-slate-600">{t.tagProducts}</legend>
            <div className="max-h-40 overflow-y-auto">
              {products.map((p) => (
                <label key={p.id} className="flex min-h-[44px] items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={productIds.includes(p.id)}
                    disabled={!productIds.includes(p.id) && productIds.length >= 8}
                    onChange={(e) => setProductIds(e.target.checked ? [...productIds, p.id] : productIds.filter((id) => id !== p.id))}
                  />
                  {p.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {images.map((url) => (
              <span key={url} className="relative">
                <img src={url} alt="" className="h-16 w-16 rounded-lg border border-slate-200 object-cover" />
                <button type="button" aria-label={t.removeImage} onClick={() => setImages(images.filter((u) => u !== url))} className="absolute -right-3 -top-3 flex h-11 w-11 items-start justify-end p-1">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white">
                    <X className="h-3 w-3" />
                  </span>
                </button>
              </span>
            ))}
            {images.length < 6 && (
              <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 text-sm font-medium">
                <ImagePlus className="h-4 w-4" />
                {t.addImage}
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={busy} onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  void upload(files);
                }} />
              </label>
            )}
          </div>
          <button type="submit" disabled={busy} className="ml-auto h-11 rounded-lg bg-slate-900 px-5 text-sm font-bold text-white disabled:opacity-50">
            {t.publish}
          </button>
        </div>
      </form>

      {posts.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">{t.empty}</p>}
      {posts.map((p) => (
        <article key={p.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
          {p.coverImageUrl && <img src={p.coverImageUrl} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
          <div className="min-w-0 flex-1">
            {p.isPublished ? (
              <a href={`${storefront}/goc-ky-thuat/${p.slug}`} target="_blank" rel="noreferrer" className="block truncate text-sm font-bold text-slate-900 hover:text-sky-700">
                {p.title}
              </a>
            ) : (
              <p className="flex items-center gap-2 text-sm font-bold text-slate-500">
                <span className="truncate">{p.title}</span>
                <span className="shrink-0 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs text-amber-900">{t.hidden}</span>
              </p>
            )}
            <p className="truncate text-xs text-slate-500">{p.excerpt}</p>
          </div>
          <button type="button" onClick={() => remove(p.id)} aria-label={t.delete} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-rose-600">
            <Trash2 className="h-4 w-4" />
          </button>
        </article>
      ))}
    </div>
  );
}
