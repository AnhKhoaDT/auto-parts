"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Filter,
  RotateCcw,
  Wrench,
  ChevronRight,
  Disc,
  Cpu,
  Zap,
  Droplet,
  Layers,
  Info,
} from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { catalogApi, Category, MarketingBanner, Vehicle } from "@/lib/api";

interface HeroWithSidebarProps {
  dict: ReturnType<typeof getDictionary>;
  selectedYear: string;
  setSelectedYear: (y: string) => void;
  selectedMake: string;
  setSelectedMake: (m: string) => void;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
  selectedEngine: string;
  setSelectedEngine: (e: string) => void;
  activeCarFilter: string;
  onApplyVehicle: (e: React.FormEvent) => void;
  onResetVehicle: () => void;
}

// Fallback seed vehicles if catalog API is temporarily unreachable
const defaultVehicles: Vehicle[] = [
  { id: "v1", make: "Toyota", model: "Vios", year_from: 2018, year_to: 2024, engine: "1.5L 2NR-FE (Xăng)", fuel_type: "GASOLINE", created_at: "" },
  { id: "v2", make: "Toyota", model: "Corolla Cross", year_from: 2020, year_to: 2024, engine: "1.8L 2ZR-FE / Hybrid", fuel_type: "HYBRID", created_at: "" },
  { id: "v3", make: "Toyota", model: "Camry", year_from: 2019, year_to: 2024, engine: "2.0L / 2.5L Dynamic Force", fuel_type: "GASOLINE", created_at: "" },
  { id: "v4", make: "Toyota", model: "Fortuner", year_from: 2017, year_to: 2024, engine: "2.4L Diesel 2GD-FTV", fuel_type: "DIESEL", created_at: "" },
  { id: "v5", make: "Honda", model: "City", year_from: 2020, year_to: 2024, engine: "1.5L L15B DOHC i-VTEC", fuel_type: "GASOLINE", created_at: "" },
  { id: "v6", make: "Honda", model: "CR-V", year_from: 2018, year_to: 2024, engine: "1.5L VTEC Turbo L15BG", fuel_type: "GASOLINE", created_at: "" },
  { id: "v7", make: "Honda", model: "Civic", year_from: 2019, year_to: 2024, engine: "1.5L Turbo Earth Dreams", fuel_type: "GASOLINE", created_at: "" },
  { id: "v8", make: "Mazda", model: "Mazda 3", year_from: 2019, year_to: 2024, engine: "1.5L SkyActiv-G", fuel_type: "GASOLINE", created_at: "" },
  { id: "v9", make: "Mazda", model: "CX-5", year_from: 2018, year_to: 2024, engine: "2.0L / 2.5L SkyActiv-G", fuel_type: "GASOLINE", created_at: "" },
  { id: "v10", make: "Hyundai", model: "Accent", year_from: 2018, year_to: 2024, engine: "1.4L Kappa MPI", fuel_type: "GASOLINE", created_at: "" },
  { id: "v11", make: "Hyundai", model: "Santa Fe", year_from: 2019, year_to: 2024, engine: "2.2L SmartStream Diesel", fuel_type: "DIESEL", created_at: "" },
  { id: "v12", make: "Kia", model: "Seltos", year_from: 2020, year_to: 2024, engine: "1.4L Turbo Kappa", fuel_type: "GASOLINE", created_at: "" },
  { id: "v13", make: "Kia", model: "K3", year_from: 2021, year_to: 2024, engine: "1.6L Gamma MPI", fuel_type: "GASOLINE", created_at: "" },
  { id: "v14", make: "Ford", model: "Ranger", year_from: 2018, year_to: 2024, engine: "2.0L Single/Bi-Turbo Diesel", fuel_type: "DIESEL", created_at: "" },
  { id: "v15", make: "Mitsubishi", model: "Xpander", year_from: 2018, year_to: 2024, engine: "1.5L MIVEC 4A91", fuel_type: "GASOLINE", created_at: "" },
  { id: "v16", make: "Mercedes-Benz", model: "C-Class", year_from: 2019, year_to: 2024, engine: "C200 / C300 2.0L Turbo", fuel_type: "GASOLINE", created_at: "" },
  { id: "v17", make: "VinFast", model: "VF 3", year_from: 2024, year_to: 2026, engine: "Motor Điện 32kW (LFP)", fuel_type: "ELECTRIC", created_at: "" },
  { id: "v18", make: "VinFast", model: "VF 5 Plus", year_from: 2023, year_to: 2026, engine: "Motor Điện 100kW (LFP)", fuel_type: "ELECTRIC", created_at: "" },
  { id: "v19", make: "VinFast", model: "VF 8", year_from: 2022, year_to: 2026, engine: "Dual Motor AWD 300kW", fuel_type: "ELECTRIC", created_at: "" },
  { id: "v20", make: "Hyundai", model: "Ioniq 5", year_from: 2023, year_to: 2026, engine: "Electric 160kW (72.6kWh)", fuel_type: "ELECTRIC", created_at: "" },
  { id: "v21", make: "BYD", model: "Atto 3", year_from: 2024, year_to: 2026, engine: "Electric 150kW Blade Battery", fuel_type: "ELECTRIC", created_at: "" },
];

// HeroWithSidebar pairs the catalog category drawer with an EPC vehicle cascading filter.
export default function HeroWithSidebar({
  dict,
  selectedMake,
  setSelectedMake,
  selectedModel,
  setSelectedModel,
  selectedEngine,
  setSelectedEngine,
  activeCarFilter,
  onApplyVehicle,
  onResetVehicle,
}: HeroWithSidebarProps) {
  const [activeBanner, setActiveBanner] = useState<MarketingBanner | null>(null);
  const [apiCategories, setApiCategories] = useState<Category[]>([]);
  const [apiVehicles, setApiVehicles] = useState<Vehicle[]>([]);

  useEffect(() => {
    let isMounted = true;
    catalogApi.getBanners().then((res) => {
      if (isMounted && res.banners && res.banners.length > 0) {
        setActiveBanner(res.banners[0]);
      }
    }).catch(() => {
      // Fallback to static localized dictionary banner
    });

    catalogApi.getCategories().then((res) => {
      if (isMounted && res.categories && res.categories.length > 0) {
        setApiCategories(res.categories);
      }
    }).catch(() => {
      // Fallback to static localized categories
    });

    catalogApi.getVehicles().then((res) => {
      if (isMounted && res.vehicles && res.vehicles.length > 0) {
        setApiVehicles(res.vehicles);
      }
    }).catch(() => {
      // Fallback to local default vehicles
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const quickCategories = [
    { id: "engine", slug: "phu-tung-dong-co", icon: Cpu, name: dict.hero.engineCat, count: "1.240" },
    { id: "brake", slug: "he-thong-phanh", icon: Disc, name: dict.hero.brakeCat, count: "890" },
    { id: "suspension", slug: "gam-giam-xoc", icon: Wrench, name: dict.hero.suspensionCat, count: "950" },
    { id: "cooling", slug: "dien-dieu-hoa", icon: Zap, name: dict.hero.coolingCat, count: "620" },
    { id: "oil", slug: "dau-nhot-phu-gia", icon: Droplet, name: dict.hero.oilCat, count: "340" },
  ];

  const categoriesList =
    apiCategories.length > 0
      ? apiCategories.map((c) => ({
          id: c.id,
          slug: c.slug,
          icon: Layers,
          name: c.name,
        }))
      : quickCategories;

  const allVehicles = apiVehicles.length > 0 ? apiVehicles : defaultVehicles;
  const [selectedFuel, setSelectedFuel] = useState<string>("ALL");

  const fuelFilteredVehicles =
    selectedFuel === "ALL"
      ? allVehicles
      : allVehicles.filter((v) => v.fuel_type === selectedFuel);

  const availableMakes = Array.from(new Set(fuelFilteredVehicles.map((v) => v.make)));

  const availableModels = selectedMake
    ? Array.from(new Set(fuelFilteredVehicles.filter((v) => v.make === selectedMake).map((v) => v.model)))
    : [];

  const availableEngines = selectedMake && selectedModel
    ? Array.from(
        new Set(
          fuelFilteredVehicles
            .filter((v) => v.make === selectedMake && v.model === selectedModel)
            .map((v) => v.engine)
        )
      )
    : [];

  const handleFuelChange = (newFuel: string) => {
    setSelectedFuel(newFuel);
    const list =
      newFuel === "ALL" ? allVehicles : allVehicles.filter((v) => v.fuel_type === newFuel);
    const firstMake = list[0]?.make || "";
    setSelectedMake(firstMake);
    const firstModel = list.find((v) => v.make === firstMake)?.model || "";
    setSelectedModel(firstModel);
    const firstEngine =
      list.find((v) => v.make === firstMake && v.model === firstModel)?.engine || "";
    setSelectedEngine(firstEngine);
  };

  const handleMakeChange = (newMake: string) => {
    setSelectedMake(newMake);
    const matchingModels = Array.from(
      new Set(fuelFilteredVehicles.filter((v) => v.make === newMake).map((v) => v.model))
    );
    if (matchingModels.length > 0) {
      const nextModel = matchingModels[0];
      setSelectedModel(nextModel);
      const matchingEngines = Array.from(
        new Set(
          fuelFilteredVehicles
            .filter((v) => v.make === newMake && v.model === nextModel)
            .map((v) => v.engine)
        )
      );
      setSelectedEngine(matchingEngines[0] || "");
    } else {
      setSelectedModel("");
      setSelectedEngine("");
    }
  };

  const handleModelChange = (newModel: string) => {
    setSelectedModel(newModel);
    const matchingEngines = Array.from(
      new Set(
        fuelFilteredVehicles
          .filter((v) => v.make === selectedMake && v.model === newModel)
          .map((v) => v.engine)
      )
    );
    setSelectedEngine(matchingEngines[0] || "");
  };

  const popularMakes = [
    "Toyota",
    "Honda",
    "Mazda",
    "Hyundai",
    "Kia",
    "Ford",
    "Mitsubishi",
    "Mercedes-Benz",
  ];

  const badgeText = activeBanner?.badge ?? dict.hero.badge;
  const titleText = activeBanner?.title ?? dict.hero.title;
  const subtitleText = activeBanner?.subtitle ?? dict.hero.subtitle;
  const linkUrl = activeBanner?.link_url ?? "/phu-tung";

  return (
    <div className="grid grid-cols-12 gap-4 lg:gap-6 items-start">
      {/* Left Sidebar: Quick Systems & Popular Makes (Desktop) */}
      <aside className="hidden lg:block lg:col-span-3 space-y-4">
        {/* Systems Category Drawer */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center gap-2 pb-3 mb-2 border-b border-slate-100">
            <Layers className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
              {dict.hero.categoryDrawer}
            </h3>
          </div>
          <ul className="space-y-1">
            {categoriesList.map((c) => {
              const Icon = c.icon;
              return (
                <li key={c.id}>
                  <Link
                    href={`/phu-tung?category=${c.slug}`}
                    className="flex items-center justify-between p-2 rounded-xl text-xs text-slate-700 hover:bg-sky-50 hover:text-sky-700 transition group"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-slate-500 group-hover:text-sky-600 transition" />
                      <span className="font-medium">{c.name}</span>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-sky-600 transition" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Popular Car Makes Selector */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 pb-2 mb-3 border-b border-slate-100">
            {dict.hero.popularMakes}
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {popularMakes.map((make) => {
              const isSelected = selectedMake === make;
              return (
                <button
                  key={make}
                  type="button"
                  onClick={() => handleMakeChange(make)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold text-center border transition ${
                    isSelected
                      ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                  }`}
                >
                  {make}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right Column: Hero Banner + Vehicle Fitment Selector Widget */}
      <div className="col-span-12 lg:col-span-9 space-y-4">
        {/* Editorial Hero Technical Banner */}
        <div className="rounded-xl bg-slate-900 p-6 sm:p-8 text-white shadow-md relative overflow-hidden group">
          <div className="relative z-10 max-w-xl">
            {badgeText && (
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 border border-sky-400/40 px-3 py-1 text-xs font-semibold text-sky-300">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>{badgeText}</span>
              </div>
            )}

            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white mb-2 leading-tight">
              {linkUrl ? (
                <Link href={linkUrl} className="hover:text-sky-300 transition-colors">
                  {titleText}
                </Link>
              ) : (
                titleText
              )}
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 mb-0 leading-relaxed">
              {subtitleText}
            </p>
          </div>
        </div>

        {/* Vehicle Fitment Filter Bar (EPC Selector Widget) */}
        <form
          onSubmit={onApplyVehicle}
          className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold text-slate-900">{dict.vehicleFilter.title}</h3>
            </div>
            <span className="text-xs text-slate-500">{dict.vehicleFilter.subtitle}</span>
          </div>

          {/* Sequential Step Guidance Bar */}
          <div className="mb-4 flex items-center gap-2.5 rounded-xl bg-sky-50 border border-sky-100 px-3.5 py-2 text-xs text-sky-900">
            <Info className="h-4 w-4 shrink-0 text-sky-600" />
            <span className="font-medium leading-relaxed">
              {dict.vehicleFilter.guideTip}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            {/* Step 1: Fuel / Powertrain Type (Gasoline / Electric / Hybrid / Diesel) */}
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-slate-900 text-[10px] font-black text-white shrink-0">
                  1
                </span>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  {dict.vehicleFilter.selectFuel}
                </label>
              </div>
              <select
              aria-label={dict.vehicleFilter.selectFuel}
                value={selectedFuel}
                onChange={(e) => handleFuelChange(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:border-sky-600 focus:bg-white transition"
              >
                <option value="ALL">{dict.vehicleFilter.allFuels}</option>
                <option value="GASOLINE">{dict.vehicleFilter.fuelGasoline}</option>
                <option value="ELECTRIC">{dict.vehicleFilter.fuelElectric}</option>
                <option value="HYBRID">{dict.vehicleFilter.fuelHybrid}</option>
                <option value="DIESEL">{dict.vehicleFilter.fuelDiesel}</option>
              </select>
            </div>

            {/* Step 2: Make */}
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-slate-900 text-[10px] font-black text-white shrink-0">
                  2
                </span>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  {dict.vehicleFilter.selectMake}
                </label>
              </div>
              <select
              aria-label={dict.vehicleFilter.selectMake}
                value={selectedMake}
                onChange={(e) => handleMakeChange(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:border-sky-600 focus:bg-white transition"
              >
                <option value="">{dict.vehicleFilter.chooseMake}</option>
                {availableMakes.map((make) => (
                  <option key={make} value={make}>
                    {make}
                  </option>
                ))}
              </select>
            </div>

            {/* Step 3: Model */}
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span
                  className={`inline-flex items-center justify-center h-4 w-4 rounded-full text-[10px] font-black text-white shrink-0 ${
                    selectedMake ? "bg-slate-900" : "bg-slate-500"
                  }`}
                >
                  3
                </span>
                <label
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    selectedMake ? "text-slate-700" : "text-slate-500"
                  }`}
                >
                  {dict.vehicleFilter.selectModel}
                </label>
              </div>
              <select
              aria-label={dict.vehicleFilter.selectModel}
                disabled={!selectedMake}
                value={selectedModel}
                onChange={(e) => handleModelChange(e.target.value)}
                className={`w-full min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold focus:outline-none transition ${
                  !selectedMake
                    ? "bg-slate-100/70 border-slate-200 text-slate-500 cursor-not-allowed"
                    : "bg-slate-50 border-slate-200 text-slate-800 focus:border-sky-600 focus:bg-white"
                }`}
              >
                {!selectedMake ? (
                  <option value="">{dict.vehicleFilter.selectMakeFirst}</option>
                ) : (
                  <>
                    <option value="">{dict.vehicleFilter.chooseModel}</option>
                    {availableModels.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            {/* Step 4: Engine */}
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <span
                  className={`inline-flex items-center justify-center h-4 w-4 rounded-full text-[10px] font-black text-white shrink-0 ${
                    selectedModel ? "bg-slate-900" : "bg-slate-500"
                  }`}
                >
                  4
                </span>
                <label
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    selectedModel ? "text-slate-700" : "text-slate-500"
                  }`}
                >
                  {dict.vehicleFilter.selectEngine}
                </label>
              </div>
              <select
              aria-label={dict.vehicleFilter.selectEngine}
                disabled={!selectedModel}
                value={selectedEngine}
                onChange={(e) => setSelectedEngine(e.target.value)}
                className={`w-full min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold focus:outline-none transition ${
                  !selectedModel
                    ? "bg-slate-100/70 border-slate-200 text-slate-500 cursor-not-allowed"
                    : "bg-slate-50 border-slate-200 text-slate-800 focus:border-sky-600 focus:bg-white"
                }`}
              >
                {!selectedModel ? (
                  <option value="">{dict.vehicleFilter.selectModelFirst}</option>
                ) : (
                  <>
                    <option value="">{dict.vehicleFilter.chooseEngine}</option>
                    {availableEngines.map((engine) => (
                      <option key={engine} value={engine}>
                        {engine}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
            {activeCarFilter ? (
              <div className="text-xs text-sky-700 font-medium">
                <span>{dict.vehicleFilter.selectedNotice}</span>
                <strong className="text-slate-900 block sm:inline sm:ml-1 font-bold">
                  {activeCarFilter}
                </strong>
              </div>
            ) : (
              <span className="text-xs text-slate-500">{dict.vehicleFilter.notSelected}</span>
            )}

            <div className="flex gap-2 shrink-0 justify-end">
              <button
                type="button"
                onClick={onResetVehicle}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold flex items-center gap-1.5 transition shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{dict.vehicleFilter.resetFilter}</span>
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition shrink-0"
              >
                {dict.vehicleFilter.applyFilter}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
