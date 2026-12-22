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
import { postCategoryLabel } from "@/features/community/postCategory";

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
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const loadPosts = (cat = category, q = search) => {
    setLoading(true);
    postsApi
      .list({ category: cat, search: q.trim() || undefined, page: 1, limit: 24 })
      .then((res) => setPosts(res.items || []))
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPosts(category, search);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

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

        {/* Category Filter Tabs */}
        <div className="flex flex-nowrap items-center gap-4 overflow-x-auto scroll-fade border-b border-slate-200">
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
            {dict.communityPage.empty}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {posts.map((post) => (
              <Link
                key={post.id}
                href={`/goc-ky-thuat/${post.slug}`}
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
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700">
                        {postCategoryLabel(post.category, dict.communityPage)}
                      </span>
                      <span className="text-slate-500 font-mono">
                        {formatDate(post.createdAt)}
                      </span>
                    </div>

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
                  <span className="font-bold text-sky-600 inline-flex items-center gap-1">
                    <span>{dict.communityPage.readMore}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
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
