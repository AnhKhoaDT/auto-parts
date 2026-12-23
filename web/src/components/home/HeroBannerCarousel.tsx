"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Filter,
  RotateCcw,
  Info,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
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
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (initialBanners && initialBanners.length > 0) setBanners(initialBanners);
    if (initialVehicles && initialVehicles.length > 0) {
      setApiVehicles(initialVehicles);
    }
  }, [initialBanners, initialVehicles]);

  // Automatic carousel rotation every 5 seconds unless hovered
  useEffect(() => {
    if (banners.length <= 1 || isPaused) return;

    timerRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % banners.length);
    }, 5000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [banners.length, isPaused]);

  const handlePrevSlide = () => {
    if (banners.length === 0) return;
    setCurrentSlide((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const handleNextSlide = () => {
    if (banners.length === 0) return;
    setCurrentSlide((prev) => (prev + 1) % banners.length);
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

  return (
    <div className="space-y-4">
      {/* 01. High-Impact Carousel Slider with Distinct Solid Backgrounds */}
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative rounded-xl bg-slate-900 text-white shadow-sm overflow-hidden group min-h-[210px] sm:min-h-[240px] flex items-center border border-slate-800"
      >
        {/* Sliding Track for Smooth Horizontal Transition */}
        <div
          className="flex w-full transition-transform duration-500 ease-in-out"
          style={{ transform: `translateX(-${currentSlide * 100}%)` }}
        >
          {banners.map((b, idx) => {
            const badge = b.badge || dict.hero.badge;
            const title = b.title || dict.hero.title;
            const subtitle = b.subtitle || dict.hero.subtitle;
            const link = b.link_url || "/phu-tung";
            const slideBg = "bg-slate-900";

            return (
              <div
                key={b.id || idx}
                className={`w-full min-w-full shrink-0 flex items-center px-14 sm:px-20 py-8 ${slideBg}`}
              >
                <div className="relative z-10 w-full max-w-4xl border-l-4 border-sky-400 pl-5">
                  {badge && (
                    <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                      <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{badge}</span>
                    </div>
                  )}

                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white mb-2 leading-tight">
                    {link ? (
                      <Link href={link} className="hover:text-sky-300 transition-colors">
                        {title}
                      </Link>
                    ) : (
                      title
                    )}
                  </h1>

                  <p className="text-xs sm:text-sm text-slate-300 mb-0 leading-relaxed max-w-2xl">
                    {subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Carousel Navigation Arrows with clear margin */}
        {banners.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrevSlide}
              aria-label="Previous Slide"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-slate-900/80 hover:bg-sky-600 text-white border border-slate-700/80 flex items-center justify-center transition shadow-lg z-20 cursor-pointer"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={handleNextSlide}
              aria-label="Next Slide"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-slate-900/80 hover:bg-sky-600 text-white border border-slate-700/80 flex items-center justify-center transition shadow-lg z-20 cursor-pointer"
            >
              <ChevronRight className="h-6 w-6" />
            </button>

            {/* Slide Dots Indicator */}
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 flex items-center z-20">
              {banners.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentSlide(idx)}
                  className="group flex h-11 min-w-[44px] items-center justify-center cursor-pointer"
                  aria-label={`Go to slide ${idx + 1}`}
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      currentSlide === idx ? "w-8 bg-sky-400" : "w-2 bg-slate-600 group-hover:bg-slate-400"
                    }`}
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* 02. Cascading 4-Step Vehicle Fitment Filter Widget */}
      <form
        onSubmit={onApplyVehicle}
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs"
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
          {/* Step 1: Year */}
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-slate-900 text-[10px] font-black text-white shrink-0">
                1
              </span>
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                {dict.vehicleFilter.selectYear}
              </label>
            </div>
            <select
              aria-label={dict.vehicleFilter.selectYear}
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:border-sky-600 focus:bg-white transition"
            >
              {availableYears.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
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
              className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold flex items-center gap-1.5 transition shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{dict.vehicleFilter.resetFilter}</span>
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition shrink-0 cursor-pointer"
            >
              {dict.vehicleFilter.applyFilter}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
