"use client";

import { useEffect, useState } from "react";
import { Shield, Zap, CheckCircle2, Clock } from "lucide-react";
import type { getDictionary } from "@/lib/i18n";
import { catalogApi, SiteSettings, ValuePropItem } from "@/lib/api";

interface ValuePillarsProps {
  dict: ReturnType<typeof getDictionary>;
  initialSettings?: SiteSettings | null;
}

// ValuePillars showcases trust guarantees using clean, white industrial cards from CMS settings.
export default function ValuePillars({ dict, initialSettings }: ValuePillarsProps) {
  const defaultItems: ValuePropItem[] = [
    { id: "vp1", title: dict.valueProps.fitmentTitle, description: dict.valueProps.fitmentDesc, icon: "ShieldCheck" },
    { id: "vp2", title: dict.valueProps.speedTitle, description: dict.valueProps.speedDesc, icon: "Zap" },
    { id: "vp3", title: dict.valueProps.warrantyTitle, description: dict.valueProps.warrantyDesc, icon: "CheckCircle2" },
    { id: "vp4", title: dict.valueProps.returnTitle, description: dict.valueProps.returnDesc, icon: "Clock" },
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

  const getCardIcon = (idx: number, iconName?: string) => {
    switch (idx) {
      case 0:
        return (
          <div className="p-2.5 rounded-xl bg-sky-50 text-sky-600 border border-sky-100 shrink-0">
            <Shield className="h-5 w-5" />
          </div>
        );
      case 1:
        return (
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 shrink-0">
            <Zap className="h-5 w-5" />
          </div>
        );
      case 2:
        return (
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        );
      default:
        return (
          <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
            <Clock className="h-5 w-5" />
          </div>
        );
    }
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
      {items.map((item, idx) => (
        <div
          key={item.id || idx}
          className="flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 shadow-xs"
        >
          {getCardIcon(idx, item.icon)}
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              {item.title}
            </h4>
            <p className="text-[11px] text-slate-500 leading-tight line-clamp-2 mt-0.5">
              {item.description}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
