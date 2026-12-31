"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Wrench, ShoppingBag, MessageCircle, User as UserIcon } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { User } from "@/lib/api";

interface MobileBottomNavProps {
  dict: ReturnType<typeof getDictionary>;
  user: User | null;
  cartCount: number;
  onOpenProfile: () => void;
}

// MobileBottomNav ensures thumb-friendly mobile ergonomics adhering to the thumb-zone rule.
export default function MobileBottomNav({
  dict,
  user,
  cartCount,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const itemCls = (active: boolean) =>
    `relative flex min-h-[48px] flex-col items-center justify-center py-1 text-[10px] ${active ? "font-bold text-sky-700" : "text-slate-600"}`;
  return (
    <nav className="mobile-bottom-nav fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-slate-200 md:hidden px-2 py-1">
      <div className={`grid items-center ${user ? "grid-cols-5" : "grid-cols-4"}`}>
        <Link
          href="/"
          className={itemCls(pathname === "/")}
        >
          <Home className="h-5 w-5 mb-0.5" />
          <span>{dict.bottomNav.home}</span>
        </Link>

        <Link
          href="/ho-so"
          className={itemCls(pathname === "/ho-so")}
        >
          <Wrench className="h-5 w-5 mb-0.5" />
          <span>{dict.bottomNav.garage}</span>
        </Link>

        <Link
          href="/gio-hang"
          className={itemCls(pathname === "/gio-hang")}
        >
          <ShoppingBag className="h-5 w-5 mb-0.5" />
          <span>{dict.bottomNav.cart}</span>
          {cartCount > 0 && (
            <span className="absolute top-1 right-3 flex h-4 w-4 items-center justify-center rounded-full bg-sky-600 text-[9px] font-bold text-white">
              {cartCount}
            </span>
          )}
        </Link>

        {user && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("open-support-chat"))}
            className={itemCls(false)}
          >
            <MessageCircle className="h-5 w-5 mb-0.5" />
            <span>{dict.bottomNav.support}</span>
          </button>
        )}
        <Link
          href={user ? "/ho-so" : "/dang-nhap"}
          className={itemCls(false)}
        >
          <UserIcon className="h-5 w-5 mb-0.5" />
          <span>{user ? user.full_name.split(" ")[0] : dict.bottomNav.account}</span>
        </Link>
      </div>
    </nav>
  );
}

