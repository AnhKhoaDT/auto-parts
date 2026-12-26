"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Package, ArrowRight, Sparkles } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { catalogApi } from "@/lib/api";
import { useFeature } from "@/features/settings/useFeature";
import { readActiveCarFilter } from "@/lib/carFilter";
import { searchPartsWithAI, type AISearchResponse } from "@/lib/aiSearchApi";
import AISearchResultsPanel from "@/features/search/AISearchResultsPanel";

interface AutocompleteItem {
  slug: string;
  name: string;
  oem: string;
  brand: string;
  price: number;
  category: string;
}

interface SearchAutocompleteProps {
  query: string;
  isOpen: boolean;
  onClose: () => void;
  dict: ReturnType<typeof getDictionary>;
}

// SearchAutocomplete renders instant search results, OEM number matching, and category shortcuts.
export default function SearchAutocomplete({
  query,
  isOpen,
  onClose,
  dict,
}: SearchAutocompleteProps) {
  const aiSearch = useFeature("ai_search");
  const containerRef = useRef<HTMLDivElement>(null);
  const aiReqIdRef = useRef(0);
  const sdict = dict.searchAutocomplete;
  const adict = dict.aiSearch;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  const [matched, setMatched] = useState<AutocompleteItem[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(false);
  const [aiData, setAiData] = useState<AISearchResponse | null>(null);
  const [aiTerm, setAiTerm] = useState("");
  const term = query.trim();

  useEffect(() => {
    if (!isOpen || term.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      catalogApi
        .getProducts({ search: term, limit: 4 })
        .then((res) => {
          if (cancelled) return;
          setMatched(
            (res.products || []).map((p) => ({
              slug: p.slug,
              name: p.name,
              oem: p.oem_number,
              brand: p.brand_name || "",
              price: p.retail_price,
              category: p.category_name || "",
            }))
          );
        })
        .catch(() => {
          if (!cancelled) setMatched([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, term]);

  if (!isOpen || term.length < 2) return null;

  const showAiPanel = aiOpen && aiTerm === term;

  const runAiSearch = () => {
    const reqId = ++aiReqIdRef.current;
    setAiTerm(term);
    setAiOpen(true);
    setAiLoading(true);
    setAiError(false);
    searchPartsWithAI(term, readActiveCarFilter().filter)
      .then((res) => {
        if (aiReqIdRef.current !== reqId) return;
        setAiData(res);
      })
      .catch(() => {
        if (aiReqIdRef.current !== reqId) return;
        setAiError(true);
      })
      .finally(() => {
        if (aiReqIdRef.current !== reqId) return;
        setAiLoading(false);
      });
  };

  const formatVnd = (amount: number) =>
    new Intl.NumberFormat("vi-VN").format(amount) + "\u00a0đ";

  return (
    <div
      ref={containerRef}
      className="absolute left-0 right-0 top-full mt-2 bg-white rounded-xl border border-slate-200/90 shadow-lg overflow-hidden z-50 animate-in fade-in duration-150"
    >
      <div className="p-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-bold uppercase tracking-wider">
        <span>{sdict.suggestedParts}</span>
        <span className="font-normal font-mono truncate max-w-[50%]">&quot;{query}&quot;</span>
      </div>

      {matched.length > 0 ? (
        <div className="divide-y divide-slate-100">
          {matched.map((item) => (
            <Link
              key={item.slug}
              href={`/phu-tung/${item.slug}`}
              onClick={onClose}
              className="flex items-center justify-between p-3 hover:bg-sky-50/60 transition group"
            >
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <div className="h-9 w-9 rounded-xl bg-slate-100 group-hover:bg-sky-100 text-slate-600 group-hover:text-sky-700 flex items-center justify-center shrink-0 transition">
                  <Package className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 group-hover:text-sky-700 truncate">
                    {item.name}
                  </h4>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 font-medium mt-0.5">
                    <span className="font-mono text-sky-700 font-bold bg-sky-50 px-1 rounded">
                      {sdict.oemLabel} {item.oem}
                    </span>
                    <span>•</span>
                    <span>{item.brand}</span>
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-xs font-black text-slate-900 block">
                  {formatVnd(item.price)}
                </span>
                <span className="text-[10px] text-slate-500 font-medium">
                  {item.category}
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="p-6 text-center text-xs text-slate-500">
          <p>{sdict.noResults}</p>
          <p className="text-[11px] text-slate-500 mt-1">{sdict.pressEnter}</p>
        </div>
      )}

      <Link
        href={`/phu-tung?q=${encodeURIComponent(query)}`}
        onClick={onClose}
        className="block px-4 py-2.5 bg-slate-50 hover:bg-sky-50 text-sky-700 text-xs font-bold transition text-center border-t border-slate-100"
      >
        <span className="inline-flex items-center gap-1.5">
          <span>{sdict.viewAll} &quot;{query}&quot;</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </Link>

      {aiSearch && (
        <div className="border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={runAiSearch}
            className="w-full px-4 min-h-[44px] flex items-center justify-center gap-2 text-xs font-bold text-slate-900 hover:bg-sky-50 hover:text-sky-800 transition"
          >
            <Sparkles className="h-4 w-4 text-sky-700 shrink-0" />
            <span className="truncate">
              {adict.triggerBtn.replace("{query}", term)}
            </span>
          </button>

          {showAiPanel && (
            <AISearchResultsPanel
              data={aiData}
              loading={aiLoading}
              error={aiError}
              onRetry={runAiSearch}
              onClose={() => setAiOpen(false)}
              onNavigate={onClose}
              dict={dict}
            />
          )}
        </div>
      )}
    </div>
  );
}
