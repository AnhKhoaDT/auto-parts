"use client";

import { ClipboardEvent, FormEvent, useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Reply, Send, X } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { inboxApi, type OutgoingMessage } from "./chatApi";
import Thumbs from "./Thumbs";

interface ComposerProps {
  replyLabel?: string;
  replyImages?: string[];
  onCancelReply: () => void;
  onSend: (message: OutgoingMessage) => Promise<void>;
}

const MAX_IMAGES = 10;

// Composer holds picked or pasted pictures until the message is actually sent.
export default function Composer({ replyLabel, replyImages, onCancelReply, onSend }: ComposerProps) {
  const t = getDictionary("vi").inbox;
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  const attach = (incoming: (File | null)[]) => {
    const picked = incoming.filter((f): f is File => f !== null);
    if (!picked.length) return;
    const valid = picked.filter((f) => f.type.startsWith("image/") && f.size <= 5 * 1024 * 1024);
    const overflow = files.length + valid.length > MAX_IMAGES;
    setError(valid.length < picked.length ? t.badImage : overflow ? t.tooMany : "");
    setFiles([...files, ...valid].slice(0, MAX_IMAGES));
  };

  const onPaste = (e: ClipboardEvent) => {
    const images = Array.from(e.clipboardData.items).filter((i) => i.type.startsWith("image/"));
    if (!images.length) return;
    e.preventDefault();
    attach(images.map((i) => i.getAsFile()));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if ((!content && !files.length) || sending) return;
    setSending(true);
    setError("");
    try {
      const image_urls = await Promise.all(files.map(async (f) => (await inboxApi.upload(f)).url));
      await onSend({ content, image_urls });
      setText("");
      setFiles([]);
    } catch {
      setError(t.sendError);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="border-t border-slate-200 bg-white p-3">
      {replyLabel && (
        <div className="mb-2 flex items-center gap-2 text-xs text-slate-600">
          <Reply className="h-3.5 w-3.5 shrink-0 text-sky-600" />
          <Thumbs urls={replyImages} />
          <span className="min-w-0 flex-1 truncate">{replyLabel}</span>
          <button type="button" onClick={onCancelReply} aria-label={t.cancelReply} className="flex h-8 w-8 items-center justify-center">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {previews.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-3 pt-2">
          {previews.map((url, i) => (
            <div key={url} className="relative">
              <img src={url} alt={t.pendingImage} className={`h-20 w-20 rounded-lg border border-slate-200 object-cover ${sending ? "opacity-60" : ""}`} />
              <button type="button" onClick={() => setFiles(files.filter((_, n) => n !== i))} disabled={sending} aria-label={t.removeImage} className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mb-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => {
            attach(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <button type="button" onClick={() => picker.current?.click()} aria-label={t.addImage} title={t.addImage} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">
          <ImagePlus className="h-5 w-5" />
        </button>
        <input
          type="text"
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onPaste={onPaste}
          placeholder={files.length ? t.captionPlaceholder : t.placeholder}
          aria-label={t.placeholder}
          className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
        />
        <button type="submit" disabled={sending || (!text.trim() && !files.length)} className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span className="max-sm:sr-only">{t.send}</span>
        </button>
      </div>
    </form>
  );
}
