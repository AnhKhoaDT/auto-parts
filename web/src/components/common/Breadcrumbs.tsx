"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

// Breadcrumbs renders an accessible hierarchical navigation path for e-commerce catalog discovery.
export default function Breadcrumbs({ items }: BreadcrumbsProps) {
  const home = getDictionary().nav.home;
  return (
    <nav aria-label="Breadcrumb" className="crumbs mb-6">
      <Link href="/" className="hover:text-sky-600 transition font-medium">
        {home}
      </Link>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <Fragment key={idx}>
            <ChevronRight className="h-3 w-3 text-slate-300" />
            {isLast || !item.href ? (
              <span title={item.label} className="font-bold text-slate-900">{item.label}</span>
            ) : (
              <Link href={item.href} className="hover:text-sky-600 transition font-medium">
                {item.label}
              </Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
