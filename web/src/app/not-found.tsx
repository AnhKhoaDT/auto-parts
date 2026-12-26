import Link from "next/link";
import { getDictionary } from "@/lib/i18n";

export default function NotFound() {
  const t = getDictionary("vi").notFound;
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center text-slate-900">
      <h1 className="text-2xl font-black">{t.title}</h1>
      <p className="max-w-md text-sm text-slate-600">{t.desc}</p>
      <div className="flex flex-col sm:flex-row gap-3">
        <Link href="/" className="min-h-[44px] px-5 rounded-xl bg-sky-600 text-white text-sm font-bold flex items-center justify-center">
          {t.home}
        </Link>
        <Link href="/phu-tung" className="min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white text-sm font-bold flex items-center justify-center">
          {t.catalog}
        </Link>
      </div>
    </main>
  );
}
