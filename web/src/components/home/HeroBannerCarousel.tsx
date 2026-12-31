"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { MarketingBanner, Vehicle } from "@/lib/api";

interface HeroBannerCarouselProps {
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
  initialBanners?: MarketingBanner[];
  initialVehicles?: Vehicle[];
}

// Single empty banner: text falls back to the localized hero dictionary.
const DEFAULT_BANNERS: MarketingBanner[] = [
  {
    id: "banner-default",
    badge: "",
    title: "",
    subtitle: "",
    link_url: "/phu-tung",
    image_url: "",
    gradient_style: "",
    is_active: true,
    display_order: 1,
    created_at: "",
    updated_at: "",
  },
];

// HeroBannerCarousel renders an admin-controlled promotional slider paired with a cascading vehicle filter.
export default function HeroBannerCarousel({
  dict,
  selectedYear,
  setSelectedYear,
  selectedMake,
  setSelectedMake,
  selectedModel,
  setSelectedModel,
  selectedEngine,
  setSelectedEngine,
  activeCarFilter,
  onApplyVehicle,
  onResetVehicle,
  initialBanners,
  initialVehicles,
}: HeroBannerCarouselProps) {
  const initialBannerList =
    initialBanners && initialBanners.length > 0 ? initialBanners : DEFAULT_BANNERS;
  const [banners, setBanners] = useState<MarketingBanner[]>(initialBannerList);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [apiVehicles, setApiVehicles] = useState<Vehicle[]>(
    initialVehicles ?? []
  );
  // With three or more banners the 2nd and 3rd sit beside the slider instead of inside it.
  const sideBanners = banners.length >= 3 ? banners.slice(1, 3) : [];
  const mainBanners = banners.filter((b) => !sideBanners.includes(b));
  const slideCount = mainBanners.length;
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (initialBanners && initialBanners.length > 0) setBanners(initialBanners);
    if (initialVehicles && initialVehicles.length > 0) {
      setApiVehicles(initialVehicles);
    }
  }, [initialBanners, initialVehicles]);

  // Automatic carousel rotation every 5 seconds unless hovered
  useEffect(() => {
    if (slideCount <= 1 || isPaused) return;

    timerRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slideCount);
    }, 5000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [slideCount, isPaused]);

  const handlePrevSlide = () => {
    if (slideCount === 0) return;
    setCurrentSlide((prev) => (prev - 1 + slideCount) % slideCount);
  };

  const handleNextSlide = () => {
    if (slideCount === 0) return;
    setCurrentSlide((prev) => (prev + 1) % slideCount);
  };

  const allVehicles = apiVehicles;

  // Years come from the fetched vehicle ranges, newest first.
  const availableYears = (() => {
    const set = new Set<string>();
    allVehicles.forEach((v) => {
      for (let y = v.year_from; y <= v.year_to; y++) set.add(String(y));
    });
    return Array.from(set).sort((x, y) => Number(y) - Number(x));
  })();
  const availableMakes = Array.from(new Set(allVehicles.map((v) => v.make)));

  const availableModels = selectedMake
    ? Array.from(new Set(allVehicles.filter((v) => v.make === selectedMake).map((v) => v.model)))
    : [];

  const availableEngines = selectedMake && selectedModel
    ? Array.from(
        new Set(
          allVehicles
            .filter((v) => v.make === selectedMake && v.model === selectedModel)
            .map((v) => v.engine)
        )
      )
    : [];

  const handleMakeChange = (newMake: string) => {
    setSelectedMake(newMake);
    const matchingModels = Array.from(
      new Set(allVehicles.filter((v) => v.make === newMake).map((v) => v.model))
    );
    if (matchingModels.length > 0) {
      const nextModel = matchingModels[0];
      setSelectedModel(nextModel);
      const matchingEngines = Array.from(
        new Set(
          allVehicles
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
        allVehicles
          .filter((v) => v.make === selectedMake && v.model === newModel)
          .map((v) => v.engine)
      )
    );
    setSelectedEngine(matchingEngines[0] || "");
  };

  const selectCls =
    "h-10 w-full min-w-0 border border-slate-300 bg-white px-2 text-sm text-slate-800 focus:border-sky-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500";

  return (
    <div className="space-y-4">
      <div className={`grid gap-1.5 ${sideBanners.length ? "lg:grid-cols-3" : ""}`}>
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="relative flex min-h-[200px] overflow-hidden bg-brand-navy text-white sm:min-h-[260px] lg:col-span-2"
        >
          <div
            className="flex w-full transition-transform duration-500 ease-in-out"
            style={{ transform: `translateX(-${currentSlide * 100}%)` }}
          >
            {mainBanners.map((b, idx) => (
              <Link
                key={b.id || idx}
                href={b.link_url || "/phu-tung"}
                className="flex w-full min-w-full shrink-0 flex-col justify-center px-6 py-8 sm:px-14"
              >
                <span className="mb-2 text-xs text-amber-300 sm:text-sm">{b.badge || dict.hero.badge}</span>
                <span className="font-display max-w-xl text-3xl font-black leading-tight sm:text-5xl">
                  {b.title || dict.hero.title}
                </span>
                <span className="mt-3 max-w-lg text-sm leading-relaxed text-slate-200">
                  {b.subtitle || dict.hero.subtitle}
                </span>
              </Link>
            ))}
          </div>

          {mainBanners.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrevSlide}
                aria-label={dict.hero.prevSlide}
                className="absolute left-0 top-1/2 flex h-14 w-9 -translate-y-1/2 items-center justify-center bg-black/25 hover:bg-black/45"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={handleNextSlide}
                aria-label={dict.hero.nextSlide}
                className="absolute right-0 top-1/2 flex h-14 w-9 -translate-y-1/2 items-center justify-center bg-black/25 hover:bg-black/45"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
        </div>

        {sideBanners.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
            {sideBanners.map((b, idx) => (
              <Link
                key={b.id}
                href={b.link_url || "/phu-tung"}
                className={`flex flex-col justify-center p-4 sm:px-6 ${idx === 0 ? "bg-sky-100 text-sky-950" : "bg-amber-100 text-amber-950"}`}
              >
                <span className="font-display text-lg font-black leading-tight sm:text-2xl">{b.title}</span>
                <span className="mt-1 text-xs">{b.badge}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={onApplyVehicle} className="bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-base text-slate-600">{dict.vehicleFilter.title}</h2>
          <span className={`text-xs ${activeCarFilter ? "text-sky-700" : "text-slate-500"}`}>
            {activeCarFilter ? `${dict.vehicleFilter.selectedNotice} ${activeCarFilter}` : dict.vehicleFilter.subtitle}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-[150px_1fr_1fr_1fr_auto_auto]">
          <select
            aria-label={dict.vehicleFilter.selectYear}
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className={selectCls}
          >
            <option value="">{dict.vehicleFilter.selectYear}</option>
            {availableYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
          <select
            aria-label={dict.vehicleFilter.selectMake}
            value={selectedMake}
            onChange={(e) => handleMakeChange(e.target.value)}
            className={selectCls}
          >
            <option value="">{dict.vehicleFilter.chooseMake}</option>
            {availableMakes.map((make) => (
              <option key={make} value={make}>
                {make}
              </option>
            ))}
          </select>
          <select
            aria-label={dict.vehicleFilter.selectModel}
            disabled={!selectedMake}
            value={selectedModel}
            onChange={(e) => handleModelChange(e.target.value)}
            className={selectCls}
          >
            <option value="">{dict.vehicleFilter.chooseModel}</option>
            {availableModels.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
          <select
            aria-label={dict.vehicleFilter.selectEngine}
            disabled={!selectedModel}
            value={selectedEngine}
            onChange={(e) => setSelectedEngine(e.target.value)}
            className={selectCls}
          >
            <option value="">{dict.vehicleFilter.chooseEngine}</option>
            {availableEngines.map((engine) => (
              <option key={engine} value={engine}>
                {engine}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onResetVehicle}
            className="h-10 border border-slate-300 px-4 text-sm text-slate-700 hover:bg-slate-50"
          >
            {dict.vehicleFilter.resetFilter}
          </button>
          <button type="submit" className="h-10 bg-sky-600 px-5 text-sm text-white hover:bg-sky-800">
            {dict.vehicleFilter.applyFilter}
          </button>
        </div>
      </form>
    </div>
  );
}
