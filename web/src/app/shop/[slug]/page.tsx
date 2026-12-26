"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  BadgeCheck,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { FEATURE_FLAGS } from "@/lib/featureFlags";
import { multiChatApi } from "@/lib/multiChatApi";
import { getPublicShop, SellerApiError, type PublicShopResponse } from "@/lib/sellerApi";
import { toast } from "@/components/ui/ToastProvider";
import SellerShell from "@/features/seller/SellerShell";
import { formatVnd } from "@/features/seller/sellerFormat";
import ProductStats from "@/features/review/ProductStats";

// PublicShopPage displays a seller's public storefront header and active product catalog.
export default function PublicShopPage() {
  const router = useRouter();
  const dict = getDictionary("vi");
  const t = dict.seller;
  const s = t.shop;
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === "string" ? params.slug : "";

  const [data, setData] = useState<PublicShopResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [openingChat, setOpeningChat] = useState(false);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      setNotFound(true);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setError("");
    getPublicShop(slug)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof SellerApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof Error ? err.message : t.common.errorGeneric);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, t.common.errorGeneric]);

  const seller = data?.seller;
  const products = data?.products || [];

  const handleOpenChat = async () => {
    if (!seller || openingChat) return;
    setOpeningChat(true);
    try {
      const { conversation } = await multiChatApi.openSellerConversation(seller.id);
      router.push(`/tin-nhan?c=${conversation.id}`);
    } catch {
      toast.info(dict.sellerCoupons.chatLoginHint);
    } finally {
      setOpeningChat(false);
    }
  };

  return (
    <SellerShell
      breadcrumbs={[
        { label: s.breadcrumb },
        { label: seller?.shop_name || slug || s.breadcrumb },
      ]}
    >
      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-sm text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-slate-500" />
          {t.common.loading}
        </div>
      ) : notFound ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <Store className="mx-auto mb-3 h-10 w-10 text-slate-400" />
          <h1 className="text-xl font-bold text-slate-900">{s.notFoundTitle}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{s.notFoundDesc}</p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            {t.common.backHome}
          </Link>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      ) : seller ? (
        <div className="space-y-6">
          <header className="rounded-xl border border-slate-200 bg-slate-900 p-6 text-white sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                {seller.logo_url ? (
                  <img
                    src={seller.logo_url}
                    alt={seller.shop_name}
                    className="h-16 w-16 shrink-0 rounded-xl border border-slate-700 bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
                    <Store className="h-8 w-8" />
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                      {seller.shop_name}
                    </h1>
                    {seller.is_platform_owned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-slate-950">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {s.platformBadge}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300">
                    {seller.province && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-amber-400" />
                        {seller.province}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5 text-emerald-400" />
                      {seller.supports_cod ? s.codBadge : s.noCodBadge}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Package className="h-3.5 w-3.5 text-slate-400" />
                      {s.productCount.replace("{count}", String(products.length))}
                    </span>
                  </div>

                  {seller.verified && (
                    <p className="mt-2 text-xs text-slate-300 break-words">
                      {s.legalSeller.replace("{name}", seller.legal_name ?? "").replace("{address}", seller.legal_address ?? "")}
                    </p>
                  )}
                  {!seller.verified && !seller.is_platform_owned && (
                    <p className="mt-2 text-xs font-semibold text-amber-300">{s.unverified}</p>
                  )}
                  {seller.description && (
                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-200">
                      {seller.description}
                    </p>
                  )}
                </div>
              </div>

              {FEATURE_FLAGS.multiPartyChat && (
                <button
                  type="button"
                  onClick={() => void handleOpenChat()}
                  disabled={openingChat}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
                >
                  {openingChat ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  <span>{dict.sellerCoupons.chatWithShop}</span>
                </button>
              )}
            </div>
          </header>

          <section aria-label={s.productsHeading} className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">{s.productsHeading}</h2>

            {products.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                <Package className="mb-3 h-10 w-10 text-slate-400" />
                <p className="text-sm text-slate-600">{s.emptyProducts}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {products.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-400"
                  >
                    <Link
                      href={`/phu-tung/${item.slug}`}
                      className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-100"
                    >
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Package className="h-10 w-10 text-slate-300" />
                      )}
                      <span className="absolute left-2.5 top-2.5 rounded bg-slate-900/90 px-2 py-0.5 text-[11px] font-bold text-white">
                        {t.grades[item.grade] || item.grade}
                      </span>
                    </Link>

                    <div className="flex flex-1 flex-col p-4">
                      <p className="font-mono text-[11px] font-semibold text-slate-500">
                        {s.oemLabel}: {item.oem_number}
                      </p>
                      <h3 className="mt-1 line-clamp-2 text-sm font-bold text-slate-900">
                        <Link href={`/phu-tung/${item.slug}`} className="hover:text-amber-700">
                          {item.name}
                        </Link>
                      </h3>
                      <div className="mt-1">
                        <ProductStats rating={item.rating_avg} count={item.rating_count} sold={item.sold_count} />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                          {s.warrantyMonths.replace("{months}", String(item.warranty_months))}
                        </span>
                        <span
                          className={
                            item.stock_quantity > 0 ? "text-slate-600" : "font-semibold text-red-600"
                          }
                        >
                          {item.stock_quantity > 0
                            ? s.inStock.replace("{count}", String(item.stock_quantity))
                            : s.outOfStock}
                        </span>
                      </div>

                      <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                        <span className="text-lg font-bold text-red-600 tabular-nums">
                          {formatVnd(item.retail_price)}
                        </span>
                        <Link
                          href={`/phu-tung/${item.slug}`}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-800 hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                        >
                          {s.viewPart}
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </SellerShell>
  );
}
