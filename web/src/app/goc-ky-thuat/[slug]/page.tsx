"use client";

import { formatDate } from "@/lib/formatDate";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  Eye,
  ThumbsUp,
  MessageCircle,
  Send,
  Lock,
  ShoppingBag,
  ShieldCheck,
} from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { getDictionary } from "@/lib/i18n";
import { postsApi, PostDetail, PostComment } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { postCategoryLabel } from "@/features/community/postCategory";
import ImagePicker from "@/features/community/ImagePicker";
import ImageGrid from "@/features/community/ImageGrid";
import { toast } from "@/components/ui/ToastProvider";
import { useFeature } from "@/features/settings/useFeature";

// Backend caps comments at 1500 bytes; 3 bytes is the worst case per Vietnamese char.
const COMMENT_MAX_CHARS = 500;
// Public Article Detail page: anyone can read; authenticated users can post comments.
export default function CommunityPostDetailPage() {
  const b2b = useFeature("b2b_garage");
  const router = useRouter();
  const params = useParams();
  const slug = String(params?.slug || "");
  const dict = getDictionary("vi");
  const { user, isLoading: authLoading, fetchUser, logout } = useAuth();
  const { cartCount } = useCart();

  const [detail, setDetail] = useState<PostDetail | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [likesCount, setLikesCount] = useState(0);
  const [likedByMe, setLikedByMe] = useState(false);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState("");
  const [commentImages, setCommentImages] = useState<string[]>([]);
  const [replyImages, setReplyImages] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    postsApi
      .getBySlug(slug)
      .then((res) => {
        setDetail(res);
        setComments(res.comments || []);
        setLikesCount(res.post.likesCount || 0);
        setLikedByMe(Boolean(res.post.likedByMe));
      })
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleLike = async () => {
    try {
      const res = await postsApi.like(slug);
      setLikesCount(res.likesCount);
      setLikedByMe(res.liked);
    } catch {}
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!commentText.trim() && !commentImages.length) || submitting) return;
    setSubmitting(true);
    try {
      const res = await postsApi.addComment(slug, commentText.trim(), undefined, commentImages);
      if (res.comment) {
        setComments((prev) => [...prev, res.comment]);
        setCommentText("");
        setCommentImages([]);
        toast.success(dict.communityPage.commentSuccess);
      }
    } catch {
      toast.error(dict.communityPage.commentError);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    if ((!replyText.trim() && !replyImages.length) || replySubmitting) return;
    setReplySubmitting(true);
    try {
      const res = await postsApi.addComment(slug, replyText.trim(), parentId, replyImages);
      if (res.comment) {
        setComments((prev) => [...prev, res.comment]);
        setReplyText("");
        setReplyImages([]);
        setReplyingToId(null);
        toast.success(dict.communityPage.commentSuccess);
      }
    } catch {
      toast.error(dict.communityPage.commentError);
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleToggleCommentLike = async (commentId: string) => {
    try {
      const res = await postsApi.likeComment(commentId);
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId ? { ...c, likesCount: res.likesCount, likedByMe: res.liked } : c
        )
      );
    } catch {}
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        dict={dict}
        user={user}
        isLoading={authLoading}
        logout={logout}
        activeCarFilter=""
        onOpenProfile={() => router.push("/ho-so")}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <nav aria-label="Breadcrumb" className="crumbs">
          <Link href="/" className="hover:text-sky-600 transition font-medium">
            {dict.nav.home}
          </Link>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <Link href="/goc-ky-thuat" className="hover:text-sky-600 transition font-medium">
            {dict.megaNav.community}
          </Link>
          {detail?.post.title && (
            <>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <span title={detail.post.title} className="font-bold text-slate-900">{detail.post.title}</span>
            </>
          )}
        </nav>

        <Link
          href="/goc-ky-thuat"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-sky-700 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{dict.communityPage.backToList}</span>
        </Link>

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-xs text-slate-500">
            {dict.auth.loading}
          </div>
        ) : !detail ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-xs text-slate-500">
            {dict.communityPage.postNotFound}
          </div>
        ) : (
          <>
            <article className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sky-600 overflow-hidden">
              {detail.post.coverImageUrl && (
                <img
                  src={detail.post.coverImageUrl}
                  alt={detail.post.title}
                  className="w-full max-h-96 object-cover"
                />
              )}

              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 font-bold uppercase tracking-wider text-[11px]">
                    {postCategoryLabel(detail.post.category, dict.communityPage)}
                  </span>
                  <div className="flex items-center gap-4 text-slate-500 font-mono text-[11px]">
                    <span>{detail.post.authorName}</span>
                    <span>{formatDate(detail.post.createdAt)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" /> {detail.post.viewsCount}
                    </span>
                  </div>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight break-words">
                  {detail.post.title}
                </h1>

                {detail.post.videoUrl && (
                  <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
                    <video src={detail.post.videoUrl} controls className="w-full max-h-[420px]" />
                  </div>
                )}

                <div className="prose prose-slate max-w-none text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">
                  {(detail.post.content || "").replace(/\\n/g, "\n")}
                </div>
                <ImageGrid urls={detail.post.imageUrls} />

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleLike}
                    aria-label={likedByMe ? dict.communityPage.likedBtn : dict.communityPage.helpfulBtn}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-mono font-bold text-xs transition cursor-pointer ${
                      likedByMe
                        ? "bg-sky-600 hover:bg-sky-700 text-white"
                        : "bg-slate-100 hover:bg-sky-50 text-slate-600 hover:text-sky-700"
                    }`}
                  >
                    <ThumbsUp className={`h-4 w-4 ${likedByMe ? "fill-current" : ""}`} />
                    <span>{likesCount}</span>
                  </button>
                  <span className="text-xs text-slate-500 font-mono inline-flex items-center gap-1.5">
                    <MessageCircle className="h-4 w-4" />
                    {comments.length} {dict.communityPage.comments}
                  </span>
                </div>
              </div>
            </article>

            {/* Tagged Recommended Parts */}
            {detail.recommendedProducts && detail.recommendedProducts.length > 0 && (
              <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-xs">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                  <ShoppingBag className="h-4 w-4 text-sky-600" />
                  <span>{dict.communityPage.recommendedParts}</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detail.recommendedProducts.map((p) => (
                    <Link
                      key={p.id}
                      href={`/phu-tung/${p.slug}`}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-sky-300 hover:bg-sky-50/40 transition"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] font-bold text-sky-700 block">
                          OEM: {p.oem_number}
                        </span>
                        <span className="font-bold text-xs text-slate-900 block line-clamp-2 break-words">
                          {p.name}
                        </span>
                        <span className="font-black text-xs text-emerald-700">
                          {formatVnd(p.retail_price)}
                        </span>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] font-bold shrink-0 whitespace-nowrap">
                        {dict.communityPage.viewProduct}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Discussion & Comments (Public to read, Login required to post) */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 shadow-xs">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-sky-600" />
                <span>
                  {dict.communityPage.commentsTitle} ({comments.length})
                </span>
              </h2>

              {user ? (
                <form onSubmit={handleCommentSubmit} className="space-y-3">
                  <textarea
                    rows={3}
                    required={!commentImages.length}
                    maxLength={COMMENT_MAX_CHARS}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={dict.communityPage.commentPlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs outline-hidden focus:border-sky-500 focus:bg-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ImagePicker urls={commentImages} max={4} onChange={setCommentImages} />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{dict.communityPage.sendComment}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-slate-700 font-medium">
                    <Lock className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>{dict.communityPage.loginPrompt}</span>
                  </div>
                  <Link
                    href={`/dang-nhap?redirect=/goc-ky-thuat/${encodeURIComponent(slug)}`}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 transition"
                  >
                    {dict.communityPage.loginBtn}
                  </Link>
                </div>
              )}

              <div className="space-y-3">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4">
                    {dict.communityPage.noComments}
                  </p>
                ) : (
                  comments
                    .filter((c) => !c.parentId)
                    .map((c) => {
                      const replies = comments.filter((r) => r.parentId === c.id);
                      const renderCard = (item: PostComment, allowReply: boolean) => {
                        const roleLabel =
                          item.authorRole === "ADMIN"
                            ? dict.communityPage.roleAdmin
                            : item.authorRole === "GARAGE" && b2b
                            ? dict.communityPage.roleGarage
                            : item.authorRole === "SELLER"
                            ? dict.communityPage.roleSeller
                            : dict.communityPage.roleCustomer;
                        return (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900">{item.authorName}</span>
                                <span
                                  className={`inline-flex items-center gap-1 whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                    item.authorRole === "ADMIN"
                                      ? "bg-sky-100 text-sky-800"
                                      : item.authorRole === "GARAGE" && b2b
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  {item.authorRole === "ADMIN" && <ShieldCheck className="h-3 w-3" />}
                                  {roleLabel}
                                </span>
                              </div>
                              <span className="text-[10px] font-mono text-slate-500">
                                {new Date(item.createdAt).toLocaleString("vi-VN")}
                              </span>
                            </div>
                            <p className="text-slate-700 leading-relaxed break-words whitespace-pre-line">{item.content}</p>
                            <ImageGrid urls={item.imageUrls} />
                            <div className="flex items-center gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => handleToggleCommentLike(item.id)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] transition cursor-pointer ${
                                  item.likedByMe
                                    ? "bg-sky-600 text-white"
                                    : "text-slate-500 hover:bg-slate-200/70 hover:text-sky-600"
                                }`}
                              >
                                <ThumbsUp className={`h-3 w-3 ${item.likedByMe ? "fill-current" : ""}`} />
                                <span>{item.likesCount || 0}</span>
                              </button>
                              {allowReply && user && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingToId(replyingToId === item.id ? null : item.id);
                                    setReplyText("");
                                  }}
                                  className="text-[11px] font-bold text-slate-500 hover:text-sky-700 cursor-pointer"
                                >
                                  {dict.communityPage.replyBtn}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      };

                      return (
                        <div key={c.id} className="space-y-2">
                          {renderCard(c, true)}

                          {replyingToId === c.id && user && (
                            <form
                              onSubmit={(e) => handleReplySubmit(e, c.id)}
                              className="ml-6 pl-4 border-l border-slate-200 flex flex-wrap items-center gap-2"
                            >
                              <input
                                type="text"
                                required={!replyImages.length}
                                maxLength={COMMENT_MAX_CHARS}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder={`${dict.communityPage.replyingTo} ${c.authorName}...`}
                                className="min-w-0 flex-1 basis-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-sky-600"
                              />
                              <ImagePicker urls={replyImages} max={4} onChange={setReplyImages} />
                              <button
                                type="submit"
                                disabled={replySubmitting}
                                className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {dict.communityPage.replyBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => setReplyingToId(null)}
                                className="px-2.5 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                              >
                                {dict.communityPage.cancelBtn}
                              </button>
                            </form>
                          )}

                          {replies.length > 0 && (
                            <div className="ml-6 pl-4 border-l border-slate-200 space-y-2">
                              {replies.map((r) => renderCard(r, false))}
                            </div>
                          )}
                        </div>
                      );
                    })
                )}
              </div>
            </section>
          </>
        )}
      </main>

      <Footer dict={dict} />
    </div>
  );
}
