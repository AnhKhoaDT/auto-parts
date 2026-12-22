"use client";
import { RotateCcw, Search, X } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import type { Brand, Category, Vehicle } from "@/lib/api";
import type { CatalogFilters } from "./catalogQuery";

type Dict = ReturnType<typeof getDictionary>;

interface Props {
  dict: Dict;
  filters: CatalogFilters;
  categories: Category[];
  brands: Brand[];
  vehicles: Vehicle[];
  hasActiveCar: boolean;
  onlyCompatible: boolean;
  onToggleCompatible: (v: boolean) => void;
  onChange: (patch: Partial<CatalogFilters>) => void;
  onReset: () => void;
}

const selectCls =
  "w-full h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-sky-500 focus:outline-hidden";
const labelCls = "block text-xs font-bold text-slate-700";

export default function CatalogSidebar({
  dict,
  filters,
  categories,
  brands,
  vehicles,
  hasActiveCar,
  onlyCompatible,
  onToggleCompatible,
  onChange,
  onReset,
}: Props) {
  const cp = dict.catalogPage;
  const makes = Array.from(new Set(vehicles.map((v) => v.make))).sort();
  const models = Array.from(
    new Set(vehicles.filter((v) => v.make === filters.make).map((v) => v.model))
  ).sort();
  const grades = [
    { value: "ALL", label: cp.allGrades },
    { value: "OEM", label: cp.gradeOEM },
    { value: "GENUINE", label: cp.gradeGenuine },
    { value: "AFTERMARKET", label: cp.gradeAftermarket },
  ];

  return (
    <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <span className="text-sm font-black text-slate-900">{cp.filterTitle}</span>
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-semibold text-slate-500 hover:text-rose-600 flex items-center gap-1 transition"
        >
          <RotateCcw className="h-3 w-3" />
          <span>{cp.resetFilter}</span>
        </button>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={filters.q}
          maxLength={100}
          aria-label={cp.searchPlaceholder}
          onChange={(e) => onChange({ q: e.target.value })}
          placeholder={cp.searchPlaceholder}
          className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
        />
        {filters.q && (
          <button
            type="button"
            aria-label={cp.clearSearch}
            onClick={() => onChange({ q: "" })}
            className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {hasActiveCar && (
        <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer select-none text-xs text-slate-800">
          <input
            type="checkbox"
            checked={onlyCompatible}
            onChange={(e) => onToggleCompatible(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
          />
          <span className="font-bold leading-tight">{cp.onlyCompatible}</span>
        </label>
      )}
      <div className="space-y-2">
        <label htmlFor="cf-make" className={labelCls}>{cp.filterVehicle}</label>
        <select
          id="cf-make"
          value={filters.make}
          onChange={(e) => onChange({ make: e.target.value, model: "ALL" })}
          className={selectCls}
        >
          <option value="ALL">{cp.allVehicles}</option>
          {makes.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </div>
      {filters.make !== "ALL" && (
        <div className="space-y-2">
          <label htmlFor="cf-model" className={labelCls}>{cp.filterModel}</label>
          <select
            id="cf-model"
            value={filters.model}
            onChange={(e) => onChange({ model: e.target.value })}
            className={selectCls}
          >
            <option value="ALL">{cp.allModels}</option>
            {models.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-2">
        <span className={labelCls}>{cp.filterCategory}</span>
        <div className="space-y-1">
          {[{ slug: "ALL", name: cp.allCategories }, ...categories].map((cat) => (
            <button
              key={cat.slug}
              type="button"
              aria-pressed={filters.category === cat.slug}
              onClick={() => onChange({ category: cat.slug })}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold transition ${
                filters.category === cat.slug
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <label htmlFor="cf-brand" className={labelCls}>{cp.filterBrand}</label>
        <select
          id="cf-brand"
          value={filters.brand}
          onChange={(e) => onChange({ brand: e.target.value })}
          className={selectCls}
        >
          <option value="ALL">{cp.allBrands}</option>
          {brands.map((b) => (
            <option key={b.slug} value={b.slug}>{b.name}</option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <span className={labelCls}>{cp.filterGrade}</span>
        <div className="grid grid-cols-1 gap-1">
          {grades.map((g) => (
            <button
              key={g.value}
              type="button"
              aria-pressed={filters.grade === g.value}
              onClick={() => onChange({ grade: g.value })}
              className={`text-left px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                filters.grade === g.value
                  ? "bg-slate-900 text-white font-bold"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <label htmlFor="cf-price" className={labelCls}>{cp.filterPrice}</label>
        <select
          id="cf-price"
          value={filters.price}
          onChange={(e) => onChange({ price: e.target.value })}
          className={selectCls}
        >
          <option value="ALL">{cp.allPrices}</option>
          <option value="UNDER_500K">{cp.priceUnder500}</option>
          <option value="500K_2M">{cp.price500to2m}</option>
          <option value="2M_5M">{cp.price2mto5m}</option>
          <option value="OVER_5M">{cp.priceOver5m}</option>
        </select>
      </div>
    </aside>
  );
}
