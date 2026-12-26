"use client";

import { useState } from "react";
import Lightbox from "@/features/chat/Lightbox";

// ImageGrid shows the pictures of a post or comment and opens them full screen.
export default function ImageGrid({ urls }: { urls?: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!urls?.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((url) => (
        <button key={url} type="button" onClick={() => setOpen(url)} className="overflow-hidden rounded-lg border border-slate-200">
          <img src={url} alt="" className="h-24 w-24 object-cover sm:h-32 sm:w-32" />
        </button>
      ))}
      {open && <Lightbox images={urls} start={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
