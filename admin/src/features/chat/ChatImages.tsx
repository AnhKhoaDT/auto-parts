"use client";

import { ClipboardEvent, useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { authFetch, getApiUrl } from "@/lib/api";
import { getDictionary } from "@/lib/i18n";
import Lightbox from "./Lightbox";

async function uploadImage(path: string, file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await authFetch(`${getApiUrl()}${path}`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
  return ((await res.json()) as { url: string }).url;
}

const MAX_IMAGES = 10;

// useChatImage holds picked or pasted pictures until the reply is actually sent.
export function useChatImage(uploadPath: string, conversationId: string | null) {
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState("");

  // Pictures picked for one customer must never follow into another thread.
  useEffect(() => {
    setFiles([]);
    setError("");
  }, [conversationId]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  const attach = (incoming: (File | null)[]) => {
    const t = getDictionary("vi").chatImage;
    const picked = incoming.filter((f): f is File => f !== null);
    if (!picked.length) return;
    const valid = picked.filter((f) => f.type.startsWith("image/") && f.size <= 5 * 1024 * 1024);
    setError(valid.length < picked.length ? t.badImage : files.length + valid.length > MAX_IMAGES ? t.tooMany : "");
    setFiles([...files, ...valid].slice(0, MAX_IMAGES));
  };

  const onPaste = (e: ClipboardEvent) => {
    const images = Array.from(e.clipboardData.items).filter((i) => i.type.startsWith("image/"));
    if (!images.length) return;
    e.preventDefault();
    attach(images.map((i) => i.getAsFile()));
  };

  const upload = () => Promise.all(files.map((f) => uploadImage(uploadPath, f)));
  const remove = (index: number) => setFiles(files.filter((_, i) => i !== index));

  return { count: files.length, previews, error, attach, onPaste, upload, remove, clear: () => setFiles([]) };
}

type ChatImageState = ReturnType<typeof useChatImage>;

export function PendingImage({ image }: { image: ChatImageState }) {
  const t = getDictionary("vi").chatImage;
  return (
    <>
      {image.error && (
        <p role="alert" className="px-3 pt-2 text-xs font-medium text-rose-700">
          {image.error}
        </p>
      )}
      {image.previews.length > 0 && (
        <div className="flex flex-wrap gap-3 px-3 pt-3">
          {image.previews.map((url, i) => (
            <div key={url} className="relative">
              <img src={url} alt={t.pendingImage} className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
              <button type="button" onClick={() => image.remove(i)} aria-label={t.removeImage} className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function AttachButton({ image }: { image: ChatImageState }) {
  const t = getDictionary("vi").chatImage;
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          image.attach(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <button type="button" onClick={() => picker.current?.click()} aria-label={t.addImage} title={t.addImage} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">
        <ImagePlus className="h-5 w-5" />
      </button>
    </>
  );
}

// Thumbs is the small picture strip shown beside a quoted or pending reply.
export function Thumbs({ urls }: { urls?: string[] }) {
  if (!urls?.length) return null;
  return (
    <span className="flex shrink-0 gap-1">
      {urls.slice(0, 3).map((url) => (
        <img key={url} src={url} alt="" className="h-9 w-9 rounded object-cover" />
      ))}
    </span>
  );
}

// MessageImages renders a bubble's pictures; clicking one opens every picture of the thread.
export function MessageImages({ urls, all }: { urls?: string[]; all: Array<{ image_urls?: string[] }> }) {
  const t = getDictionary("vi").chatImage;
  const [open, setOpen] = useState("");
  if (!urls?.length) return null;
  return (
    <div className={`mb-1 grid gap-1 ${urls.length > 1 ? "grid-cols-2" : ""}`}>
      {urls.map((url) => (
        <button key={url} type="button" onClick={() => setOpen(url)} aria-label={t.openImage} className="block">
          <img src={url} alt="" loading="lazy" className={`rounded-lg object-cover ${urls.length > 1 ? "h-32 w-32" : "h-60 w-60 max-w-full"}`} />
        </button>
      ))}
      {open && <Lightbox images={all.flatMap((m) => m.image_urls ?? [])} start={open} onClose={() => setOpen("")} />}
    </div>
  );
}
