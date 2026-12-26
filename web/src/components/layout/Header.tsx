"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Phone,
  MessageSquare,
  ShieldCheck,
  Search,
  Camera,
  Car,
  User as UserIcon,
  LogOut,
  Building2,
  ShoppingBag,
  Layers,
  ChevronDown,
  Wrench,
  BookOpen,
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

// Header renders the utility bar, search, and navigation in light industrial theme.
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
      {/* 01. Top Utility Hotline Bar (Deep Charcoal) */}
      <div className="w-full bg-slate-900 text-slate-300 text-xs py-1.5 px-4 sm:px-8 xl:px-12 border-b border-slate-800">
        <div className="mx-auto max-w-[1560px] flex items-center justify-between gap-2">
          <div className="flex shrink-0 items-center gap-4">
            <span className="flex items-center gap-1.5 text-sky-400 font-bold hover:text-sky-300 transition">
              <Phone className="h-3.5 w-3.5" />
              <span>{siteSettings?.hotline ? `Hotline: ${siteSettings.hotline}` : dict.topBar.hotline}</span>
            </span>
            <span className="hidden md:flex items-center gap-1 text-emerald-400">
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{siteSettings?.zalo ? `Zalo: ${siteSettings.zalo}` : dict.topBar.zalo}</span>
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-4 text-[11px]">
            {user?.role !== "SELLER" && (
              <Link
                href="/ban-hang/dang-ky"
                className="inline-flex shrink-0 items-center font-bold text-amber-400 hover:text-amber-300 transition"
              >
                {dict.storefrontSeller.becomeSeller}
              </Link>
            )}
            <span className="hidden lg:inline whitespace-nowrap text-slate-400">
              {siteSettings?.working_hours || dict.topBar.workingHours}
            </span>
            <span className="text-slate-300 hidden sm:flex min-w-0 items-center gap-1 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
              <span className="truncate">{siteSettings?.announcement || dict.topBar.genuineGuarantee}</span>
            </span>
          </div>
        </div>
      </div>

      {/* 02 & 03: Pinned Sticky Navigation Wrapper */}
      <div className="w-full sticky top-0 z-50 shadow-md bg-white">
        {/* Main Header (Crisp White with Sky Blue accents) */}
        <header className="bg-white border-b border-slate-200">
        <div className="mx-auto max-w-[1560px] flex flex-wrap lg:flex-nowrap items-center justify-between px-3 sm:px-8 xl:px-12 py-2.5 sm:py-3 gap-2 sm:gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 min-h-[44px]">
            <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-sky-600 text-white font-black text-sm sm:text-base shadow-sm shrink-0">
              KV
            </span>
            <div className="hidden min-[480px]:block">
              <span className="block text-sm sm:text-xl font-black tracking-tight text-slate-900 leading-none whitespace-nowrap">
                {dict.brand.name}
                <span className="text-sky-600">{dict.brand.extension}</span>
              </span>
              <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider hidden 2xl:block mt-1">
                {dict.brand.tagline}
              </span>
            </div>
          </Link>

          {/* Mega Search Bar: its own full-width row below lg, inline from lg up. */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const sp = new URLSearchParams();
              if (searchQuery.trim()) sp.set("q", searchQuery.trim());
              if (searchCategory && searchCategory !== "ALL") sp.set("category", searchCategory);
              const query = sp.toString() ? `?${sp.toString()}` : "";
              router.push(`/phu-tung${query}`);
            }}
            className="order-last flex w-full min-h-[44px] lg:order-none lg:w-auto lg:min-h-0 lg:flex-1 min-w-0 lg:max-w-2xl lg:mx-2 xl:mx-6 items-center rounded-xl bg-slate-50 border border-slate-300 focus-within:border-sky-600 focus-within:bg-white p-1 transition relative"
          >
            <select
              aria-label={dict.hero.allCategories}
              value={searchCategory}
              onChange={(e) => setSearchCategory(e.target.value)}
              className="hidden xl:block bg-white text-slate-700 text-xs font-semibold rounded-lg px-2.5 py-1.5 border border-slate-200 outline-none focus:outline-none cursor-pointer max-w-[150px] truncate"
            >
              <option value="ALL">{dict.hero.allCategories}</option>
              {categories.length > 0 ? (
                categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))
              ) : (
                <>
                  <option value="phu-tung-dong-co">{dict.hero.engineParts}</option>
                  <option value="he-thong-phanh">{dict.hero.brakeChassis}</option>
                  <option value="dien-dieu-hoa">{dict.hero.electricAircon}</option>
                </>
              )}
            </select>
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
              className="w-full min-w-0 px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 bg-transparent border-0 outline-none focus:outline-none focus:ring-0"
            />
            <button
              type="button"
              onClick={() => setIsVinScannerOpen(true)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-slate-100 transition mr-1"
              title={dict.hero.scanVin}
            >
              <Camera className="h-4 w-4 text-sky-600" />
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-sm"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{dict.hero.searchAction}</span>
            </button>

            <SearchAutocomplete
              query={searchQuery}
              isOpen={isAutocompleteOpen}
              onClose={() => setIsAutocompleteOpen(false)}
              dict={dict}
            />
          </form>

          {/* Right Actions: My Garage, Profile, Cart */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Garage link with the chosen car; without room for the label it only repeats the profile link. */}
            <Link
              href="/ho-so"
              aria-label={dict.profileModal.garageVehicles}
              className="hidden xl:flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100/70 px-3 py-1.5 text-xs text-sky-800 transition shrink-0"
            >
              <Car className="h-4 w-4 text-sky-600 shrink-0" />
              <div className="text-left">
                <span className="block text-[9px] uppercase font-bold text-sky-600 leading-none">
                  {dict.profileModal.garageVehicles.split(" ")[0]}
                </span>
                <span title={activeCarFilter || storedCarFilter || dict.hero.selectYourCar} className="block text-xs font-bold text-slate-900 max-w-[130px] truncate leading-tight">
                  {activeCarFilter || storedCarFilter || dict.hero.selectYourCar}
                </span>
              </div>
            </Link>

            {/* User Session Profile Link */}
            {!isLoading && (
              <>
                {user ? (
                  <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                    <Link
                      href="/ho-so"
                      aria-label={user.full_name}
                      className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 py-1 px-2 sm:px-2.5 min-h-[44px] min-w-[44px] justify-center sm:min-h-0 sm:min-w-0 rounded-xl border border-slate-200 transition shrink-0"
                    >
                      {user.role === "GARAGE" && siteSettings?.feature_flags?.b2b_garage === true ? (
                        <Building2 className="h-4 w-4 text-amber-600 shrink-0" />
                      ) : user.role === "ADMIN" ? (
                        <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <UserIcon className="h-4 w-4 text-sky-600 shrink-0" />
                      )}
                      <div className="text-left">
                        <span title={user.full_name} className="hidden xl:block text-xs font-bold text-slate-800 leading-tight max-w-[100px] truncate">
                          {user.full_name}
                        </span>
                        <span className="text-[9px] uppercase font-bold text-sky-700 hidden xl:block leading-tight">
                          {user.role}
                        </span>
                      </div>
                    </Link>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href="/dang-nhap"
                      className="min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 flex items-center text-xs font-bold text-slate-700 hover:text-sky-600 transition"
                    >
                      {dict.nav.login}
                    </Link>
                    <Link
                      href="/dang-ky"
                      className="min-h-[36px] px-3 sm:px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white shadow-sm hidden sm:flex items-center transition"
                    >
                      {dict.nav.register}
                    </Link>
                  </div>
                )}
              </>
            )}

            {/* Orders Trigger */}
            {user && (
              <Link
                href="/don-hang"
                className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl border border-slate-200 bg-slate-100 hover:bg-sky-50 hover:border-sky-300 hidden sm:flex items-center justify-center text-slate-700 hover:text-sky-600 transition shrink-0"
                title={dict.ordersPage.headerNav}
              >
                <Package className="h-4 w-4" />
              </Link>
            )}

            {/* Cart Trigger */}
            {user && <NotificationBell />}
            <Link
              id="kv-header-cart-btn"
              href="/gio-hang"
              className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl border border-slate-200 bg-slate-100 hover:bg-sky-50 hover:border-sky-300 flex items-center justify-center relative text-slate-700 hover:text-sky-600 transition shrink-0"
              title={dict.hero.cartTitle}
            >
              <ShoppingBag className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-sky-600 text-[9px] font-black text-white">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Sign-out sits last so it is not hit by mistake between everyday actions. */}
            {!isLoading && user && (
              <button
                type="button"
                onClick={logout}
                title={dict.nav.logout}
                aria-label={dict.nav.logout}
                className="h-11 w-11 sm:h-9 sm:w-9 flex items-center justify-center rounded-xl border border-slate-200 bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 transition shrink-0"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 03. Horizontal Mega Category Bar (Dynamic active indicator with Suspense boundary) */}
      <Suspense
        fallback={
          <nav className="hidden md:block bg-slate-900 border-b border-slate-800 text-xs font-semibold text-slate-200">
            <div className="mx-auto max-w-[1560px] flex items-center justify-between px-4 sm:px-8 xl:px-12 py-2.5">
              <div className="flex items-center gap-6">
                <span className="flex items-center gap-2 text-sky-400 font-bold">
                  <Layers className="h-4 w-4" />
                  <span>{dict.megaNav.allCategories}</span>
                </span>
              </div>
            </div>
          </nav>
        }
      >
        <MegaCategoryNav
          dict={dict}
          showFastQuote={siteSettings?.feature_flags?.b2b_garage === true && siteSettings.feature_flags.b2b_fast_quote !== false}
          showForum={siteSettings?.feature_flags?.forum === true}
        />
      </Suspense>
      </div>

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

  return (
    <nav className="hidden md:block bg-slate-900 border-b border-slate-800 text-xs font-semibold text-slate-200 relative z-30 whitespace-nowrap">
      <div className="mx-auto max-w-[1560px] flex items-center justify-between px-4 sm:px-8 xl:px-12 py-2">
        <div className="flex items-center gap-3 lg:gap-6">
          {/* 1. Diễn Đàn */}
          {showForum && (
            <Link
              href="/goc-ky-thuat"
              className={`flex items-center gap-1.5 py-1.5 transition pb-0.5 border-b-2 ${
                pathname.startsWith("/goc-ky-thuat")
                  ? "text-sky-400 font-bold border-sky-400"
                  : "text-slate-300 hover:text-white font-medium border-transparent"
              }`}
            >
              <BookOpen className="hidden lg:block h-4 w-4" />
              <span>{dict.megaNav.community}</span>
            </Link>
          )}

          {/* 2. Phụ Tùng Theo Hệ Thống */}
          <div
            className="relative"
            onMouseEnter={() => setOpenDropdown("systems")}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <Link
              href="/phu-tung"
              className={`flex items-center gap-1.5 py-1.5 transition pb-0.5 border-b-2 ${
                pathname === "/phu-tung"
                  ? "text-sky-400 font-bold border-sky-400"
                  : "text-slate-300 hover:text-white font-medium border-transparent"
              }`}
            >
              <Layers className="hidden lg:block h-4 w-4" />
              <span>{dict.megaNav.partsBySystem}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </Link>

            {openDropdown === "systems" && (
              <div className="absolute top-full left-0 w-56 rounded-xl bg-slate-950 border border-slate-800 shadow-md p-2 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                {systems.map((s, idx) => (
                  <Link
                    key={idx}
                    href={s.href}
                    className="block px-3 py-2 text-xs rounded-xl text-slate-300 hover:text-white hover:bg-sky-950/60 font-medium transition"
                  >
                    {s.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* 3. Tra Cứu Theo Hãng Xe */}
          <div
            className="relative"
            onMouseEnter={() => setOpenDropdown("makes")}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <Link
              href="/hang-xe"
              className={`flex items-center gap-1.5 py-1.5 transition pb-0.5 border-b-2 ${
                pathname.startsWith("/hang-xe")
                  ? "text-sky-400 font-bold border-sky-400"
                  : "text-slate-300 hover:text-white font-medium border-transparent"
              }`}
            >
              <Car className="hidden lg:block h-4 w-4" />
              <span>{dict.megaNav.makesAndModels}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </Link>

            {openDropdown === "makes" && (
              <div className="absolute top-full left-0 w-64 rounded-xl bg-slate-950 border border-slate-800 shadow-md p-3 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="grid grid-cols-2 gap-1 mb-2">
                  {popularMakes.map((m) => (
                    <Link
                      key={m.slug}
                      href={`/hang-xe/${m.slug}`}
                      className="px-2.5 py-1.5 text-xs rounded-lg text-slate-300 hover:text-white hover:bg-sky-950/60 font-medium transition text-center"
                    >
                      {m.name}
                    </Link>
                  ))}
                </div>
                <Link
                  href="/hang-xe"
                  className="block text-center text-[11px] font-bold text-sky-400 hover:text-sky-300 pt-2 border-t border-slate-800/80 transition"
                >
                  {dict.megaNav.viewAllMakes}
                </Link>
              </div>
            )}
          </div>

          {/* 3. Thương Hiệu & OEM */}
          <div
            className="relative"
            onMouseEnter={() => setOpenDropdown("brands")}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <Link
              href="/thuong-hieu"
              className={`flex items-center gap-1.5 py-1.5 transition pb-0.5 border-b-2 ${
                pathname.startsWith("/thuong-hieu")
                  ? "text-sky-400 font-bold border-sky-400"
                  : "text-slate-300 hover:text-white font-medium border-transparent"
              }`}
            >
              <ShieldCheck className="hidden lg:block h-4 w-4" />
              <span>{dict.megaNav.brandsAndOem}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </Link>

            {openDropdown === "brands" && (
              <div className="absolute top-full left-0 w-60 rounded-xl bg-slate-950 border border-slate-800 shadow-md p-3 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="space-y-1 mb-2">
                  {popularBrands.map((b) => (
                    <Link
                      key={b.slug}
                      href={`/phu-tung?brand=${b.slug}`}
                      className="flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg text-slate-300 hover:text-white hover:bg-sky-950/60 font-medium transition"
                    >
                      <span>{b.name}</span>
                      <span className="text-[10px] text-slate-400 font-normal">{b.country}</span>
                    </Link>
                  ))}
                </div>
                <Link
                  href="/thuong-hieu"
                  className="block text-center text-[11px] font-bold text-sky-400 hover:text-sky-300 pt-2 border-t border-slate-800/80 transition"
                >
                  {dict.megaNav.viewAllBrands}
                </Link>
              </div>
            )}
          </div>

          {/* 4. Gói Bảo Dưỡng */}
          <Link
            href="/bao-hanh"
            className={`flex items-center gap-1.5 py-1.5 transition pb-0.5 border-b-2 ${
              pathname === "/bao-hanh"
                ? "text-sky-400 font-bold border-sky-400"
                : "text-slate-300 hover:text-white font-medium border-transparent"
            }`}
          >
            <Wrench className="hidden lg:block h-4 w-4" />
            <span>{dict.megaNav.maintenancePackages}</span>
          </Link>
        </div>

        {/* Right Action Shortcuts */}
        {showFastQuote && (
          <div className="flex items-center gap-4 text-[11px]">
            <Link
              href="/bao-gia-si"
              className="text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 transition"
            >
              <span>{dict.megaNav.wholesalePolicy}</span>
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}

