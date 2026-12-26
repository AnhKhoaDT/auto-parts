"use client";

import { formatDate } from "@/lib/formatDate";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Search, Eye, ThumbsUp, MessageCircle, ArrowRight, Video, ChevronRight } from "lucide-react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { getDictionary } from "@/lib/i18n";
import { postsApi, CommunityPost } from "@/lib/api";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { toast } from "@/components/ui/ToastProvider";
import { postCategoryLabel } from "@/features/community/postCategory";
import PostComposer from "@/features/community/PostComposer";

// Public Technical Forum & Editorial Blog listing page (readable without login).
export default function CommunityListPage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const { user, isLoading: authLoading, fetchUser, logout } = useAuth();
  const { cartCount } = useCart();

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const [writing, setWriting] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  // The author's own list is small, so category and search narrow it in the browser.
  const loadPosts = (cat = category, q = search, mine = onlyMine) => {
    setLoading(true);
    const term = q.trim().toLowerCase();
    const request = mine
      ? postsApi.mine().then((res) =>
          res.items
            .filter((p) => (cat === "ALL" || p.category === cat) && `${p.title} ${p.excerpt}`.toLowerCase().includes(term))
            .map((p) => ({ ...p, commentCount: p.commentCount ?? 0 })),
        )
      : postsApi.list({ category: cat, search: term || undefined, page: 1, limit: 24 }).then((res) => res.items || []);
    request
      .then(setPosts)
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPosts(category, search);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const showMine = (mine: boolean) => {
    setOnlyMine(mine);
    loadPosts(category, search, mine);
  };

  const removePost = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    if (!window.confirm(dict.communityPage.deleteConfirm)) return;
    try {
      await postsApi.remove(id);
      setPosts((prev) => prev.filter((p) => p.id !== id));
    } catch {
      toast.error(dict.communityPage.postError);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadPosts(category, search);
  };

  const handleToggleLike = async (e: React.MouseEvent, slug: string) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const res = await postsApi.like(slug);
      setPosts((prev) =>
        prev.map((item) =>
          item.slug === slug
            ? { ...item, likesCount: res.likesCount, likedByMe: res.liked }
            : item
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <nav aria-label="Breadcrumb" className="crumbs">
          <Link href="/" className="hover:text-sky-600 transition font-medium">
            {dict.nav.home}
          </Link>
          <ChevronRight className="h-3 w-3 text-slate-300" />
          <span className="font-bold text-slate-900">{dict.megaNav.community}</span>
        </nav>

        <div className="border-b border-slate-200 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl border-l-4 border-sky-600 pl-4">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 uppercase tracking-wider">
              <BookOpen className="h-4 w-4" />
              <span>{dict.megaNav.community}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
              {dict.communityPage.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {dict.communityPage.subtitle}
            </p>
          </div>

          <form onSubmit={handleSearch} className="w-full lg:w-80 shrink-0">
            <div className="flex items-center gap-2 bg-white border border-slate-300 focus-within:border-sky-600 rounded-lg px-3 py-2.5 transition">
              <Search className="h-4 w-4 text-slate-500 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={dict.communityPage.searchPlaceholder}
              placeholder={dict.communityPage.searchPlaceholder}
                className="w-full bg-transparent text-xs text-slate-900 border-0 outline-none focus:outline-none focus:ring-0 placeholder:text-slate-500"
              />
            </div>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <>
              <button type="button" onClick={() => setWriting(!writing)} aria-expanded={writing} className={`h-11 rounded-lg border px-4 text-sm font-bold ${writing ? "border-sky-600 bg-sky-600 text-white hover:bg-sky-500" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                {writing ? dict.communityPage.cancelBtn : dict.communityPage.writePost}
              </button>
              <button type="button" onClick={() => showMine(!onlyMine)} aria-pressed={onlyMine} className={`h-11 rounded-lg border px-4 text-sm font-bold ${onlyMine ? "border-sky-600 bg-sky-600 text-white hover:bg-sky-500" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                {dict.communityPage.myPosts}
              </button>
            </>
          ) : (
            <Link href="/dang-nhap?redirect=/goc-ky-thuat" className="inline-flex h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700">
              {dict.communityPage.loginToPost}
            </Link>
          )}
        </div>
        {writing && user && <PostComposer onDone={(slug) => router.push(`/goc-ky-thuat/${slug}`)} />}

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-200">
          {[
            { key: "ALL", label: dict.communityPage.allCategories },
            { key: "KY_THUAT", label: dict.communityPage.catTech },
            { key: "BAO_DUONG", label: dict.communityPage.catMaintenance },
            { key: "XE_DIEN", label: dict.communityPage.catEv },
            { key: "KHUYEN_MAI", label: dict.communityPage.catPromo },
          ].map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap px-1 py-2.5 text-xs font-bold border-b-2 -mb-px transition cursor-pointer ${
                category === c.key
                  ? "border-sky-600 text-sky-700"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Articles Bento Grid */}
        {loading ? (
          <div className="py-16 text-center text-xs text-slate-500">{dict.auth.loading}</div>
        ) : posts.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-xs text-slate-500">
            {onlyMine ? dict.communityPage.myEmpty : dict.communityPage.empty}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {posts.map((post) => (
              <Link
                key={post.id}
                href={`/goc-ky-thuat/${post.slug}`}
                // A hidden article has no public page, so its card must not navigate.
                onClick={post.isPublished ? undefined : (e) => e.preventDefault()}
                aria-disabled={!post.isPublished}
                className="group bg-white rounded-lg border border-slate-200 overflow-hidden hover:border-slate-400 transition flex flex-col justify-between"
              >
                <div>
                  {post.coverImageUrl && (
                    <div className="relative h-44 bg-slate-100 overflow-hidden">
                      <img
                        src={post.coverImageUrl}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {post.videoUrl && (
                        <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-950/80 text-white text-[10px] font-bold">
                          <Video className="h-3 w-3 text-sky-400" />
                          <span>VIDEO</span>
                        </span>
                      )}
                    </div>
                  )}

                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate font-bold">{post.authorName}</span>
                      {onlyMine && (
                        <button type="button" onClick={(e) => removePost(e, post.id)} className="shrink-0 font-bold text-rose-600">
                          {dict.communityPage.deletePost}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700">
                        {postCategoryLabel(post.category, dict.communityPage)}
                      </span>
                      <span className="text-slate-500 font-mono">
                        {formatDate(post.createdAt)}
                      </span>
                    </div>

                    {!post.isPublished && (
                      <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">
                        {dict.communityPage.hiddenPost}
                      </p>
                    )}
                    <h2 className="text-base font-black text-slate-900 group-hover:text-sky-700 transition leading-snug break-words">
                      {post.title}
                    </h2>

                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed break-words">
                      {post.excerpt}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <div className="flex items-center gap-2 font-mono">
                    <span className="inline-flex items-center gap-1 px-1.5 py-1">
                      <Eye className="h-3.5 w-3.5" /> {post.viewsCount}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleToggleLike(e, post.slug)}
                      aria-label={post.likedByMe ? dict.communityPage.likedBtn : dict.communityPage.helpfulBtn}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-mono transition cursor-pointer ${
                        post.likedByMe
                          ? "bg-sky-600 text-white"
                          : "hover:bg-slate-100 text-slate-500 hover:text-sky-600"
                      }`}
                    >
                      <ThumbsUp className={`h-3.5 w-3.5 ${post.likedByMe ? "fill-current" : ""}`} />
                      <span>{post.likesCount}</span>
                    </button>
                    <span className="inline-flex items-center gap-1 px-1.5 py-1">
                      <MessageCircle className="h-3.5 w-3.5" /> {post.commentCount}
                    </span>
                  </div>
                  {post.isPublished && (
                    <span className="font-bold text-sky-600 inline-flex items-center gap-1">
                      <span>{dict.communityPage.readMore}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer dict={dict} />
    </div>
  );
}
