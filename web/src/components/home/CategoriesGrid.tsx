"use client";

import Link from "next/link";
import { Cog, Disc3, Droplet, Layers, Package, Wrench, Zap, type LucideIcon } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { Category } from "@/lib/api";

interface CategoriesGridProps {
  dict: ReturnType<typeof getDictionary>;
  initialCategories?: Category[];
}

const ICONS: Record<string, LucideIcon> = {
  "phu-tung-dong-co": Cog,
  "he-thong-phanh": Disc3,
  "gam-giam-xoc": Wrench,
  "dien-dieu-hoa": Zap,
  "dau-nhot-phu-gia": Droplet,
  "than-vo-den": Layers,
};

// CategoriesGrid renders categories as one flat strip of icon cells.
export default function CategoriesGrid({ dict, initialCategories }: CategoriesGridProps) {
  if (!initialCategories?.length) return null;

  return (
    <section className="bg-white shadow-sm">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-base text-slate-600">{dict.categories.title}</h2>
        <Link href="/phu-tung" className="flex items-center text-sm text-sky-700 hover:underline">
          {dict.categories.viewAll}
        </Link>
      </div>
      <div className="grid grid-cols-3 border-l border-t border-slate-100 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {initialCategories.map((c) => {
          const Icon = ICONS[c.slug] ?? Package;
          return (
            <Link
              key={c.id}
              href={`/phu-tung?category=${encodeURIComponent(c.slug)}`}
              title={c.description}
              className="flex flex-col items-center gap-2.5 border-b border-r border-slate-100 px-2 py-5 text-center text-xs text-slate-800 transition hover:shadow-md sm:text-sm"
            >
              <Icon className="h-9 w-9 text-sky-600" strokeWidth={1.25} />
              <span className="line-clamp-2">{c.name}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
