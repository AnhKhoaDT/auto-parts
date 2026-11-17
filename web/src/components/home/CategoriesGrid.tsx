"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { getDictionary } from "@/lib/i18n";
import { catalogApi, Category } from "@/lib/api";

interface CategoriesGridProps {
  dict: ReturnType<typeof getDictionary>;
}

// CategoriesGrid renders the automotive mechanical systems in high-contrast bento cards.
export default function CategoriesGrid({ dict }: CategoriesGridProps) {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    let isMounted = true;
    catalogApi
      .getCategories()
      .then((res) => {
        if (isMounted && res.categories && res.categories.length > 0) {
          setCategories(res.categories);
        }
      })
      .catch(() => {
        // Fallback gracefully to default items
      });
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            {dict.categories.title}
          </h2>
          <span className="text-xs text-slate-500">
            {dict.categories.subtitle}
          </span>
        </div>
        <Link
          href="/phu-tung"
          className="text-xs font-bold text-sky-600 hover:text-sky-700 transition"
        >
          {dict.categories.viewAll} &rarr;
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {categories.length > 0 ? (
          categories.map((c, idx) => (
            <Link
              key={c.id}
              href={`/phu-tung?category=${encodeURIComponent(c.slug)}`}
              className="border border-slate-200 bg-white p-4 rounded-2xl hover:border-sky-500 hover:shadow-md transition cursor-pointer group shadow-xs block"
            >
              <span className="text-[10px] font-mono font-bold text-slate-400 block mb-1 group-hover:text-sky-600 transition">
                {String(c.sort_order || idx + 1).padStart(2, "0")} / {c.code || "SYS"}
              </span>
              <h3 className="font-bold text-slate-900 text-xs sm:text-sm group-hover:text-sky-600 transition line-clamp-1">
                {c.name}
              </h3>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug line-clamp-2">
                {c.description || "—"}
              </p>
            </Link>
          ))
        ) : (
          <>
            <Link
              href="/phu-tung?category=phu-tung-dong-co"
              className="border border-slate-200 bg-white p-4 rounded-2xl hover:border-sky-500 hover:shadow-md transition cursor-pointer group shadow-xs block"
            >
              <span className="text-[10px] font-mono font-bold text-slate-400 block mb-1 group-hover:text-sky-600 transition">
                01 / ENG
              </span>
              <h3 className="font-bold text-slate-900 text-sm group-hover:text-sky-600 transition">{dict.categories.engine.title}</h3>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{dict.categories.engine.desc}</p>
            </Link>

            <Link
              href="/phu-tung?category=he-thong-phanh"
              className="border border-slate-200 bg-white p-4 rounded-2xl hover:border-sky-500 hover:shadow-md transition cursor-pointer group shadow-xs block"
            >
              <span className="text-[10px] font-mono font-bold text-slate-400 block mb-1 group-hover:text-sky-600 transition">
                02 / BRK
              </span>
              <h3 className="font-bold text-slate-900 text-sm group-hover:text-sky-600 transition">{dict.categories.brake.title}</h3>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{dict.categories.brake.desc}</p>
            </Link>

            <Link
              href="/phu-tung?category=gam-giam-xoc"
              className="border border-slate-200 bg-white p-4 rounded-2xl hover:border-sky-500 hover:shadow-md transition cursor-pointer group shadow-xs block"
            >
              <span className="text-[10px] font-mono font-bold text-slate-400 block mb-1 group-hover:text-sky-600 transition">
                03 / SUS
              </span>
              <h3 className="font-bold text-slate-900 text-sm group-hover:text-sky-600 transition">{dict.categories.suspension.title}</h3>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{dict.categories.suspension.desc}</p>
            </Link>

            <Link
              href="/phu-tung?category=dien-dieu-hoa"
              className="border border-slate-200 bg-white p-4 rounded-2xl hover:border-sky-500 hover:shadow-md transition cursor-pointer group shadow-xs block"
            >
              <span className="text-[10px] font-mono font-bold text-slate-400 block mb-1 group-hover:text-sky-600 transition">
                04 / ELE
              </span>
              <h3 className="font-bold text-slate-900 text-sm group-hover:text-sky-600 transition">{dict.categories.electrical.title}</h3>
              <p className="text-[11px] text-slate-500 mt-1 leading-snug">{dict.categories.electrical.desc}</p>
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

