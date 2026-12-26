"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  ThumbsUp,
  MessageCircle,
  Trash2,
  Send,
  ExternalLink,
  Video,
  Package,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAdminAuth } from "@/features/auth/useAdminAuth";
import { adminPostsApi, AdminPostDetail, signInPath } from "@/lib/api";
import { toast } from "@/components/ui/ToastProvider";

// AdminPostDetailPage renders a dedicated workspace page for inspecting an article, likers, and comments.
export default function AdminPostDetailPage() {
  const params = useParams();
  const router = useRouter();
  const postId = String(params?.id || "");
  const dict = getDictionary("vi");
  const { admin, isLoading: authLoading, hydrateFromCache, fetchAdmin } = useAdminAuth();

  const [detail, setDetail] = useState<AdminPostDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  const loadDetail = () => {
    if (!postId) return;
    setLoading(true);
    adminPostsApi
      .getDetail(postId)
      .then((res) => setDetail(res))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    hydrateFromCache();
    const signIn = signInPath();
    fetchAdmin().then((res) => {
      if (!res) {
        window.location.replace(signIn);
      }
    });
  }, [hydrateFromCache, fetchAdmin]);

  useEffect(() => {
    if (admin && postId) {
      loadDetail();
    }
  }, [admin, postId]);

  const handleToggleHideComment = async (commentId: string) => {
    try {
      await adminPostsApi.toggleHideComment(commentId);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.map((c) =>
                c.id === commentId ? { ...c, isHidden: !c.isHidden } : c
              ),
            }
          : prev
      );
      toast.info(dict.community.moderatedToast);
    } catch {
      toast.error(dict.community.errorToast);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await adminPostsApi.deleteComment(commentId);
      setDetail((prev) =>
        prev
          ? { ...prev, comments: prev.comments.filter((c) => c.id !== commentId) }
          : prev
      );
      toast.success(dict.community.deletedToast);
    } catch {
      toast.error(dict.community.errorToast);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !replyText.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await adminPostsApi.replyAsAdmin(detail.post.slug, replyText.trim());
      if (res.comment) {
        setDetail((prev) =>
          prev ? { ...prev, comments: [...prev.comments, res.comment] } : prev
        );
        setReplyText("");
        toast.success(dict.community.replySuccess);
      }
    } catch {
      toast.error(dict.community.errorToast);
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || (!admin && loading)) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center text-xs text-slate-500">
        {dict.auth.loading}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/?tab=community"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{dict.community.backToList}</span>
            </Link>
            <span className="text-xs font-bold text-slate-400 truncate hidden sm:inline">
              {detail?.post.title || dict.community.detailTitle}
            </span>
          </div>

          {detail && (
            <button
              type="button"
              onClick={() => {
                const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
                window.open(`http://${host}:3000/goc-ky-thuat/${detail.post.slug}`, "_blank");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              <span>Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-xs text-slate-400">
            {dict.auth.loading}
          </div>
        ) : !detail ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-3">
            <p className="text-xs text-slate-500">{dict.community.notFound}</p>
            <button
              type="button"
              onClick={() => router.push("/?tab=community")}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              {dict.community.backToList}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Full Article Content & Tagged Products */}
            <div className="lg:col-span-7 space-y-5">
              <article className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                {detail.post.coverImageUrl && (
                  <img
                    src={detail.post.coverImageUrl}
                    alt={detail.post.title}
                    className="w-full max-h-80 object-cover border-b border-slate-200"
                  />
                )}

                <div className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-mono font-bold text-[11px]">
                        {detail.post.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                          detail.post.isPublished
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {detail.post.isPublished
                          ? dict.community.published
                          : dict.community.draft}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      /{detail.post.slug}
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
                    {detail.post.title}
                  </h1>

                  <div className="flex flex-wrap gap-4 text-[11px] text-slate-500 pb-3 border-b border-slate-100">
                    <span>
                      {dict.community.authorLabel}:{" "}
                      <strong className="text-slate-800">{detail.post.authorName}</strong>
                    </span>
                    <span>
                      {dict.community.createdAtLabel}:{" "}
                      <strong className="font-mono text-slate-800">
                        {new Date(detail.post.createdAt).toLocaleString("vi-VN")}
                      </strong>
                    </span>
                  </div>

                  {detail.post.videoUrl && (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <Video className="h-4 w-4 text-sky-600 shrink-0" />
                      <a
                        href={detail.post.videoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-700 font-mono truncate hover:underline"
                      >
                        {detail.post.videoUrl}
                      </a>
                    </div>
                  )}

                  {detail.post.excerpt && (
                    <p className="text-xs text-slate-600 italic leading-relaxed">
                      {detail.post.excerpt}
                    </p>
                  )}

                  <div className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed bg-slate-50 p-4 rounded-lg border border-slate-200">
                    {detail.post.content.replace(/\\n/g, "\n")}
                  </div>
                  <div>
                    {detail.post.imageUrls?.map((url) => (
                          <a key={url} href={url} target="_blank" rel="noreferrer" className="mr-2 mt-2 inline-block">
                            <img src={url} alt="" className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
                          </a>
                        ))}
                  </div>
                </div>
              </article>

              {detail.recommendedProducts.length > 0 && (
                <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                  <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Package className="h-4 w-4 text-sky-600" />
                    <span>{dict.community.taggedProducts}</span>
                  </h2>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detail.recommendedProducts.map((rp) => (
                      <div key={rp.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-bold text-slate-900 block">{rp.name}</span>
                          <span className="font-mono text-[10px] text-slate-500">
                            OEM: {rp.oem_number}
                          </span>
                        </div>
                        <span className="font-bold text-emerald-700 shrink-0">
                          {formatVnd(rp.retail_price)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Stats, Likers & Comments Moderation */}
            <div className="lg:col-span-5 space-y-5">
              {/* Engagement Summary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5 text-slate-400" />
                    {dict.community.viewsLabel}
                  </span>
                  <span className="text-xl font-black text-slate-900 block mt-1 font-mono">
                    {detail.post.viewsCount}
                  </span>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                    <ThumbsUp className="h-3.5 w-3.5 text-sky-600" />
                    {dict.community.likesLabel}
                  </span>
                  <span className="text-xl font-black text-sky-700 block mt-1 font-mono">
                    {detail.post.likesCount}
                  </span>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <span className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                    {dict.community.commentsLabel}
                  </span>
                  <span className="text-xl font-black text-emerald-700 block mt-1 font-mono">
                    {detail.comments.length}
                  </span>
                </div>
              </div>

              {/* Likers List */}
              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ThumbsUp className="h-4 w-4 text-sky-600" />
                  <span>
                    {dict.community.tabLikes} ({detail.likes.length})
                  </span>
                </h2>
                {detail.likes.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    {dict.community.noLikes}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-64 overflow-y-auto">
                    {detail.likes.map((l) => (
                      <div key={l.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block truncate">
                            {l.isGuest ? dict.community.guestLiker : l.userName}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            {!l.isGuest && (
                              <span className="text-[11px] text-slate-500 truncate">
                                {l.userEmail}
                              </span>
                            )}
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              {l.isGuest ? "GUEST" : l.userRole}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {new Date(l.createdAt).toLocaleString("vi-VN")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Comments Moderation & Reply */}
              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-sky-600" />
                  <span>
                    {dict.community.tabComments} ({detail.comments.length})
                  </span>
                </h2>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {detail.comments.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      {dict.community.noComments}
                    </p>
                  ) : (
                    detail.comments.map((c) => (
                      <div
                        key={c.id}
                        className={`p-3 rounded-lg border text-xs ${
                          c.isHidden
                            ? "bg-slate-100 border-slate-200 opacity-60"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{c.authorName}</span>
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
                              {c.authorRole}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleHideComment(c.id)}
                              className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                              title={c.isHidden ? dict.community.unhide : dict.community.hide}
                            >
                              {c.isHidden ? (
                                <Eye className="h-3.5 w-3.5" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(c.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-slate-700 leading-relaxed break-words">{c.content}</p>
                        {c.imageUrls?.map((url) => (
                          <a key={url} href={url} target="_blank" rel="noreferrer" className="mr-2 mt-2 inline-block">
                            <img src={url} alt="" className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
                          </a>
                        ))}
                        <span className="block text-[10px] font-mono text-slate-400 mt-1">
                          {new Date(c.createdAt).toLocaleString("vi-VN")}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleReply} className="flex gap-2 pt-3 border-t border-slate-100">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={dict.community.replyPlaceholder}
                    className="flex-1 rounded-lg border border-slate-300 focus:border-sky-600 px-3 py-2 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{dict.community.replyBtn}</span>
                  </button>
                </form>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
