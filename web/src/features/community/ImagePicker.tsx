"use client";

import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { postsApi } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";

// ImagePicker uploads pictures as they are chosen and reports the stored URLs.
export default function ImagePicker({ urls, max, onChange }: { urls: string[]; max: number; onChange: (urls: string[]) => void }) {
  const t = getDictionary("vi").communityPage;
  const [busy, setBusy] = useState(false);

  const add = async (files: File[]) => {
    setBusy(true);
    try {
      const added = await Promise.all(files.slice(0, max - urls.length).map(postsApi.upload));
      onChange([...urls, ...added]);
    } catch {
      toast.error(t.uploadError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {urls.map((url) => (
        <span key={url} className="relative">
          <img src={url} alt="" className="h-16 w-16 rounded-lg border border-slate-200 object-cover" />
          <button type="button" aria-label={t.removeImage} onClick={() => onChange(urls.filter((u) => u !== url))} className="absolute -right-3 -top-3 flex h-11 w-11 items-start justify-end p-1">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-white">
                  <X className="h-3 w-3" />
                </span>
              </button>
        </span>
      ))}
      {urls.length < max && (
        <label className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-bold text-slate-600 hover:border-sky-500">
          <ImagePlus className="h-4 w-4" />
          {busy ? t.uploading : t.addImage}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void add(files);
            }}
          />
        </label>
      )}
    </div>
  );
}
