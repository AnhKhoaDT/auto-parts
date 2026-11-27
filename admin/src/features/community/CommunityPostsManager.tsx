"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  MessageSquareText,
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  Search,
  X,
  Save,
  Send,
  ThumbsUp,
  MessageCircle,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import {
  adminPostsApi,
  adminInventoryApi,
  adminMediaApi,
  CommunityPost,
  PostComment,
  AdminProduct,
} from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import { toast } from "@/components/ui/ToastProvider";
import DateRangeFilter, {
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  matchesDateRange,
} from "@/components/ui/DateRangeFilter";

interface CommunityPostsManagerProps {
  dict: ReturnType<typeof getDictionary>;
}

// CommunityPostsManager lets admins publish SEO/marketing articles, tag products, and moderate comments.
export default function CommunityPostsManager({ dict }: CommunityPostsManagerProps) {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [formTitle, setFormTitle] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCategory, setFormCategory] = useState("KY_THUAT");
  const [formExcerpt, setFormExcerpt] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formCoverUrl, setFormCoverUrl] = useState("");
  const [formVideoUrl, setFormVideoUrl] = useState("");
  const [formProductIds, setFormProductIds] = useState<string[]>([]);
  const [formPublished, setFormPublished] = useState(true);

  const [moderatingPost, setModeratingPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [replyText, setReplyText] = useState("");

  const loadPosts = (targetPage = page) => {
    setLoading(true);
    adminPostsApi
      .list({ page: targetPage, limit: 50, search: search.trim() || undefined })
      .then((res) => {
        setPosts(res.items || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    adminInventoryApi.getProducts({ page: 1, limit: 50 }).then((r) => setProducts(r.products || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadPosts(page);
  }, [page]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) setPage(1);
    else loadPosts(1);
  };

  const openCreate = () => {
    setEditingPost(null);
    setFormTitle("");
    setFormSlug("");
    setFormCategory("KY_THUAT");
    setFormExcerpt("");
    setFormContent("");
    setFormCoverUrl("");
    setFormVideoUrl("");
    setFormProductIds([]);
    setFormPublished(true);
    setIsEditorOpen(true);
  };

  const openEdit = (p: CommunityPost) => {
    setEditingPost(p);
    setFormTitle(p.title);
    setFormSlug(p.slug);
    setFormCategory(p.category);
    setFormExcerpt(p.excerpt);
    setFormContent(p.content);
    setFormCoverUrl(p.coverImageUrl || "");
    setFormVideoUrl(p.videoUrl || "");
    setFormProductIds(p.recommendedProductIds || []);
    setFormPublished(p.isPublished);
    setIsEditorOpen(true);
  };

  const handleUpload = async (file: File, target: "image" | "video") => {
    setUploading(true);
    try {
      const res = await adminMediaApi.upload(file, "community");
      if (target === "image") setFormCoverUrl(res.url);
      else setFormVideoUrl(res.url);
      toast.success(dict.inventory.uploadSuccess);
    } catch {
      toast.error(dict.inventory.uploadError);
    } finally {
      setUploading(false);
    }
  };

  const toggleProductTag = (id: string) => {
    setFormProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: formTitle.trim(),
        slug: formSlug.trim(),
        category: formCategory,
        excerpt: formExcerpt.trim(),
        content: formContent.trim(),
        coverImageUrl: formCoverUrl.trim() || undefined,
        videoUrl: formVideoUrl.trim() || undefined,
        recommendedProductIds: formProductIds,
        isPublished: formPublished,
      };
      if (editingPost) {
        await adminPostsApi.update(editingPost.id, payload);
      } else {
        await adminPostsApi.create(payload);
      }
      toast.success(dict.community.savedToast);
      setIsEditorOpen(false);
      loadPosts(page);
    } catch {
      toast.error(dict.community.errorToast);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePost = async (id: string) => {
    if (!window.confirm(dict.community.deleteConfirm)) return;
    try {
      await adminPostsApi.delete(id);
      toast.success(dict.community.deletedToast);
      loadPosts(page);
    } catch {
      toast.error(dict.community.errorToast);
    }
  };

  const openModeration = async (p: CommunityPost) => {
    setModeratingPost(p);
    setReplyText("");
    try {
      const res = await adminPostsApi.listComments(p.id);
      setComments(res.comments || []);
    } catch {
      setComments([]);
    }
  };

  const handleReplyAsAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moderatingPost || !replyText.trim()) return;
    try {
      const res = await adminPostsApi.replyAsAdmin(moderatingPost.slug, replyText.trim());
      if (res.comment) {
        setComments((prev) => [...prev, res.comment]);
        setReplyText("");
        toast.success(dict.community.replySuccess);
        loadPosts(page);
      }
    } catch {
      toast.error(dict.community.errorToast);
    }
  };

  const handleToggleHideComment = async (id: string) => {
    try {
      await adminPostsApi.toggleHideComment(id);
      setComments((prev) => prev.map((c) => (c.id === id ? { ...c, isHidden: !c.isHidden } : c)));
      toast.info(dict.community.moderatedToast);
    } catch {
      toast.error(dict.community.errorToast);
    }
  };

  const handleDeleteComment = async (id: string) => {
    try {
      await adminPostsApi.deleteComment(id);
      setComments((prev) => prev.filter((c) => c.id !== id));
      toast.success(dict.community.deletedToast);
      loadPosts(page);
    } catch {
      toast.error(dict.community.errorToast);
    }
  };

  const filteredPosts = posts.filter((p) => {
    if (categoryFilter !== "ALL" && p.category !== categoryFilter) return false;
    if (statusFilter === "PUBLISHED" && !p.isPublished) return false;
    if (statusFilter === "DRAFT" && p.isPublished) return false;
    if (!matchesDateRange(p.createdAt, dateRange)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <MessageSquareText className="h-6 w-6 text-sky-600" />
            <span>{dict.community.title}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{dict.community.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{dict.community.createPost}</span>
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 max-w-md">
            <div className="bg-white px-3 py-2 rounded-lg border border-slate-300 focus-within:border-sky-600 flex items-center gap-2 flex-1 transition">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.community.searchPlaceholder}
                className="w-full border-0 outline-none focus:outline-none focus:ring-0 bg-transparent text-xs text-slate-800"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              {dict.audit.searchBtn}
            </button>
          </form>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">{dict.filters.allCategories}</option>
            <option value="KY_THUAT">KY_THUAT</option>
            <option value="BAO_DUONG">BAO_DUONG</option>
            <option value="XE_DIEN">XE_DIEN</option>
            <option value="KHUYEN_MAI">KHUYEN_MAI</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">{dict.filters.allStatuses}</option>
            <option value="PUBLISHED">{dict.filters.published}</option>
            <option value="DRAFT">{dict.filters.draft}</option>
          </select>
        </div>

        <DateRangeFilter value={dateRange} onChange={setDateRange} labels={dict.filters} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">{dict.community.colTitle}</th>
                <th className="py-3 px-4">{dict.community.colCategory}</th>
                <th className="py-3 px-4">{dict.community.colStats}</th>
                <th className="py-3 px-4">{dict.community.colStatus}</th>
                <th className="py-3 px-4 text-right">{dict.community.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    {dict.auth.loading}
                  </td>
                </tr>
              ) : filteredPosts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    {dict.community.empty}
                  </td>
                </tr>
              ) : (
                filteredPosts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4 max-w-md">
                      <span className="font-bold text-slate-900 block">{p.title}</span>
                      <span className="text-[10px] font-mono text-slate-400">/{p.slug}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] font-bold text-sky-700">
                      {p.category}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" /> {p.viewsCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ThumbsUp className="h-3 w-3" /> {p.likesCount}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sky-700 font-bold">
                          <MessageCircle className="h-3 w-3" /> {p.commentCount}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          p.isPublished
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {p.isPublished ? dict.community.published : dict.community.draft}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/community/${p.id}`}
                          title={dict.community.viewDetail}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px]"
                        >
                          <Eye className="h-3.5 w-3.5 text-sky-600" />
                          <span>{dict.community.viewDetail}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => openModeration(p)}
                          className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold text-[11px] cursor-pointer"
                        >
                          {dict.community.commentsBtn} ({p.commentCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePost(p.id)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          limit={50}
          onPageChange={setPage}
          labelShowing={dict.pagination.showing}
          labelPrev={dict.pagination.prev}
          labelNext={dict.pagination.next}
        />
      </div>

      {/* Create / Edit Article Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePost}
            className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900">
                {editingPost ? dict.community.editPost : dict.community.createPost}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.community.fieldTitle}</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.community.colCategory}</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white font-bold"
                >
                  <option value="KY_THUAT">KY_THUAT</option>
                  <option value="BAO_DUONG">BAO_DUONG</option>
                  <option value="XE_DIEN">XE_DIEN</option>
                  <option value="KHUYEN_MAI">KHUYEN_MAI</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">{dict.community.fieldSlug}</label>
                <input
                  type="text"
                  value={formSlug}
                  onChange={(e) => setFormSlug(e.target.value)}
                  placeholder="tu-dong-sinh-neu-de-trong"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.community.fieldExcerpt}</label>
                <input
                  type="text"
                  value={formExcerpt}
                  onChange={(e) => setFormExcerpt(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.community.fieldContent}</label>
                <textarea
                  rows={6}
                  required
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldImageUrl}</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={formCoverUrl}
                    onChange={(e) => setFormCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                  <label className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">
                    <span>{uploading ? dict.inventory.uploading : dict.inventory.uploadBtn}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUpload(f, "image");
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">{dict.inventory.fieldVideoUrl}</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={formVideoUrl}
                    onChange={(e) => setFormVideoUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 font-mono"
                  />
                  <label className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">
                    <span>{uploading ? dict.inventory.uploading : dict.inventory.uploadBtn}</span>
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUpload(f, "video");
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1.5">{dict.community.tagProducts}</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl border border-slate-200 bg-slate-50">
                  {products.map((prod) => (
                    <label key={prod.id} className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formProductIds.includes(prod.id)}
                        onChange={() => toggleProductTag(prod.id)}
                      />
                      <span className="truncate font-medium">
                        [{prod.oem_number}] {prod.name}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2 flex items-center gap-2">
                <input
                  id="post-published"
                  type="checkbox"
                  checked={formPublished}
                  onChange={(e) => setFormPublished(e.target.checked)}
                />
                <label htmlFor="post-published" className="font-bold text-slate-700 cursor-pointer">
                  {dict.community.publishNow}
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer"
              >
                {dict.analytics.closeModal}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{dict.community.savePost}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Comment Moderation & Technician Reply Modal */}
      {moderatingPost && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[88vh] flex flex-col text-xs">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900">{dict.community.moderationTitle}</h3>
                <p className="text-slate-500 mt-0.5 line-clamp-1">{moderatingPost.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setModeratingPost(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto my-4 space-y-2.5 flex-1 pr-1">
              {comments.length === 0 ? (
                <p className="text-center text-slate-400 py-8">{dict.community.noComments}</p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className={`p-3 rounded-2xl border ${
                      c.isHidden ? "bg-slate-100/80 border-slate-200 opacity-60" : "bg-slate-50 border-slate-200"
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
                          {c.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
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
                    <p className="text-slate-700 leading-relaxed">{c.content}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleReplyAsAdmin} className="flex gap-2 pt-3 border-t border-slate-100">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={dict.community.replyPlaceholder}
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{dict.community.replyBtn}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
