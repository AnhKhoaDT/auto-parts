"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

const arrowClass = "absolute top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30";

// Lightbox shows one conversation's pictures full screen, starting at the clicked one.
export default function Lightbox({ images, start, onClose }: { images: string[]; start: string; onClose: () => void }) {
  const t = getDictionary("vi").chatImage;
  const [index, setIndex] = useState(() => Math.max(0, images.indexOf(start)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
      if (e.key === "ArrowRight") setIndex((i) => Math.min(images.length - 1, i + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [images.length, onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={t.imageViewer} className="fixed inset-0 z-[80] flex flex-col bg-black/90 p-4" onClick={onClose}>
      <div className="flex items-center justify-between text-sm text-white">
        <span className="tabular-nums">
          {index + 1} / {images.length}
        </span>
        <button type="button" autoFocus onClick={onClose} aria-label={t.close} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 hover:bg-white/30">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <img src={images[index]} alt="" className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        {index > 0 && (
          <button type="button" onClick={() => setIndex(index - 1)} aria-label={t.previous} className={`${arrowClass} left-4`}>
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {index < images.length - 1 && (
          <button type="button" onClick={() => setIndex(index + 1)} aria-label={t.next} className={`${arrowClass} right-4`}>
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
        {images.length > 1 && (
          <div className="mx-auto flex max-w-full justify-center gap-2 overflow-x-auto pt-3">
            {images.map((url, i) => (
              <button key={`${url}-${i}`} type="button" onClick={() => setIndex(i)} className={`h-14 w-14 shrink-0 overflow-hidden rounded-md border-2 ${i === index ? "border-white" : "border-transparent opacity-60"}`}>
                <img src={url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
