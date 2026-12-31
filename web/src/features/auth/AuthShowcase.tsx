import Link from "next/link";
import { CheckCircle2, ShieldCheck, Wrench } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

// AuthShowcase is the desktop-only side column shared by the storefront auth pages.
export default function AuthShowcase() {
  const dict = getDictionary("vi");
  const s = dict.auth.showcase;
  const features = [
    { icon: Wrench, title: s.feature1Title, desc: s.feature1Desc },
    { icon: CheckCircle2, title: s.feature2Title, desc: s.feature2Desc },
    { icon: ShieldCheck, title: s.feature3Title, desc: s.feature3Desc },
  ];
  return (
    <div className="hidden lg:flex lg:col-span-5 p-12 flex-col justify-between relative overflow-hidden">
      <div className="relative z-10">
        <div className="mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded bg-white text-sky-700 font-black text-base shadow-sm">
              KV
            </span>
            <span className="text-xl font-black tracking-tight text-white">
              {dict.brand.name}
              <span>{dict.brand.extension}</span>
            </span>
          </Link>
        </div>

        <h2 className="text-2xl xl:text-3xl font-extrabold tracking-tight text-white leading-tight mb-8">{s.heading}</h2>

        <div className="space-y-6">
          {features.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex gap-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center text-white">
                <Icon className="h-6 w-6" strokeWidth={1.5} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">{title}</h3>
                <p className="text-sm text-white/80 leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-8 border-t border-white/25 text-xs text-white/80 flex justify-between items-center">
        <span>{dict.brand.tagline}</span>
        <span className="font-mono">KV Auto v1.0</span>
      </div>
    </div>
  );
}
