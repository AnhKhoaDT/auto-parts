"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";

interface Props {
  dict: ReturnType<typeof getDictionary>;
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
}

export default function CatalogPagination({ dict, page, totalPages, onPage }: Props) {
  const cp = dict.catalogPage;
  if (totalPages <= 1) return null;
  const btn =
    "h-9 min-w-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1";
  const numbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === totalPages || Math.abs(n - page) <= 1
  );
  return (
    <nav aria-label={cp.pagination} className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft className="h-3.5 w-3.5" />
        <span>{cp.prevPage}</span>
      </button>
      {numbers.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - numbers[i - 1] > 1 && <span className="text-slate-500 text-xs">…</span>}
          <button
            type="button"
            aria-current={n === page ? "page" : undefined}
            onClick={() => onPage(n)}
            className={`${btn} ${n === page ? "!bg-slate-900 !text-white !border-slate-900" : ""}`}
          >
            {n}
          </button>
        </span>
      ))}
      <button type="button" className={btn} disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        <span>{cp.nextPage}</span>
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </nav>
  );
}
