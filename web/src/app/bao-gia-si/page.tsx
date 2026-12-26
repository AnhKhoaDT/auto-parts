"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, History } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import { catalogApi } from "@/lib/api";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import FastQuoteForm from "@/features/quote/FastQuoteForm";

// WholesaleQuotePage hosts the dedicated B2B garage quote request flow.
export default function WholesaleQuotePage() {
  const dict = getDictionary("vi");
  const qdict = dict.fastQuote;
  const { user, fetchUser, logout, isLoading } = useAuth();
  const { cartCount } = useCart();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");
  const [featureEnabled, setFeatureEnabled] = useState(true);

  useEffect(() => {
    fetchUser();
    catalogApi
      .getSettings()
      .then((res) => {
        if (res?.settings?.feature_flags?.b2b_garage !== true || res.settings.feature_flags.b2b_fast_quote === false) {
          setFeatureEnabled(false);
        }
      })
      .catch(() => {});
  }, [fetchUser]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Header
        dict={dict}
        user={user}
        isLoading={isLoading}
        logout={logout}
        activeCarFilter=""
        onOpenProfile={() => {}}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />

      <main className="flex-1 mx-auto w-full max-w-[1280px] px-4 sm:px-8 xl:px-12 py-6 sm:py-10 md:pb-12">
        <nav aria-label="Breadcrumb" className="crumbs mb-5">
          <Link href="/" className="hover:text-sky-600 transition">
            {qdict.breadcrumbHome}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-slate-900 font-medium">{qdict.breadcrumbQuote}</span>
        </nav>

        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {qdict.pageTitle}
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              {qdict.pageSubtitle}
            </p>
          </div>
          <Link
            href="/ho-so?tab=quotes"
            className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
          >
            <History className="h-3.5 w-3.5" />
            <span>{qdict.viewHistory}</span>
          </Link>
        </header>

        {featureEnabled ? (
          <FastQuoteForm dict={dict} />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-lg space-y-3">
            <h2 className="text-base font-bold text-slate-900">{qdict.featureDisabledTitle}</h2>
            <p className="text-sm text-slate-600">{qdict.featureDisabledDesc}</p>
            <Link
              href="/"
              className="min-h-[40px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center transition"
            >
              {qdict.backHome}
            </Link>
          </div>
        )}
      </main>

      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        user={user}
        cartCount={cartCount}
        onOpenProfile={() => {}}
      />
    </div>
  );
}
