"use client";
import { useFeature } from "@/features/settings/useFeature";
import { useHotline } from "@/features/settings/useHotline";
import { useEffect, useMemo, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ChevronRight, Phone, Search } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import CatalogSidebar from "@/features/catalog/CatalogSidebar";
import CatalogProductCard from "@/features/catalog/CatalogProductCard";
import CatalogPagination from "@/features/catalog/CatalogPagination";
import { useCatalogProducts, useCatalogRefs, useFitmentIds } from "@/features/catalog/useCatalogData";
import {
  CatalogFilters,
  PAGE_SIZE,
  SortKey,
  applyClientFilters,
  buildQuery,
  parseFilters,
} from "@/features/catalog/catalogQuery";

function CatalogContent() {
  const dict = getDictionary("vi");
  const cp = dict.catalogPage;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, fetchUser, logout, isLoading: authLoading } = useAuth();
  const { cartCount } = useCart();
  const filters = useMemo(() => parseFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const [searchText, setSearchText] = useState(filters.q);
  const [onlyCompatible, setOnlyCompatible] = useState(false);
  const [activeCar, setActiveCar] = useState("");
  const hotline = useHotline();
  const [headerSearchQuery, setHeaderSearchQuery] = useState("");
  const [headerSearchCategory, setHeaderSearchCategory] = useState("ALL");

  const refs = useCatalogRefs();
  const { products, loading, failed, retry } = useCatalogProducts(filters);
  const fitIds = useFitmentIds(activeCar, refs.vehicles);
  const b2b = useFeature("b2b_garage");
  const isGarage = user?.role === "GARAGE" && b2b;

  useEffect(() => {
    fetchUser();
    setActiveCar(localStorage.getItem("kv_active_car_filter") || "");
  }, [fetchUser]);

  useEffect(() => {
    setSearchText(filters.q);
  }, [filters.q]);

  const update = (patch: Partial<CatalogFilters>) => {
    const next = { ...filters, ...patch, page: patch.page ?? 1 };
    router.replace(`/phu-tung${buildQuery(next)}`, { scroll: false });
  };
  const reset = () => {
    setOnlyCompatible(false);
    router.replace("/phu-tung", { scroll: false });
  };
  const onSearchInput = (patch: Partial<CatalogFilters>) => {
    if (patch.q !== undefined) {
      setSearchText(patch.q);
      return;
    }
    update(patch);
  };

  useEffect(() => {
    if (searchText === filters.q) return;
    const t = setTimeout(() => update({ q: searchText }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const visible = useMemo(
    () => applyClientFilters(products, filters, isGarage, onlyCompatible ? fitIds : null),
    [products, filters, isGarage, onlyCompatible, fitIds]
  );
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const pageItems = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const categoryName = refs.categories.find((c) => c.slug === filters.category)?.name;

  const sorts: [SortKey, string][] = [
    ["NEWEST", cp.sortNewest],
    ["PRICE_ASC", cp.sortPriceAsc],
    ["PRICE_DESC", cp.sortPriceDesc],
  ];

  return (
    <div className="min-h-screen bg-canvas flex flex-col text-slate-900">
      <Header
        dict={dict}
        user={user}
        isLoading={authLoading}
        logout={logout}
        activeCarFilter={activeCar}
        onOpenProfile={() => router.push("/ho-so")}
        cartCount={cartCount}
        searchQuery={headerSearchQuery}
        setSearchQuery={setHeaderSearchQuery}
        searchCategory={headerSearchCategory}
        setSearchCategory={setHeaderSearchCategory}
      />
      <main className="flex-1 mx-auto max-w-page w-full px-3 sm:px-5 py-6">
        <nav aria-label="Breadcrumb" className="crumbs mb-4">
          <Link href="/" className="hover:text-sky-700 transition">{cp.breadcrumbHome}</Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
          {categoryName ? (
            <>
              <Link href="/phu-tung" className="hover:text-sky-700 transition">{cp.breadcrumbCatalog}</Link>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
              <span className="font-semibold text-slate-900">{categoryName}</span>
            </>
          ) : (
            <span className="font-semibold text-slate-900">{cp.breadcrumbCatalog}</span>
          )}
        </nav>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 shadow-sm">
          <h1 className="text-base text-slate-900">{categoryName ?? cp.title}</h1>
            <div className="flex items-center gap-2 min-w-0 text-xs">
              {activeCar ? (
                <>
                  <span className="text-slate-500 shrink-0">{cp.activeCarNotice}</span>
                  <span className="font-black text-slate-900 truncate">{activeCar}</span>
                  <Link href="/ho-so" className="text-sky-700 hover:text-sky-800 font-bold shrink-0">
                    ({cp.changeCar})
                  </Link>
                </>
              ) : (
                <>
                  <span className="text-slate-500">{cp.noCarNotice}</span>
                  <Link href="/ho-so" className="text-sky-700 font-bold hover:underline shrink-0">
                    {cp.selectCar}
                  </Link>
                </>
              )}
            </div>
        </div>
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[200px_minmax(0,1fr)]">
          <CatalogSidebar
            dict={dict}
            filters={{ ...filters, q: searchText }}
            categories={refs.categories}
            brands={refs.brands}
            vehicles={refs.vehicles}
            hasActiveCar={Boolean(fitIds)}
            onlyCompatible={onlyCompatible}
            onToggleCompatible={setOnlyCompatible}
            onChange={onSearchInput}
            onReset={reset}
          />
          <div className="min-w-0 space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] bg-black/[0.03] px-3 py-2.5 text-sm sm:px-4">
              <span className="mr-1 hidden shrink-0 text-slate-600 sm:inline">{cp.sortBy}</span>
              {sorts.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filters.sort === key}
                  onClick={() => update({ sort: key })}
                  className={`h-9 shrink-0 px-3.5 ${filters.sort === key ? "bg-sky-600 text-white" : "bg-white text-slate-800 hover:text-sky-700"}`}
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto shrink-0 whitespace-nowrap text-xs text-slate-600" aria-live="polite">
                {loading ? cp.loading : cp.resultsCount.replace("{count}", String(visible.length))}
              </span>
            </div>
            {loading ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5" aria-busy="true">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div key={i} className="h-72 bg-white shadow-sm rounded-lg animate-pulse" />
                ))}
              </div>
            ) : failed ? (
              <div role="alert" className="bg-white shadow-sm rounded-xl p-10 text-center">
                <h3 className="text-base font-black text-slate-900 mb-1">{cp.errorTitle}</h3>
                <p className="text-xs text-slate-500 mb-5">{cp.errorDesc}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-800 text-white font-bold text-xs"
                >
                  {cp.retry}
                </button>
              </div>
            ) : visible.length === 0 ? (
              <div className="bg-white shadow-sm rounded-xl p-10 sm:p-14 text-center">
                <Search className="h-8 w-8 text-slate-500 mx-auto mb-3" />
                <h3 className="text-base font-black text-slate-900 mb-1">{cp.emptyTitle}</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">{cp.emptyDesc}</p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={reset}
                    className="px-5 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-800 text-white font-bold text-xs transition"
                  >
                    {cp.clearAllFilters}
                  </button>
                  {hotline && (
                    <a
                      href={`tel:${hotline.replace(/[^0-9+]/g, "")}`}
                      className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-2 transition"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{cp.callConsultant}</span>
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                  {pageItems.map((p) => (
                    <CatalogProductCard
                      key={p.id}
                      product={p}
                      isGarage={isGarage}
                      activeCar={activeCar}
                      fits={fitIds ? fitIds.has(p.id) : null}
                    />
                  ))}
                </div>
                <CatalogPagination
                  dict={dict}
                  page={page}
                  totalPages={totalPages}
                  onPage={(n) => {
                    update({ page: n });
                    window.scrollTo({ top: 0 });
                  }}
                />
              </>
            )}
          </div>
        </div>
      </main>
      <Footer dict={dict} />
      <MobileBottomNav dict={dict} user={user} cartCount={cartCount} onOpenProfile={() => router.push("/ho-so")} />
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas flex items-center justify-center p-8">
          <div className="h-10 w-10 rounded-full border-4 border-slate-900 border-t-transparent animate-spin" />
        </div>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}
