"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Zap, QrCode, RotateCcw } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { SiteSettings, ValuePropItem } from "@/lib/api";

interface ValuePillarsProps {
  dict: ReturnType<typeof getDictionary>;
  initialSettings?: SiteSettings | null;
}

// ValuePillars renders a flat, hairline-divided guarantee bar synced with CMS settings.
export default function ValuePillars({ dict, initialSettings }: ValuePillarsProps) {
  const defaultItems: ValuePropItem[] = [
    { id: "vp1", title: dict.valueProps.fitmentTitle, description: dict.valueProps.fitmentDesc, icon: "ShieldCheck" },
    { id: "vp2", title: dict.valueProps.speedTitle, description: dict.valueProps.speedDesc, icon: "Zap" },
    { id: "vp3", title: dict.valueProps.warrantyTitle, description: dict.valueProps.warrantyDesc, icon: "QrCode" },
    { id: "vp4", title: dict.valueProps.returnTitle, description: dict.valueProps.returnDesc, icon: "RotateCcw" },
  ];

  const [items, setItems] = useState<ValuePropItem[]>(
    initialSettings?.value_props && initialSettings.value_props.length > 0
      ? initialSettings.value_props
      : defaultItems
  );

  useEffect(() => {
    if (initialSettings?.value_props && initialSettings.value_props.length > 0) {
      setItems(initialSettings.value_props);
    }
  }, [initialSettings]);

  const icons = [ShieldCheck, Zap, QrCode, RotateCcw];

  return (
    <section className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
        {items.map((item, idx) => {
          const Icon = icons[idx % icons.length];
          return (
            <div key={item.id || idx} className="p-4 sm:p-5 flex items-start gap-3">
              <Icon className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-[var(--foreground)] leading-snug">
                  {item.title}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
