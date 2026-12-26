"use client";
import { formatDate } from "@/lib/formatDate";
import RowActionMenu from "@/components/ui/RowActionMenu";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ExternalLink,
  Search,
  Truck,
  X,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { adminQuotesApi, type AdminQuoteRequest } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";
import { ModalOverlay } from "@/components/ui/ModalOverlay";

interface QuotesManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

const STATUS_FILTERS = ["ALL", "PENDING", "REPLIED", "CLOSED"] as const;

// QuotesManager renders the B2B quote inbox, detail view with image gallery, and reply actions.
export default function QuotesManager({ dict }: QuotesManagerProps) {
  const qd = dict.quotes;
  const [quotes, setQuotes] = useState<AdminQuoteRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [selectedQuote, setSelectedQuote] = useState<AdminQuoteRequest | null>(null);
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadQuotes = useCallback((s: string, sf: string) => {
    setLoading(true);
    setLoadFailed(false);
    adminQuotesApi
      .getQuotes({ status: sf, search: s, page: 1, limit: 50 })
      .then((res) => {
        const nextList = res?.quotes ?? [];
        setQuotes(nextList);
        setSelectedQuote((prev) => {
          if (!prev) return null;
          const updated = nextList.find((item) => item.id === prev.id);
          if (updated) {
            setReplyText(updated.adminReply ?? "");
            return updated;
          }
          return prev;
        });
      })
      .catch(() => {
        setQuotes([]);
        setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadQuotes(search, statusFilter);
  }, [statusFilter, loadQuotes]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => loadQuotes(val, statusFilter), 300);
  };

  const openDetail = (q: AdminQuoteRequest) => {
    setSelectedQuote(q);
    setReplyText(q.adminReply ?? "");
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuote || selectedQuote.status === "CLOSED") return;
    const trimmed = replyText.trim();
    if (!trimmed) {
      toast.error(qd.replyRequired);
      return;
    }

    const wasReplied = selectedQuote.status === "REPLIED";
    setSubmitting(true);
    try {
      await adminQuotesApi.updateStatus(selectedQuote.id, "REPLIED", trimmed);
      setSelectedQuote((prev) =>
        prev ? { ...prev, status: "REPLIED", adminReply: trimmed, repliedAt: new Date().toISOString() } : null
      );
      setQuotes((prev) =>
        prev.map((item) =>
          item.id === selectedQuote.id
            ? { ...item, status: "REPLIED", adminReply: trimmed, repliedAt: new Date().toISOString() }
            : item
        )
      );
      setReplyText(trimmed);
      toast.success(wasReplied ? qd.updateReplySuccess : qd.replySuccess);
      loadQuotes(search, statusFilter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : qd.replyError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = async (q: AdminQuoteRequest) => {
    setSubmitting(true);
    try {
      await adminQuotesApi.updateStatus(q.id, "CLOSED", q.adminReply ?? "");
      setSelectedQuote((prev) => (prev && prev.id === q.id ? { ...prev, status: "CLOSED" } : prev));
      setQuotes((prev) => prev.map((item) => (item.id === q.id ? { ...item, status: "CLOSED" } : item)));
      toast.success(qd.closeSuccess);
      loadQuotes(search, statusFilter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : qd.closeError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopen = async (q: AdminQuoteRequest) => {
    const nextStatus: AdminQuoteRequest["status"] = q.adminReply?.trim() ? "REPLIED" : "PENDING";
    setSubmitting(true);
    try {
      await adminQuotesApi.updateStatus(q.id, nextStatus, q.adminReply ?? "");
      setSelectedQuote((prev) => (prev && prev.id === q.id ? { ...prev, status: nextStatus } : prev));
      setQuotes((prev) =>
        prev.map((item) => (item.id === q.id ? { ...item, status: nextStatus } : item))
      );
      toast.success(qd.reopenSuccess);
      loadQuotes(search, statusFilter);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : qd.reopenError);
    } finally {
      setSubmitting(false);
    }
  };

  const statusLabel = (s: AdminQuoteRequest["status"]) =>
    s === "REPLIED" ? qd.statusReplied : s === "CLOSED" ? qd.statusClosed : qd.statusPending;

  const statusClass = (s: AdminQuoteRequest["status"]) =>
    s === "REPLIED"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : s === "CLOSED"
      ? "bg-slate-100 text-slate-600 border-slate-200"
      : "bg-sky-50 text-sky-700 border-sky-200";

  if (selectedQuote) {
    const isReplied = selectedQuote.status === "REPLIED";
    const isClosed = selectedQuote.status === "CLOSED";
    const trimmedReply = replyText.trim();
    const originalReply = (selectedQuote.adminReply ?? "").trim();
    const canSubmitReply =
      !submitting && !isClosed && trimmedReply.length > 0 && (!isReplied || trimmedReply !== originalReply);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedQuote(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{qd.backToList}</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-black text-slate-900 font-mono">
                #{selectedQuote.code}
              </h1>
              <span
                className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusClass(
                  selectedQuote.status
                )}`}
              >
                {statusLabel(selectedQuote.status)}
              </span>
              {selectedQuote.isUrgent && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800">
                  <Truck className="h-3 w-3" />
                  {qd.urgentBadge}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {new Date(selectedQuote.createdAt).toLocaleString("vi-VN")}
            </p>
          </div>

          {selectedQuote.status === "REPLIED" && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleClose(selectedQuote)}
              className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-60 transition"
            >
              {qd.closeBtn}
            </button>
          )}
          {selectedQuote.status === "CLOSED" && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleReopen(selectedQuote)}
              className="min-h-[38px] px-3.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-700 disabled:opacity-60 transition"
            >
              {qd.reopenBtn}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5">
            {/* Quote metadata */}
            <section className="bg-white rounded-lg border border-slate-200 p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">{qd.detailTitle}</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <dt className="text-slate-500 mb-0.5">{qd.colGarage}</dt>
                  <dd className="font-bold text-slate-900">{selectedQuote.garageName}</dd>
                  <dd className="text-slate-600">{selectedQuote.phone}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 mb-0.5">{qd.colVehicle}</dt>
                  <dd className="font-medium text-slate-800">
                    {selectedQuote.vehicleInfo || "—"}
                  </dd>
                </div>
              </dl>

              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs text-slate-500 mb-1.5">{qd.colParts}</p>
                <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                  {selectedQuote.partList}
                </p>
              </div>
            </section>

            {/* Attached image gallery */}
            <section className="bg-white rounded-lg border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">{qd.colImages}</h2>
                <span className="text-xs text-slate-500">{selectedQuote.imageUrls.length}</span>
              </div>
              {selectedQuote.imageUrls.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {selectedQuote.imageUrls.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setLightboxUrl(url)}
                      className="group relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-square hover:border-sky-500 transition text-left"
                    >
                      <img
                        src={url}
                        alt={`${selectedQuote.code}-${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">{qd.noImages}</p>
              )}
            </section>
          </div>

          {/* Reply panel */}
          <form
            onSubmit={handleSendReply}
            className="lg:col-span-5 bg-white rounded-lg border border-slate-200 p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900">{qd.replyModalTitle}</h2>

            {selectedQuote.repliedAt && (
              <p className="text-[11px] text-slate-500">
                {qd.repliedAtLabel}: {new Date(selectedQuote.repliedAt).toLocaleString("vi-VN")}
              </p>
            )}

            <textarea
              rows={6}
              value={replyText}
              disabled={isClosed}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={qd.replyPlaceholder}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 focus:border-sky-600 disabled:bg-slate-50 disabled:text-slate-500 text-sm outline-none"
            />

            {!isClosed && (
              <button
                type="submit"
                disabled={!canSubmitReply}
                className="w-full min-h-[42px] rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold transition"
              >
                {isReplied ? qd.updateReplyBtn : qd.sendReply}
              </button>
            )}
          </form>
        </div>

        {/* Image lightbox */}
        {lightboxUrl && (
          <ModalOverlay onClose={() => setLightboxUrl(null)} className="bg-slate-950/85">
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full flex flex-col items-center gap-3"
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
                alt={selectedQuote.code}
                className="max-h-[75vh] w-auto rounded-lg object-contain bg-slate-900"
              />
              <a
                href={lightboxUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-slate-200 hover:text-white underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{qd.openFullImage}</span>
              </a>
            </div>
          </ModalOverlay>
        )}
      </div>
    );
  }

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
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200">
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
              {sf === "ALL"
                ? qd.allStatuses
                : sf === "PENDING"
                ? qd.statusPending
                : sf === "REPLIED"
                ? qd.statusReplied
                : qd.statusClosed}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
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
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    {loadFailed ? (
                      <span className="inline-flex items-center gap-3 text-rose-700">
                        {qd.loadError}
                        <button
                          type="button"
                          onClick={() => loadQuotes(search, statusFilter)}
                          className="px-3 py-1 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                        >
                          {qd.retry}
                        </button>
                      </span>
                    ) : (
                      qd.empty
                    )}
                  </td>
                </tr>
              ) : (
                quotes.map((q) => (
                  <tr
                    key={q.id}
                    onClick={() => openDetail(q)}
                    className="hover:bg-slate-50/80 transition align-top cursor-pointer"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono font-bold text-sky-700 block">#{q.code}</span>
                      <span className="text-[10px] text-slate-400">
                        {formatDate(q.createdAt)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold block">{q.garageName}</span>
                      <span className="text-[10px] text-slate-500">{q.phone}</span>
                      {q.isUrgent && (
                        <span className="inline-flex items-center gap-0.5 mt-0.5 ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                          <Truck className="h-3 w-3" />
                          {qd.urgentBadge}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-[140px] break-words">
                      {q.vehicleInfo || "—"}
                    </td>
                    <td className="py-3 px-4 max-w-[220px]">
                      <p className="whitespace-pre-line break-words [overflow-wrap:anywhere] text-slate-700">
                        {q.partList}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {q.imageUrls.length > 0 ? (
                        <span className="text-sky-600 font-semibold text-[11px]">
                          {q.imageUrls.length} {qd.colImages.toLowerCase()}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusClass(
                          q.status
                        )}`}
                      >
                        {statusLabel(q.status)}
                      </span>
                      {q.adminReply && (
                        <p className="text-[10px] text-slate-500 mt-1 max-w-[160px] break-words italic">
                          {q.adminReply}
                        </p>
                      )}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <RowActionMenu actions={[{ key: "view", label: qd.viewDetailBtn, onClick: () => openDetail(q) }]} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
