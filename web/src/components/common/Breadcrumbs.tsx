"use client";

import Link from "next/link";
import { Home, ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

// Breadcrumbs renders an accessible hierarchical navigation path for e-commerce catalog discovery.
export default function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 mb-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1 hover:text-sky-600 transition font-medium"
      >
        <Home className="h-3.5 w-3.5 text-slate-400 hover:text-sky-600" />
        <span>Trang chủ</span>
      </Link>

      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <div key={idx} className="flex items-center gap-1.5">
            <ChevronRight className="h-3 w-3 text-slate-300 shrink-0" />
            {isLast || !item.href ? (
              <span className="font-bold text-slate-900 truncate max-w-[240px] sm:max-w-none">
                {item.label}
              </span>
            ) : (
              <Link href={item.href} className="hover:text-sky-600 transition font-medium">
                {item.label}
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}
