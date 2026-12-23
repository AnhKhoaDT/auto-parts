"use client";

import { useState } from "react";
import { useModalDismiss } from "@/hooks/useModalDismiss";
import Link from "next/link";
import { Truck, X, ExternalLink } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { QuoteRequest } from "@/lib/api";

interface QuoteHistoryTabProps {
  dict: ReturnType<typeof getDictionary>;
  quotes: QuoteRequest[];
}

// QuoteHistoryTab displays submitted wholesale quote requests with images and admin replies.
export default function QuoteHistoryTab({ dict, quotes }: QuoteHistoryTabProps) {
  const pd = dict.hoSoPage;
  const qd = dict.fastQuote;
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  useModalDismiss(!!lightboxUrl, () => setLightboxUrl(null));

  const statusLabel = (status: QuoteRequest["status"]) =>
    status === "REPLIED"
      ? pd.quoteStatusReplied
      : status === "CLOSED"
      ? pd.quoteStatusClosed
      : pd.quoteStatusPending;

  const statusClass = (status: QuoteRequest["status"]) =>
    status === "REPLIED"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : status === "CLOSED"
      ? "bg-slate-100 text-slate-600 border-slate-200"
      : "bg-sky-50 text-sky-700 border-sky-200";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">{pd.quoteHistoryTitle}</h2>
        <Link
          href="/bao-gia-si"
          className="min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center transition"
        >
          {qd.createAnother}
        </Link>
      </div>

      {quotes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          {pd.noQuotes}
        </div>
      ) : (
        <div className="space-y-3">
          {quotes.map((q) => (
            <article
              key={q.id}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      #{q.code}
                    </span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusClass(
                        q.status
                      )}`}
                    >
                      {statusLabel(q.status)}
                    </span>
                    {q.isUrgent && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800">
                        <Truck className="h-3 w-3" />
                        <span>{pd.quoteUrgentBadge}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 break-words">
                    {new Date(q.createdAt).toLocaleString("vi-VN")}
                    {q.vehicleInfo ? ` · ${q.vehicleInfo}` : ""}
                  </p>
                </div>
              </div>

              <p className="text-sm text-slate-800 whitespace-pre-line break-words bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                {q.partList}
              </p>

              {q.imageUrls && q.imageUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {q.imageUrls.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setLightboxUrl(url)}
                      className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-square hover:border-sky-500 transition"
                    >
                      <img
                        src={url}
                        alt={`${q.code}-${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {q.adminReply && (
                <div className="pt-3 border-t border-slate-100 space-y-1">
                  <p className="text-xs font-semibold text-slate-700">{pd.quoteReplyLabel}</p>
                  <p className="text-sm text-slate-800 whitespace-pre-line break-words leading-relaxed">
                    {q.adminReply}
                  </p>
                  {q.repliedAt && (
                    <p className="text-[11px] text-slate-500">
                      {new Date(q.repliedAt).toLocaleString("vi-VN")}
                    </p>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 p-4 flex items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full flex flex-col items-center gap-3"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="self-end p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxUrl}
              alt=""
              className="max-h-[75vh] w-auto rounded-lg object-contain bg-slate-900"
            />
            <a
              href={lightboxUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-slate-200 hover:text-white underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{qd.openFullImage ?? qd.viewHistory}</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
