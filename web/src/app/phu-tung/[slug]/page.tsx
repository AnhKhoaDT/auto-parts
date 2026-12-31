"use client";

import { useFeature } from "@/features/settings/useFeature";
import { useEffect, useState } from "react";
import { useModalDismiss } from "@/hooks/useModalDismiss";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Car,
  Package,
  Truck,
  ShoppingCart,
  AlertTriangle,
  Info,
  Minus,
  Plus,
  Image as ImageIcon,
  Film,
  X,
  Store,
  MessageCircle,
} from "lucide-react";
import { multiChatApi } from "@/lib/multiChatApi";
import { toast } from "@/components/ui/ToastProvider";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { setBuyNowItem } from "@/lib/checkoutSession";
import { fitsCar } from "@/lib/carFilter";
import { catalogApi, ProductDetail, Product, ProductTier, VehicleCompatibility } from "@/lib/api";
import { triggerFlyToCart } from "@/lib/flyToCart";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import PartTierComparison from "@/features/catalog/PartTierComparison";
import CatalogProductCard, { PRODUCT_GRID } from "@/features/catalog/CatalogProductCard";
import ProductStats from "@/features/review/ProductStats";
import ProductReviews from "@/features/review/ProductReviews";

export default function ProductDetailPage() {
  const dict = getDictionary("vi");
  const pd = dict.productDetail;
  const router = useRouter();
  const params = useParams();
  const slug = typeof params.slug === "string" ? params.slug : Array.isArray(params.slug) ? params.slug[0] : "";

  const { user, fetchUser, logout, isLoading } = useAuth();
  const b2b = useFeature("b2b_garage");
  const { addToCart, updateQuantity, items, cartCount } = useCart();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [cartQuantity, setCartQuantity] = useState(0);
  const [selectedQty, setSelectedQty] = useState(1);
  const [selectedTier, setSelectedTier] = useState<ProductTier | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  // Active car from garage stored in localStorage
  const [activeCarFilter, setActiveCarFilter] = useState<string>("");
  const [fitmentStatus, setFitmentStatus] = useState<"compatible" | "incompatible" | "unknown">("unknown");
  const [activeMediaTab, setActiveMediaTab] = useState<"image" | "video">("image");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  useModalDismiss(lightboxOpen, () => setLightboxOpen(false));

  useEffect(() => {
    fetchUser();
    const saved = localStorage.getItem("kv_active_car_filter");
    if (saved) setActiveCarFilter(saved);
  }, [fetchUser]);

  // Seed the "already in cart" state once cart items and product are loaded.
  useEffect(() => {
    if (!product) return;
    const existing = items.find((i) => i.id === product.id);
    setCartQuantity(existing?.quantity ?? 0);
    if (existing) setSelectedQty(existing.quantity);
  }, [product, items]);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);

    catalogApi
      .getProductBySlug(slug)
      .then((res) => {
        setProduct(res.product);
        // Check fitment against active car
        if (activeCarFilter && res.product.compatibilities?.length > 0) {
          // eslint-disable-next-line react-hooks/immutability
          checkFitment(res.product.compatibilities, activeCarFilter);
        } else if (!activeCarFilter) {
          setFitmentStatus("unknown");
        }
        // Load related products
        return catalogApi.getRelatedProducts(res.product.id);
      })
      .then((res) => {
        if (res?.products) setRelated(res.products);
      })
      .catch(() => {
        setProduct(null);
        setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  }, [slug, activeCarFilter]);

  const checkFitment = (compatibilities: VehicleCompatibility[], filter: string) => {
    const match = fitsCar(compatibilities, filter);
    setFitmentStatus(match ? "compatible" : "incompatible");
  };

  const activeRetailPrice = selectedTier ? selectedTier.retail_price : product?.retail_price ?? 0;
  const activeWholesalePrice = selectedTier ? selectedTier.wholesale_price : product?.wholesale_price ?? 0;
  const activeOriginalPrice = selectedTier ? selectedTier.original_price : product?.original_price ?? 0;
  const activeStock = selectedTier ? selectedTier.stock_quantity : product?.stock_quantity ?? 0;
  const activeWarranty = selectedTier ? selectedTier.warranty_months : product?.warranty_months ?? 12;
  const activeBrand = selectedTier ? selectedTier.brand_name : product?.brand_name || "OEM Parts";
  const activeGrade = selectedTier ? selectedTier.tier_key : product?.grade || "OEM_GENUINE";
  const activeCartId = selectedTier && product ? `${product.id}-${selectedTier.tier_key}` : product?.id ?? "";
  const activeDisplayName = selectedTier && product ? `${product.name} [${selectedTier.name}]` : product?.name ?? "";

  const activeTierId =
    selectedTier?.id;

  // handleAddToCartDirect adds the product to cart with an explicit quantity.
  const handleAddToCartDirect = (qty: number, silentToast = false) => {
    if (!product) return;
    const payload = {
      id: activeCartId,
      tier_id: activeTierId,
      slug: product.slug,
      seller_id: product.seller_id,
      oem_number: product.oem_number,
      name: activeDisplayName,
      brand_name: activeBrand,
      image_url: product.image_url,
      grade: activeGrade,
      retail_price: activeRetailPrice,
      wholesale_price: activeWholesalePrice,
      stock_quantity: activeStock,
      warranty_months: activeWarranty,
      compatibilities: product.compatibilities?.map((c) => ({
        make: c.make,
        model: c.model,
        year_from: c.year_from,
        year_to: c.year_to,
        engine: c.engine,
      })),
    };
    addToCart(payload, qty, { silentToast });
    setCartQuantity(qty);
  };

  // handleConfirmModal replaces the quantity when product is already in cart, adds otherwise.
  const handleConfirmModal = async (qty: number) => {
    if (!product) return;
    if (cartQuantity > 0) {
      updateQuantity(activeCartId, qty);
      setCartQuantity(qty);
    } else {
      handleAddToCartDirect(qty, true);
    }
    const { toast } = await import("@/components/ui/ToastProvider");
    triggerFlyToCart(document.getElementById("kv-detail-add-cart-btn"), () => {
      toast.success(`${dict.toast.addedToCart}: ${activeDisplayName}`);
    });
  };

  const isGarageUser = user?.role === "GARAGE" && b2b;

  const handleAddTierToCart = (p: Product) => {
    if (!product) return;
    addToCart({
      id: `${p.id}-${p.grade || "tier"}`,
      slug: p.slug,
      seller_id: p.seller_id,
      oem_number: p.oem_number,
      name: p.name,
      brand_name: p.brand_name || "OEM Parts",
      image_url: p.image_url,
      grade: p.grade,
      retail_price: p.retail_price,
      wholesale_price: p.wholesale_price,
      stock_quantity: p.stock_quantity,
      warranty_months: p.warranty_months,
      compatibilities: product.compatibilities?.map((c) => ({
        make: c.make,
        model: c.model,
        year_from: c.year_from,
        year_to: c.year_to,
        engine: c.engine,
      })),
    });
  };

  const handleOrderNow = () => {
    if (!product) return;
    setBuyNowItem({
      id: activeCartId,
      tier_id: activeTierId,
      slug: product.slug,
      oem_number: product.oem_number,
      name: activeDisplayName,
      brand_name: activeBrand,
      image_url: product.image_url,
      grade: activeGrade,
      retail_price: activeRetailPrice,
      wholesale_price: activeWholesalePrice,
      quantity: selectedQty,
      stock_quantity: activeStock,
      warranty_months: activeWarranty,
      compatibilities: product.compatibilities?.map((c) => ({
        make: c.make,
        model: c.model,
        year_from: c.year_from,
        year_to: c.year_to,
        engine: c.engine,
      })),
    });
    router.push("/thanh-toan?mode=buy-now");
  };

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  const resolveVideoSource = (
    rawUrl: string
  ): { kind: "embed" | "video" | "external"; src: string } => {
    const clean = rawUrl.trim();
    try {
      const u = new URL(clean);
      const host = u.hostname.replace(/^www\./, "");
      if (host === "youtu.be") {
        const id = u.pathname.slice(1).split("/")[0];
        if (id) return { kind: "embed", src: `https://www.youtube.com/embed/${id}` };
      } else if (host === "youtube.com" || host === "m.youtube.com") {
        const id =
          u.pathname === "/watch"
            ? u.searchParams.get("v") || ""
            : u.pathname.startsWith("/shorts/") || u.pathname.startsWith("/embed/")
            ? u.pathname.split("/")[2] || ""
            : "";
        if (id) return { kind: "embed", src: `https://www.youtube.com/embed/${id}` };
      } else if (host === "tiktok.com" || host === "m.tiktok.com") {
        const match = u.pathname.match(/\/video\/(\d+)/);
        if (match?.[1]) return { kind: "embed", src: `https://www.tiktok.com/embed/v2/${match[1]}` };
      } else if (host === "vt.tiktok.com" || host === "vm.tiktok.com") {
        return { kind: "external", src: clean };
      } else if (host === "facebook.com" || host === "m.facebook.com" || host === "fb.watch") {
        return {
          kind: "embed",
          src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(clean)}&show_text=false`,
        };
      }
    } catch {
      // Fall back to HTML5 video tag
    }
    return { kind: "video", src: clean };
  };

  const gradeLabel = (grade: string) => {
    if (grade === "OEM_GENUINE" || grade === "OEM") return pd.gradeOEM;
    if (grade === "AFTERMARKET_PREMIUM") return pd.gradeAftermarket;
    return pd.gradeGenuine;
  };

  const gradeColors = (grade: string) => {
    if (grade === "OEM_GENUINE" || grade === "OEM") return "bg-sky-50 text-sky-800 border border-sky-300";
    if (grade === "AFTERMARKET_PREMIUM") return "bg-slate-100 text-slate-800 border border-slate-300";
    return "bg-emerald-50 text-emerald-800 border border-emerald-300";
  };

  const positionLabel = (pos?: string) => {
    const map: Record<string, string> = {
      FRONT: pd.posFront,
      REAR: pd.posRear,
      ENGINE: pd.posEngine,
      FRONT_LEFT: pd.posFrontLeft,
      FRONT_RIGHT: pd.posFrontRight,
    };
    return pos ? (map[pos] || pos) : "—";
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col">
        <Header
          dict={dict}
          user={user}
          isLoading={isLoading}
          logout={logout}
          activeCarFilter={activeCarFilter}
          onOpenProfile={() => { router.push("/ho-so"); }}
          cartCount={cartCount}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchCategory={searchCategory}
          setSearchCategory={setSearchCategory}
        />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-3">
            <div className="h-10 w-10 rounded-full border-4 border-sky-600 border-t-transparent animate-spin mx-auto" />
            <p className="text-sm text-slate-500 font-medium">{pd.loadingText}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col">
        <Header
          dict={dict}
          user={user}
          isLoading={isLoading}
          logout={logout}
          activeCarFilter={activeCarFilter}
          onOpenProfile={() => { router.push("/ho-so"); }}
          cartCount={cartCount}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          searchCategory={searchCategory}
          setSearchCategory={setSearchCategory}
        />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-4 max-w-sm px-6">
            <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto" />
            <h1 className="text-lg font-black text-slate-900">{pd.notFoundTitle}</h1>
            <p className="text-sm text-slate-500">{loadFailed ? pd.loadErrorDesc : pd.notFoundDesc}</p>
            <Link href="/phu-tung" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-800 transition">
              {pd.backToCatalog}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-slate-900 antialiased flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: product.name,
            sku: product.sku || product.oem_number,
            mpn: product.oem_number,
            brand: {
              "@type": "Brand",
              name: product.brand_name || "OEM",
            },
            description: product.description || product.name,
            image: product.image_url ? [product.image_url] : [],
            offers: {
              "@type": "Offer",
              priceCurrency: "VND",
              price: product.retail_price,
              availability:
                product.stock_quantity > 0
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
              seller: {
                "@type": "Organization",
                name: `${dict.brand.name}${dict.brand.extension}`.trim(),
              },
            },
          }),
        }}
      />
      <Header
        dict={dict}
        user={user}
        isLoading={isLoading}
        logout={logout}
        activeCarFilter={activeCarFilter}
        onOpenProfile={() => { router.push("/ho-so"); }}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      <main className="flex-1 mx-auto w-full max-w-page px-3 sm:px-5 py-6">
        <nav aria-label="Breadcrumb" className="crumbs mb-6">
          <Link href="/" className="hover:text-sky-600 transition">{pd.breadcrumbHome}</Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
          <Link href="/phu-tung" className="hover:text-sky-600 transition">{pd.breadcrumbCatalog}</Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
          <span className="font-semibold text-slate-900 truncate max-w-[200px] sm:max-w-md">{product.name}</span>
        </nav>

        <div className="mb-4 grid gap-6 bg-white p-4 shadow-sm lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-8">
          <div className="flex min-w-0 flex-col items-center">
            {/* Product image / video media viewer */}
            {activeMediaTab === "video" && product.video_url ? (() => {
              const resolved = resolveVideoSource(product.video_url);
              return (
                <div className="w-full aspect-square rounded-xl overflow-hidden bg-black mb-4 border border-slate-200 flex items-center justify-center">
                  {resolved.kind === "embed" ? (
                    <iframe
                      src={resolved.src}
                      title={product.name}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full"
                    />
                  ) : resolved.kind === "external" ? (
                    <a
                      href={resolved.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-2 transition"
                    >
                      <Film className="h-4 w-4" />
                      <span>{pd.openVideoExternal}</span>
                    </a>
                  ) : (
                    <video
                      src={resolved.src}
                      controls
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
              );
            })() : product.image_url ? (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="w-full aspect-square rounded-xl overflow-hidden bg-slate-50 mb-4 border border-slate-100 flex items-center justify-center cursor-zoom-in hover:border-sky-300 transition"
              >
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="w-full h-full object-contain"
                />
              </button>
            ) : (
              <div className="mb-4 flex aspect-square w-full items-center justify-center bg-slate-50">
                <Package className="h-24 w-24 text-slate-300" />
              </div>
            )}

            {product.video_url && (
              <div className="flex items-center gap-1.5 mb-3">
                <button
                  type="button"
                  onClick={() => setActiveMediaTab("image")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    activeMediaTab === "image"
                      ? "bg-sky-700 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{pd.mediaImageTab}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMediaTab("video")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    activeMediaTab === "video"
                      ? "bg-sky-700 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  <span>{pd.mediaVideoTab}</span>
                </button>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <h1 className="mb-2 break-words text-xl leading-snug text-slate-900">
              <span className={`mr-2 inline-block px-1.5 py-0.5 align-middle text-xs ${gradeColors(activeGrade)}`}>
                {gradeLabel(activeGrade)}
              </span>
              {product.name}
            </h1>
            <ProductStats rating={product.rating_avg} count={product.rating_count} sold={product.sold_count} />

            <div className="mt-4 bg-slate-50 px-4 py-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {activeOriginalPrice > activeRetailPrice && (
                  <span className="text-base text-slate-500 line-through">{formatVnd(activeOriginalPrice)}</span>
                )}
                <span className="text-3xl font-bold tabular-nums text-sky-700">{formatVnd(activeRetailPrice)}</span>
                {activeOriginalPrice > activeRetailPrice && (
                  <span className="bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800">
                    -{Math.round((1 - activeRetailPrice / activeOriginalPrice) * 100)}%
                  </span>
                )}
              </div>
              {b2b && (
                <p className="mt-2 text-sm text-amber-800">
                  {pd.wholesalePrice} ({pd.wholesalePriceNote}): <strong>{formatVnd(activeWholesalePrice)}</strong>
                </p>
              )}
            </div>

            <dl className="mt-5 space-y-4 px-4 text-sm">
              <div className="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4">
                <dt className="text-slate-500">{pd.fitmentTitle}</dt>
                <dd>
                  <span
                    className={`flex items-start gap-1.5 ${
                      fitmentStatus === "compatible"
                        ? "text-emerald-700"
                        : fitmentStatus === "incompatible"
                        ? "text-red-700"
                        : "text-slate-800"
                    }`}
                  >
                    {fitmentStatus === "compatible" ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : fitmentStatus === "incompatible" ? (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>
                      {fitmentStatus === "compatible"
                        ? pd.fitmentCompatible
                        : fitmentStatus === "incompatible"
                        ? pd.fitmentIncompatible
                        : pd.fitmentUnknown}
                      {fitmentStatus !== "unknown" && ` (${activeCarFilter})`}
                    </span>
                  </span>
                  {fitmentStatus !== "compatible" && (
                    <Link href="/ho-so" className="mt-1 inline-flex items-center gap-1 text-sky-700 hover:underline">
                      <Car className="h-4 w-4" /> {pd.fitmentAction}
                    </Link>
                  )}
                </dd>
              </div>
              <div className="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4">
                <dt className="text-slate-500">{pd.shippingTitle}</dt>
                <dd className="flex items-start gap-1.5 text-slate-800">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  {pd.trustShipping}
                </dd>
              </div>
              <div className="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4">
                <dt className="text-slate-500">{pd.warrantyMonths}</dt>
                <dd className="flex items-start gap-1.5 text-slate-800">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <span>
                    {pd.trustWarranty.replace("{months}", String(activeWarranty))}. {pd.trustQr}
                  </span>
                </dd>
              </div>
              {selectedTier && (
                <div className="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-slate-500">{pd.specGrade}</dt>
                  <dd className="text-sky-700">{pd.tierActiveLabel.replace("{name}", selectedTier.name)}</dd>
                </div>
              )}
              <div className="grid gap-1 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-4 sm:items-center">
                <dt className="text-slate-500">{pd.quantityLabel}</dt>
                <dd className="flex flex-wrap items-center gap-4">
                  <div className="inline-flex items-center border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                      disabled={selectedQty <= 1}
                      className="h-10 w-10 flex items-center justify-center text-slate-700 hover:bg-slate-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
                      aria-label="-"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-14 border-x border-slate-200 py-2 text-center text-sm text-slate-900 tabular-nums">
                      {selectedQty}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedQty((q) => Math.min(Math.max(1, activeStock), q + 1))
                      }
                      disabled={selectedQty >= Math.max(1, activeStock)}
                      className="h-10 w-10 flex items-center justify-center text-slate-700 hover:bg-slate-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
                      aria-label="+"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="text-slate-500">
                    {activeStock > 0 ? pd.inStock.replace("{qty}", String(activeStock)) : pd.outOfStock}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex gap-3 sm:px-4">
              <button
                id="kv-detail-add-cart-btn"
                type="button"
                disabled={activeStock <= 0}
                onClick={() => handleConfirmModal(selectedQty)}
                title={cartQuantity > 0 ? pd.clickToChangeQty : pd.addToCart}
                className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 border px-5 text-sm sm:flex-none ${
                  cartQuantity > 0
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-sky-600 bg-sky-50 text-sky-700 hover:bg-sky-100"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {cartQuantity > 0 ? (
                  <>
                    <CheckCircle2 className="h-5 w-5" />
                    <span>{pd.alreadyInCart}</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart className="h-5 w-5" />
                    <span>{pd.addToCart}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={activeStock <= 0}
                onClick={handleOrderNow}
                className="min-h-[48px] flex-1 bg-sky-600 px-8 text-sm text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
              >
                <span>{pd.orderNow}</span>
              </button>
            </div>
          </div>
        </div>

        {product.seller_name && product.seller_slug && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 bg-white p-4 shadow-sm sm:p-5">
            <Link
              href={`/shop/${product.seller_slug}`}
              className="flex min-w-0 items-center gap-3 group"
            >
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-navy text-white">
                <Store className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500">
                  {dict.storefrontSeller.soldBy}
                </p>
                <p className="truncate text-sm font-bold text-slate-900 group-hover:text-sky-700">
                  {product.seller_name}
                </p>
              </div>
            </Link>
            <div className="flex items-center gap-2">
              <Link
                href={`/shop/${product.seller_slug}`}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                {dict.storefrontSeller.viewShop}
              </Link>
              {product.seller_id && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!product.seller_id) return;
                    try {
                      const { conversation } = await multiChatApi.openSellerConversation(product.seller_id);
                      router.push(`/tin-nhan?c=${conversation.id}`);
                    } catch {
                      toast.info(dict.sellerCoupons.chatLoginHint);
                    }
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {dict.storefrontSeller.chatWithShop}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="mb-4">
          <PartTierComparison
            product={product}
            dict={dict}
            onAddToCart={handleAddTierToCart}
            isGarageUser={isGarageUser}
            selectedTierId={selectedTier?.id ?? null}
            onSelectTier={(tier) => {
              setSelectedTier(tier);
              setSelectedQty(1);
              window.scrollTo({ top: 120, behavior: "smooth" });
            }}
          />
        </div>

        <section className="mb-4 bg-white p-4 shadow-sm">
          <h2 className="bg-slate-50 px-4 py-3 text-base text-slate-900">{pd.specsTitle}</h2>
          <dl className="space-y-3 px-4 py-5 text-sm">
            {[
              { label: pd.category, value: product.category_name },
              { label: pd.brand, value: activeBrand },
              { label: pd.oemNumber, value: product.oem_number },
              { label: pd.sku, value: product.sku },
              { label: pd.specGrade, value: gradeLabel(activeGrade) },
              { label: pd.specOrigin, value: product.brand_country },
            ].map(({ label, value }) => (
              <div key={label} className="grid grid-cols-[120px_minmax(0,1fr)] gap-4">
                <dt className="text-slate-500">{label}</dt>
                <dd className="break-words text-slate-900">{value || "—"}</dd>
              </div>
            ))}
          </dl>
          <h2 className="bg-slate-50 px-4 py-3 text-base text-slate-900">{pd.descTitle}</h2>
          <p className="whitespace-pre-line px-4 py-5 text-sm leading-relaxed text-slate-800">
            {product.description || pd.descFallback}
          </p>
          <div className="space-y-2 border-t border-slate-100 px-4 pt-4 text-sm text-slate-600">
            <p>
              <strong className="text-slate-900">{pd.warrantyQrTitle}:</strong> {pd.warrantyQrDesc}
            </p>
            <p>
              <strong className="text-slate-900">{pd.shippingTitle}:</strong> {pd.shippingDesc}
            </p>
          </div>
        </section>

        {product.compatibilities && product.compatibilities.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm p-5 sm:p-6 mb-8">
            <h2 className="text-base font-black text-slate-900 mb-4 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-sky-600" />
              {pd.compatTableTitle}
            </h2>
            <div className="overflow-x-auto">
              <table data-cards className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-3 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">{pd.compatTableMake}</th>
                    <th className="px-3 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">{pd.compatTableModel}</th>
                    <th className="px-3 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">{pd.compatTableYear}</th>
                    <th className="px-3 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">{pd.compatTableEngine}</th>
                    <th className="px-3 py-2.5 text-left text-[10px] font-black uppercase tracking-wider text-slate-500">{pd.compatTablePosition}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {product.compatibilities.map((c) => {
                    const isMycar = activeCarFilter.toLowerCase().includes(c.make.toLowerCase()) &&
                      activeCarFilter.toLowerCase().includes(c.model.toLowerCase());
                    return (
                      <tr key={`${c.vehicle_id}`}
                        className={`transition ${isMycar ? "bg-sky-50 font-bold" : "hover:bg-slate-50"}`}>
                        <td data-label={pd.compatTableMake} className="px-3 py-2.5 text-slate-900">
                          {isMycar && <span className="inline-block w-2 h-2 rounded-full bg-sky-600 mr-1.5 align-middle" />}
                          {c.make}
                        </td>
                        <td data-label={pd.compatTableModel} className="px-3 py-2.5 text-slate-900">{c.model}</td>
                        <td data-label={pd.compatTableYear} className="px-3 py-2.5 text-slate-700">{c.year_from}–{c.year_to}</td>
                        <td data-label={pd.compatTableEngine} className="px-3 py-2.5 text-slate-700">{c.engine}</td>
                        <td data-label={pd.compatTablePosition} className="px-3 py-2.5">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold">
                            {positionLabel(c.position)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <ProductReviews productId={product.id} />
        {related.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2.5 text-base text-slate-600">{pd.relatedTitle}</h2>
            <div className={PRODUCT_GRID}>
              {related.map((p) => (
                <CatalogProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        user={user}
        cartCount={cartCount}
        onOpenProfile={() => { router.push("/ho-so"); }}
      />
      {lightboxOpen && product.image_url && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full bg-white rounded-xl overflow-hidden shadow-lg border border-slate-200 cursor-default"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <p className="text-xs font-bold text-slate-900 truncate pr-4">{product.name}</p>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-50 p-4 flex items-center justify-center max-h-[80vh]">
              <img
                src={product.image_url}
                alt={product.name}
                className="max-h-[72vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

