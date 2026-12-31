"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  ShieldCheck,
  Search,
  Camera,
  Car,
  User as UserIcon,
  Building2,
  ShoppingCart,
  ChevronDown,
  Package,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { catalogApi, Category, SiteSettings, User } from "@/lib/api";
import { saveActiveCarFilter } from "@/lib/carFilter";
import VinScannerModal from "@/features/vin/VinScannerModal";
import type { DecodedVehicle } from "@/features/vin/vinDecoder";
import SearchAutocomplete from "@/features/search/SearchAutocomplete";
import NotificationBell from "@/features/notifications/NotificationBell";

interface HeaderProps {
  dict: ReturnType<typeof getDictionary>;
  user: User | null;
  isLoading: boolean;
  logout: () => void;
  activeCarFilter: string;
  onOpenProfile: () => void;
  cartCount: number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchCategory: string;
  setSearchCategory: (c: string) => void;
  initialCategories?: Category[];
  initialSettings?: SiteSettings | null;
  skipInitialFetch?: boolean;
}

// Header renders the utility bar plus the sticky brand-blue search, cart and category links.
export default function Header({
  dict,
  user,
  isLoading,
  logout,
  activeCarFilter,
  cartCount,
  searchQuery,
  setSearchQuery,
  searchCategory,
  setSearchCategory,
  initialCategories,
  initialSettings,
  skipInitialFetch,
}: HeaderProps) {
  const router = useRouter();
  const [isVinScannerOpen, setIsVinScannerOpen] = useState(false);
  const [isAutocompleteOpen, setIsAutocompleteOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>(initialCategories || []);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(initialSettings || null);
  const [storedCarFilter, setStoredCarFilter] = useState("");

  useEffect(() => {
    const syncCar = () => {
      try {
        setStoredCarFilter(localStorage.getItem("kv_active_car_filter") || "");
      } catch {
        setStoredCarFilter("");
      }
    };
    syncCar();
    window.addEventListener("storage", syncCar);
    window.addEventListener("kv-car-filter-changed", syncCar);
    return () => {
      window.removeEventListener("storage", syncCar);
      window.removeEventListener("kv-car-filter-changed", syncCar);
    };
  }, []);

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) {
      setCategories(initialCategories);
    }
    if (initialSettings) {
      setSiteSettings(initialSettings);
    }
  }, [initialCategories, initialSettings]);

  useEffect(() => {
    // Avoid redundant calls when overview payload was supplied by parent or on homepage
    if (skipInitialFetch || (initialCategories && initialCategories.length > 0 && initialSettings)) {
      return;
    }
    let isMounted = true;
    if (!initialCategories || initialCategories.length === 0) {
      catalogApi
        .getCategories()
        .then((res) => {
          if (isMounted && res.categories && res.categories.length > 0) {
            setCategories(res.categories);
          }
        })
        .catch(() => {});
    }

    if (!initialSettings) {
      catalogApi
        .getSettings()
        .then((res) => {
          if (isMounted && res.settings) {
            setSiteSettings(res.settings);
          }
        })
        .catch(() => {});
    }

    return () => {
      isMounted = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCategories, initialSettings]);

  const handleApplyVinVehicle = (formatted: string, decoded: DecodedVehicle) => {
    saveActiveCarFilter(formatted, {
      year: String(decoded.year),
      make: decoded.make,
      model: decoded.model,
      engine: decoded.engine,
    });
    try {
      const existing = localStorage.getItem("kv_garage_vehicles");
      const list = existing ? JSON.parse(existing) : [];
      const newCar = {
        id: `vin-${Date.now()}`,
        user_id: user?.id || "guest",
        make: decoded.make,
        model: decoded.model,
        year: decoded.year,
        engine: decoded.engine,
        vin: decoded.vin,
        nickname: dict.hero.searchedVehicleFromVin,
        is_default: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      localStorage.setItem("kv_garage_vehicles", JSON.stringify([newCar, ...list]));
    } catch {
      // Ignore JSON error
    }
    router.push(`/phu-tung?vehicle=${encodeURIComponent(formatted)}`);
  };

  return (
    <>
      <div className="w-full bg-sky-600 text-xs text-white">
        <div className="mx-auto flex max-w-page items-center justify-between gap-3 px-3 py-1 sm:px-5">
          <div className="flex min-w-0 items-center gap-3 whitespace-nowrap">
            {user?.role !== "SELLER" && (
              <Link href="/ban-hang/dang-ky" className="inline-flex shrink-0 items-center hover:text-white/75">
                {dict.storefrontSeller.becomeSeller}
              </Link>
            )}
            <span className="hidden border-l border-white/30 pl-3 md:inline">
              {siteSettings?.hotline ? `Hotline: ${siteSettings.hotline}` : dict.topBar.hotline}
            </span>
            <span className="hidden border-l border-white/30 pl-3 md:inline">
              {siteSettings?.zalo ? `Zalo: ${siteSettings.zalo}` : dict.topBar.zalo}
            </span>
            <span className="hidden truncate border-l border-white/30 pl-3 xl:inline">
              {siteSettings?.announcement || dict.topBar.genuineGuarantee}
            </span>
          </div>

          <div className="flex min-h-[30px] shrink-0 items-center gap-3">
            {user && <NotificationBell />}
            {!isLoading &&
              (user ? (
                <>
                  <Link href="/don-hang" className="hidden items-center gap-1 hover:text-white/75 sm:flex">
                    <Package className="h-4 w-4" />
                    {dict.ordersPage.headerNav}
                  </Link>
                  <Link href="/ho-so" title={user.full_name} className="flex items-center gap-1 hover:text-white/75">
                    {user.role === "GARAGE" && siteSettings?.feature_flags?.b2b_garage === true ? (
                      <Building2 className="h-4 w-4 shrink-0" />
                    ) : user.role === "ADMIN" ? (
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                    ) : (
                      <UserIcon className="h-4 w-4 shrink-0" />
                    )}
                    <span className="max-w-[120px] truncate">{user.full_name}</span>
                  </Link>
                  <button type="button" onClick={logout} className="flex items-center border-l border-white/30 pl-3 hover:text-white/75">
                    {dict.nav.logout}
                  </button>
                </>
              ) : (
                <>
                  <Link href="/dang-ky" className="flex items-center font-bold hover:text-white/75">
                    {dict.nav.register}
                  </Link>
                  <Link href="/dang-nhap" className="flex items-center border-l border-white/30 pl-3 font-bold hover:text-white/75">
                    {dict.nav.login}
                  </Link>
                </>
              ))}
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-50 w-full bg-sky-600 text-white shadow-md">
        <div className="mx-auto flex max-w-page items-center gap-3 px-3 py-2 sm:gap-6 sm:px-5 md:pt-3">
          <Link href="/" aria-label={`${dict.brand.name}${dict.brand.extension}`} className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-white text-base font-black text-sky-600">
              KV
            </span>
            <span className="hidden whitespace-nowrap text-lg font-black leading-none lg:block">
              {dict.brand.name}
              {dict.brand.extension}
            </span>
          </Link>

          <div className="min-w-0 flex-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const sp = new URLSearchParams();
                if (searchQuery.trim()) sp.set("q", searchQuery.trim());
                if (searchCategory && searchCategory !== "ALL") sp.set("category", searchCategory);
                const query = sp.toString() ? `?${sp.toString()}` : "";
                router.push(`/phu-tung${query}`);
              }}
              className="relative flex h-[50px] w-full items-center rounded bg-white p-[3px] md:h-11"
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsAutocompleteOpen(e.target.value.trim().length >= 2);
                }}
                onFocus={() => {
                  if (searchQuery.trim().length >= 2) setIsAutocompleteOpen(true);
                }}
                aria-label={dict.hero.searchPlaceholder}
                placeholder={dict.hero.searchPlaceholder}
                className="kv-search-input h-full w-full min-w-0 border-0 bg-transparent px-3 text-sm text-slate-900 placeholder-slate-500"
              />
              <select
                aria-label={dict.hero.allCategories}
                value={searchCategory}
                onChange={(e) => setSearchCategory(e.target.value)}
                className="hidden h-7 max-w-[160px] cursor-pointer truncate border-l border-slate-200 bg-white px-2 text-xs text-slate-700 xl:block"
              >
                <option value="ALL">{dict.hero.allCategories}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setIsVinScannerOpen(true)}
                aria-label={dict.hero.scanVin}
                title={dict.hero.scanVin}
                className="flex h-full w-10 shrink-0 items-center justify-center text-slate-500 hover:text-sky-600"
              >
                <Camera className="h-5 w-5" />
              </button>
              <button
                type="submit"
                aria-label={dict.hero.searchAction}
                className="flex h-full w-12 shrink-0 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-800 sm:w-16"
              >
                <Search className="h-4 w-4" />
              </button>

              <SearchAutocomplete
                query={searchQuery}
                isOpen={isAutocompleteOpen}
                onClose={() => setIsAutocompleteOpen(false)}
                dict={dict}
              />
            </form>
          </div>

          <Link
            href="/ho-so"
            aria-label={dict.profileModal.garageVehicles}
            className="hidden shrink-0 items-center gap-2 text-xs hover:text-white/75 xl:flex"
          >
            <Car className="h-6 w-6 shrink-0" />
            <span title={activeCarFilter || storedCarFilter || undefined} className="max-w-[130px] truncate">
              {activeCarFilter || storedCarFilter || dict.hero.selectYourCar}
            </span>
          </Link>

          <Link
            id="kv-header-cart-btn"
            href="/gio-hang"
            aria-label={dict.hero.cartTitle}
            title={dict.hero.cartTitle}
            className="relative flex h-11 w-11 shrink-0 items-center justify-center hover:text-white/75"
          >
            <ShoppingCart className="h-6 w-6" />
            {cartCount > 0 && (
              <span className="absolute right-0 top-0 flex h-[18px] min-w-[20px] items-center justify-center rounded-full border border-sky-600 bg-white px-1 text-[11px] font-bold text-sky-700">
                {cartCount}
              </span>
            )}
          </Link>
        </div>

        <Suspense fallback={<div className="hidden h-8 md:block" />}>
          <MegaCategoryNav
            dict={dict}
            showFastQuote={siteSettings?.feature_flags?.b2b_garage === true && siteSettings.feature_flags.b2b_fast_quote !== false}
            showForum={siteSettings?.feature_flags?.forum === true}
          />
        </Suspense>
      </header>

      <VinScannerModal
        isOpen={isVinScannerOpen}
        onClose={() => setIsVinScannerOpen(false)}
        onSelectVehicle={handleApplyVinVehicle}
        dict={dict}
      />
    </>
  );
}

// MegaCategoryNav renders root e-commerce pillars with cascading dropdown menus.
function MegaCategoryNav({
  dict,
  showFastQuote,
  showForum,
}: {
  dict: ReturnType<typeof getDictionary>;
  showFastQuote: boolean;
  showForum: boolean;
}) {
  const pathname = usePathname();

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const popularMakes = [
    { name: "Toyota", slug: "toyota" },
    { name: "Honda", slug: "honda" },
    { name: "VinFast", slug: "vinfast" },
    { name: "Mazda", slug: "mazda" },
    { name: "Hyundai", slug: "hyundai" },
    { name: "Kia", slug: "kia" },
    { name: "Ford", slug: "ford" },
    { name: "Mitsubishi", slug: "mitsubishi" },
    { name: "Mercedes-Benz", slug: "mercedes-benz" },
  ];

  const popularBrands = [
    { name: "Denso Japan", country: "Japan", slug: "denso" },
    { name: "Bosch Germany", country: "Germany", slug: "bosch" },
    { name: "Brembo Italy", country: "Italy", slug: "brembo" },
    { name: "Aisin Seiki", country: "Japan", slug: "aisin" },
    { name: "Mobis Korea", country: "Korea", slug: "mobis" },
    { name: "NGK Spark Plugs", country: "Japan", slug: "ngk" },
  ];

  const systems = [
    { label: dict.megaNav.engine, href: "/phu-tung?category=phu-tung-dong-co" },
    { label: dict.megaNav.brake, href: "/phu-tung?category=he-thong-phanh" },
    { label: dict.megaNav.suspension, href: "/phu-tung?category=gam-giam-xoc" },
    { label: dict.megaNav.cooling, href: "/phu-tung?category=dien-dieu-hoa" },
    { label: dict.megaNav.maintenance, href: "/phu-tung?category=dau-nhot-phu-gia" },
    { label: dict.megaNav.allParts, href: "/phu-tung" },
  ];

  const linkCls = (active: boolean) =>
    `flex items-center gap-1 py-1.5 hover:text-white/75 ${active ? "font-bold underline underline-offset-4" : ""}`;
  const panelCls = "absolute left-0 top-full z-50 rounded bg-white p-2 text-slate-800 shadow-lg";
  const itemCls = "flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-slate-50 hover:text-sky-700";
  const hover = (key: string) => ({
    onMouseEnter: () => setOpenDropdown(key),
    onMouseLeave: () => setOpenDropdown(null),
  });

  return (
    <nav className="relative z-30 mx-auto hidden max-w-page items-center justify-between whitespace-nowrap px-5 pb-1 text-xs md:flex">
      <div className="flex items-center gap-5">
        <div className="relative" {...hover("systems")}>
          <Link href="/phu-tung" className={linkCls(pathname === "/phu-tung")}>
            {dict.megaNav.partsBySystem}
            <ChevronDown className="h-3 w-3" />
          </Link>
          {openDropdown === "systems" && (
            <div className={`${panelCls} w-56`}>
              {systems.map((s) => (
                <Link key={s.href} href={s.href} className={itemCls}>
                  {s.label}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="relative" {...hover("makes")}>
          <Link href="/hang-xe" className={linkCls(pathname.startsWith("/hang-xe"))}>
            {dict.megaNav.makesAndModels}
            <ChevronDown className="h-3 w-3" />
          </Link>
          {openDropdown === "makes" && (
            <div className={`${panelCls} w-72`}>
              <div className="grid grid-cols-2">
                {popularMakes.map((m) => (
                  <Link key={m.slug} href={`/hang-xe/${m.slug}`} className={itemCls}>
                    {m.name}
                  </Link>
                ))}
              </div>
              <Link href="/hang-xe" className="block border-t border-slate-100 pt-2 text-center text-xs text-sky-700">
                {dict.megaNav.viewAllMakes}
              </Link>
            </div>
          )}
        </div>

        <div className="relative" {...hover("brands")}>
          <Link href="/thuong-hieu" className={linkCls(pathname.startsWith("/thuong-hieu"))}>
            {dict.megaNav.brandsAndOem}
            <ChevronDown className="h-3 w-3" />
          </Link>
          {openDropdown === "brands" && (
            <div className={`${panelCls} w-60`}>
              {popularBrands.map((b) => (
                <Link key={b.slug} href={`/phu-tung?brand=${b.slug}`} className={itemCls}>
                  <span>{b.name}</span>
                  <span className="text-slate-500">{b.country}</span>
                </Link>
              ))}
              <Link href="/thuong-hieu" className="block border-t border-slate-100 pt-2 text-center text-xs text-sky-700">
                {dict.megaNav.viewAllBrands}
              </Link>
            </div>
          )}
        </div>

        <Link href="/bao-hanh" className={linkCls(pathname === "/bao-hanh")}>
          {dict.megaNav.maintenancePackages}
        </Link>
        {showForum && (
          <Link href="/goc-ky-thuat" className={linkCls(pathname.startsWith("/goc-ky-thuat"))}>
            {dict.megaNav.community}
          </Link>
        )}
      </div>
      {showFastQuote && (
        <Link href="/bao-gia-si" className={linkCls(pathname === "/bao-gia-si")}>
          {dict.megaNav.wholesalePolicy}
        </Link>
      )}
    </nav>
  );
}
