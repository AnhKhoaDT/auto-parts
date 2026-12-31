"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Zap, QrCode, RotateCcw } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { SiteSettings, ValuePropItem } from "@/lib/api";

interface ValuePillarsProps {
  dict: ReturnType<typeof getDictionary>;
  initialSettings?: SiteSettings | null;
}

// ValuePillars renders a slim guarantee strip synced with CMS settings.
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
    <section className="grid grid-cols-2 gap-x-4 gap-y-3 bg-white px-4 py-3 shadow-sm lg:grid-cols-4">
      {items.map((item, idx) => {
        const Icon = icons[idx % icons.length];
        return (
          <div key={item.id || idx} className="flex min-w-0 items-start gap-2.5">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" strokeWidth={1.5} />
            <div className="min-w-0">
              <h3 className="text-sm text-slate-900">{item.title}</h3>
              <p className="hidden text-xs text-slate-500 sm:block">{item.description}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}
