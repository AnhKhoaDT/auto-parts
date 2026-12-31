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
  Store,
  Truck,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { multiChatApi } from "@/lib/multiChatApi";
import { getPublicShop, SellerApiError, type PublicShopResponse } from "@/lib/sellerApi";
import { toast } from "@/components/ui/ToastProvider";
import SellerShell from "@/features/seller/SellerShell";
import CatalogProductCard, { PRODUCT_GRID } from "@/features/catalog/CatalogProductCard";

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
        <div className="flex items-center justify-center rounded-xl shadow-sm bg-white py-20 text-sm text-slate-600">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-slate-500" />
          {t.common.loading}
        </div>
      ) : notFound ? (
        <div className="rounded-xl shadow-sm bg-white px-6 py-16 text-center">
          <Store className="mx-auto mb-3 h-10 w-10 text-slate-400" />
          <h1 className="text-xl font-bold text-slate-900">{s.notFoundTitle}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{s.notFoundDesc}</p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-sky-600 px-5 text-sm font-semibold text-white hover:bg-sky-800"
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
        <div className="space-y-4">
          <header className="bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                {seller.logo_url ? (
                  <img
                    src={seller.logo_url}
                    alt={seller.shop_name}
                    className="h-16 w-16 shrink-0 rounded-full border border-slate-200 bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-navy text-white">
                    <Store className="h-8 w-8" />
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-900">
                      {seller.shop_name}
                    </h1>
                    {seller.is_platform_owned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-slate-950">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {s.platformBadge}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
                    {seller.province && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-sky-600" />
                        {seller.province}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5 text-sky-600" />
                      {seller.supports_cod ? s.codBadge : s.noCodBadge}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Package className="h-3.5 w-3.5 text-sky-600" />
                      {s.productCount.replace("{count}", String(products.length))}
                    </span>
                  </div>

                  {seller.verified && (
                    <p className="mt-2 text-sm text-slate-600 break-words">
                      {s.legalSeller.replace("{name}", seller.legal_name ?? "").replace("{address}", seller.legal_address ?? "")}
                    </p>
                  )}
                  {!seller.verified && !seller.is_platform_owned && (
                    <p className="mt-2 text-xs font-semibold text-amber-700">{s.unverified}</p>
                  )}
                  {seller.description && (
                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-700">
                      {seller.description}
                    </p>
                  )}
                </div>
              </div>

              <button
                  type="button"
                  onClick={() => void handleOpenChat()}
                  disabled={openingChat}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-sky-600 px-5 text-sm font-bold text-sky-700 transition hover:bg-sky-50 disabled:opacity-60 cursor-pointer"
                >
                  {openingChat ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MessageCircle className="h-4 w-4" />
                  )}
                  <span>{dict.sellerCoupons.chatWithShop}</span>
                </button>
            </div>
          </header>

          <section aria-label={s.productsHeading} className="space-y-4">
            <h2 className="border-b-2 border-sky-600 bg-white px-4 py-3 text-base font-bold text-sky-700">{s.productsHeading}</h2>

            {products.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                <Package className="mb-3 h-10 w-10 text-slate-400" />
                <p className="text-sm text-slate-600">{s.emptyProducts}</p>
              </div>
            ) : (
              <div className={PRODUCT_GRID}>
                {products.map((item) => (
                  <CatalogProductCard key={item.id} product={item} />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </SellerShell>
  );
}
