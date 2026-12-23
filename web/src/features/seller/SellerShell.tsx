"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { useAuth } from "@/features/auth/useAuth";
import { useCart } from "@/features/cart/useCart";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import Breadcrumbs, { type BreadcrumbItem } from "@/components/common/Breadcrumbs";

interface SellerShellProps {
  breadcrumbs: BreadcrumbItem[];
  children: ReactNode;
}

// SellerShell wraps seller pages with storefront header, breadcrumbs, footer, and mobile nav.
export default function SellerShell({ breadcrumbs, children }: SellerShellProps) {
  const dict = getDictionary("vi");
  const router = useRouter();
  const { user, isLoading, fetchUser, logout } = useAuth();
  const { cartCount } = useCart();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("ALL");

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        dict={dict}
        user={user}
        isLoading={isLoading}
        logout={logout}
        activeCarFilter=""
        onOpenProfile={() => router.push("/ho-so")}
        cartCount={cartCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        searchCategory={searchCategory}
        setSearchCategory={setSearchCategory}
      />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <Breadcrumbs items={breadcrumbs} />
        {children}
      </main>
      <Footer dict={dict} />
      <MobileBottomNav
        dict={dict}
        cartCount={cartCount}
        user={user}
        onOpenProfile={() => router.push("/ho-so")}
      />
    </div>
  );
}
