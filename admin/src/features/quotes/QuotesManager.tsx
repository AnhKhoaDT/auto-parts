"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, Truck, X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminQuotesApi, type AdminQuoteRequest } from "@/lib/api";

interface QuotesManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

const STATUS_FILTERS = ["ALL", "PENDING", "REPLIED", "CLOSED"] as const;

// QuotesManager renders the B2B quote request inbox with reply and close actions.
export default function QuotesManager({ dict }: QuotesManagerProps) {
  const qd = dict.quotes;
  const [quotes, setQuotes] = useState<AdminQuoteRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [replyTarget, setReplyTarget] = useState<AdminQuoteRequest | null>(null);
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadQuotes = useCallback(
    (s: string, sf: string) => {
      setLoading(true);
      adminQuotesApi
        .getQuotes({ status: sf, search: s, page: 1, limit: 50 })
        .then((res) => setQuotes(res?.quotes ?? []))
        .catch(() => setQuotes([]))
        .finally(() => setLoading(false));
    },
    []
  );

  useEffect(() => {
    loadQuotes(search, statusFilter);
  }, [statusFilter, loadQuotes]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => loadQuotes(val, statusFilter), 300);
  };

  const handleReply = async () => {
    if (!replyTarget) return;
    setSubmitting(true);
    await adminQuotesApi
      .updateStatus(replyTarget.id, "REPLIED", replyText)
      .catch(() => null);
    setReplyTarget(null);
    setReplyText("");
    setSubmitting(false);
    loadQuotes(search, statusFilter);
  };

  const handleClose = async (q: AdminQuoteRequest) => {
    await adminQuotesApi.updateStatus(q.id, "CLOSED", "").catch(() => null);
    loadQuotes(search, statusFilter);
  };

  const statusLabel = (s: AdminQuoteRequest["status"]) =>
    s === "REPLIED" ? qd.statusReplied : s === "CLOSED" ? qd.statusClosed : qd.statusPending;

  const statusClass = (s: AdminQuoteRequest["status"]) =>
    s === "REPLIED"
      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
      : s === "CLOSED"
      ? "bg-slate-100 text-slate-600 border-slate-200"
      : "bg-sky-100 text-sky-700 border-sky-200";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black text-slate-900">{qd.title}</h1>
        <p className="text-xs text-slate-500 mt-0.5">{qd.subtitle}</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="bg-white px-3 py-2 rounded-lg border border-slate-300 focus-within:border-sky-600 flex items-center gap-2 max-w-xs w-full transition">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder={qd.searchPlaceholder}
            className="w-full text-xs outline-none bg-transparent text-slate-900 placeholder-slate-400"
          />
        </div>
        <div className="flex items-center gap-2 border-b border-slate-200">
          {STATUS_FILTERS.map((sf) => (
            <button
              key={sf}
              type="button"
              onClick={() => setStatusFilter(sf)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-bold border-b-2 -mb-px transition ${
                statusFilter === sf
                  ? "border-sky-600 text-sky-700"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {sf === "ALL" ? qd.allStatuses : sf === "PENDING" ? qd.statusPending : sf === "REPLIED" ? qd.statusReplied : qd.statusClosed}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{qd.colDate}</th>
                <th className="py-3 px-4">{qd.colGarage}</th>
                <th className="py-3 px-4">{qd.colVehicle}</th>
                <th className="py-3 px-4 max-w-[220px]">{qd.colParts}</th>
                <th className="py-3 px-4">{qd.colImages}</th>
                <th className="py-3 px-4">{qd.colStatus}</th>
                <th className="py-3 px-4 text-right">{qd.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <span className="inline-block w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                  </td>
                </tr>
              ) : quotes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">{qd.empty}</td>
                </tr>
              ) : (
                quotes.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/80 transition align-top">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono font-bold text-sky-700 block">#{q.code}</span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(q.createdAt).toLocaleDateString("vi-VN")}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold block">{q.garageName}</span>
                      <span className="text-[10px] text-slate-500">{q.phone}</span>
                      {q.isUrgent && (
                        <span className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                          <Truck className="h-3 w-3" />{qd.urgentBadge}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-[140px] truncate">{q.vehicleInfo || "—"}</td>
                    <td className="py-3 px-4 max-w-[220px]">
                      <p className="line-clamp-3 text-slate-700">{q.partList}</p>
                    </td>
                    <td className="py-3 px-4">
                      {q.imageUrls.length > 0 ? (
                        <div className="flex flex-col gap-1">
                          {q.imageUrls.map((url, i) => (
                            <a
                              key={i}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sky-600 hover:underline text-[11px]"
                            >
                              {qd.viewImages} {i + 1}
                            </a>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusClass(q.status)}`}>
                        {statusLabel(q.status)}
                      </span>
                      {q.adminReply && (
                        <p className="text-[10px] text-slate-500 mt-1 max-w-[160px] line-clamp-2 italic">
                          {q.adminReply}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {q.status !== "CLOSED" && (
                          <button
                            type="button"
                            onClick={() => { setReplyTarget(q); setReplyText(q.adminReply ?? ""); }}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold transition"
                          >
                            {qd.replyBtn}
                          </button>
                        )}
                        {q.status === "REPLIED" && (
                          <button
                            type="button"
                            onClick={() => handleClose(q)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 text-[11px] font-bold transition"
                          >
                            {qd.closeBtn}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reply Modal */}
      {replyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">{qd.replyModalTitle}</h3>
              <button type="button" onClick={() => setReplyTarget(null)} className="p-1 rounded-lg hover:bg-slate-100 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl">
              <p className="font-bold">{replyTarget.garageName} — {replyTarget.phone}</p>
              <p className="mt-1 text-slate-500 line-clamp-3">{replyTarget.partList}</p>
            </div>
            <textarea
              rows={4}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={qd.replyPlaceholder}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-sky-600 text-xs outline-none"
            />
            <button
              type="button"
              onClick={handleReply}
              disabled={submitting || !replyText.trim()}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold transition"
            >
              {qd.sendReply}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
