"use client";

import type { getDictionary } from "@/lib/i18n";

interface BrandsGridProps {
  dict: ReturnType<typeof getDictionary>;
}

const BRANDS = [
  { name: "DENSO", key: "denso" },
  { name: "AISIN", key: "aisin" },
  { name: "KYB", key: "kyb" },
  { name: "555 SANKEI", key: "sankei" },
  { name: "BOSCH", key: "bosch" },
  { name: "BREMBO", key: "brembo" },
  { name: "TOKICO", key: "tokico" },
  { name: "GATES", key: "gates" },
] as const;

// BrandsGrid renders authorized OEM manufacturers as one flat bordered strip.
export default function BrandsGrid({ dict }: BrandsGridProps) {
  return (
    <section className="bg-white shadow-sm">
      <div className="px-4 py-3">
        <h2 className="text-base text-slate-600">{dict.brands.title}</h2>
        <p className="text-xs text-slate-500">{dict.brands.subtitle}</p>
      </div>
      <div className="grid grid-cols-2 border-l border-t border-slate-100 sm:grid-cols-4">
        {BRANDS.map((b) => (
          <div key={b.key} className="border-b border-r border-slate-100 px-3 py-4 text-center">
            <span className="block text-base font-black text-brand-navy">{b.name}</span>
            <span className="text-xs text-slate-500">{dict.brands[b.key]}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
